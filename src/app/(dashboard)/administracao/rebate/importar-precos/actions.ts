"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerPlanilhaComoTexto } from "@/lib/xlsx";
import { camposDaLinha } from "@/lib/divergenciasImportacao";
import { DESCONTO_ORIGENS, numeroBr } from "@/lib/rebate";
import type { LinhaResultadoRebate, ResultadoImportacaoRebate } from "../importacaoTipos";

// Etapa 2B (06/12/2026) — preço de bomba e preço líquido REAIS por
// abastecimento (tabela abastecimento_precos). Sem esta carga, o Saving na
// veia usa a bomba estimada pelo histórico do posto. Com ela, o abastecimento
// passa a contar como "bomba real". A chave é provedor + abastecimento
// (aceita o id interno ou o código de autorização do provedor).
const OBRIGATORIAS = ["provedor", "abastecimento"];
const LOTE = 500;

type Pendente = { linhaIdx: number; registro: { provedor: string; abastecimento_id: string; empresa_id: string; preco_bomba: number | null; preco_liquido: number | null; desconto_origem: string | null; fonte: string; atualizado_em: string } };

export async function importarPrecosAbastecimento(
  _prev: ResultadoImportacaoRebate | undefined,
  formData: FormData
): Promise<ResultadoImportacaoRebate> {
  const supabase = await createClient();
  const { data: perfil } = await supabase.rpc("perfil_usuario_atual");
  if (perfil !== "admin") return { erro: "Esta importação é exclusiva do time FNI (perfil administrador)." };

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Selecione um arquivo Excel (.xlsx)." };

  const linhas = lerPlanilhaComoTexto(await arquivo.arrayBuffer());
  if (linhas.length < 2) return { erro: "O arquivo está vazio ou não tem nenhuma linha de dados." };
  if (linhas.length > 20001) return { erro: "Envie no máximo 20.000 linhas por arquivo." };

  const cabecalho = linhas[0].map((c) => c.trim().toLowerCase());
  const col = (nome: string) => cabecalho.indexOf(nome);
  const faltando = OBRIGATORIAS.filter((c) => col(c) === -1);
  if (faltando.length > 0) return { erro: `Faltam colunas obrigatórias: ${faltando.join(", ")}. Baixe o modelo para ver o layout.` };

  // 1) Busca de uma vez os abastecimentos citados na planilha, por provedor.
  // Cliente admin (service role) só depois de confirmar o perfil acima: a view
  // unificada junta várias fontes e não deve depender de RLS por cliente aqui.
  const admin = createAdminClient();
  const codigosPorProvedor = new Map<string, Set<string>>();
  for (let i = 1; i < linhas.length; i++) {
    const provedor = (linhas[i][col("provedor")] ?? "").trim();
    const codigo = (linhas[i][col("abastecimento")] ?? "").trim();
    if (provedor && codigo) {
      if (!codigosPorProvedor.has(provedor)) codigosPorProvedor.set(provedor, new Set());
      codigosPorProvedor.get(provedor)!.add(codigo);
    }
  }
  const encontrado = new Map<string, { id: string; empresa_id: string; preco_litro: number | null }>();
  for (const [provedor, codigos] of codigosPorProvedor) {
    const lista = Array.from(codigos);
    for (let i = 0; i < lista.length; i += LOTE) {
      const parte = lista.slice(i, i + LOTE);
      const [porId, porCodigo] = await Promise.all([
        admin.from("abastecimentos_unificado").select("id, codigo_abastecimento, empresa_id, preco_litro").eq("provedor", provedor).in("id", parte),
        admin
          .from("abastecimentos_unificado")
          .select("id, codigo_abastecimento, empresa_id, preco_litro")
          .eq("provedor", provedor)
          .in("codigo_abastecimento", parte),
      ]);
      for (const a of [...(porCodigo.data ?? []), ...(porId.data ?? [])]) {
        if (!a.id || !a.empresa_id) continue;
        const valor = { id: a.id, empresa_id: a.empresa_id, preco_litro: a.preco_litro };
        if (a.codigo_abastecimento) encontrado.set(`${provedor}|${a.codigo_abastecimento}`, valor);
        encontrado.set(`${provedor}|${a.id}`, valor); // o id interno vence o código, se coincidirem
      }
    }
  }

  // 2) Valida linha a linha.
  const resultado: LinhaResultadoRebate[] = [];
  const pendentes: Pendente[] = [];
  const agora = new Date().toISOString();
  const ultimaLinhaPorChave = new Map<string, number>();

  for (let i = 1; i < linhas.length; i++) {
    const colunas = linhas[i];
    const valor = (nome: string) => (col(nome) >= 0 ? (colunas[col(nome)] ?? "").trim() : "");
    const provedor = valor("provedor");
    const codigo = valor("abastecimento");
    const identificacao = `${provedor || "?"} · ${codigo || "?"}`;
    const erro = (mensagem: string) =>
      resultado.push({ linha: i + 1, identificacao, status: "erro", mensagem, campos: camposDaLinha(cabecalho, colunas) });

    if (!provedor || !codigo) {
      erro("Informe o provedor e o abastecimento (id ou código).");
      continue;
    }
    const abastecimento = encontrado.get(`${provedor}|${codigo}`);
    if (!abastecimento) {
      erro(`Abastecimento ${codigo} não encontrado no provedor ${provedor}. Confira o nome do provedor (ex.: profrotas, TicketLog).`);
      continue;
    }
    const bomba = numeroBr(valor("preco_bomba"));
    const liquido = numeroBr(valor("preco_liquido"));
    if (bomba === null && liquido === null) {
      erro("Informe o preço de bomba, o preço líquido ou os dois.");
      continue;
    }
    if ((bomba !== null && bomba <= 0) || (liquido !== null && liquido <= 0)) {
      erro("Os preços precisam ser maiores que zero.");
      continue;
    }
    if (bomba !== null && liquido !== null && liquido > bomba * 1.5) {
      erro("Preço líquido muito acima da bomba. Confira se as colunas não estão trocadas.");
      continue;
    }
    if (bomba !== null && (bomba < 1 || bomba > 30)) {
      erro("Preço de bomba fora da faixa esperada (R$ 1 a R$ 30 por litro).");
      continue;
    }
    const origem = valor("desconto_origem").toLowerCase() || null;
    if (origem && !(DESCONTO_ORIGENS as readonly string[]).includes(origem)) {
      erro(`desconto_origem inválido: use ${DESCONTO_ORIGENS.join(", ")} ou deixe vazio.`);
      continue;
    }

    const chave = `${provedor}|${abastecimento.id}`;
    ultimaLinhaPorChave.set(chave, pendentes.length);
    pendentes.push({
      linhaIdx: i,
      registro: {
        provedor,
        abastecimento_id: abastecimento.id,
        empresa_id: abastecimento.empresa_id,
        preco_bomba: bomba,
        preco_liquido: liquido,
        desconto_origem: origem,
        fonte: "manual",
        atualizado_em: agora,
      },
    });
  }

  // 3) Repetidas na planilha: vale a última (mesmo critério das outras importações).
  const validos: Pendente[] = [];
  pendentes.forEach((p, idx) => {
    const chave = `${p.registro.provedor}|${p.registro.abastecimento_id}`;
    if (ultimaLinhaPorChave.get(chave) === idx) validos.push(p);
    else
      resultado.push({
        linha: p.linhaIdx + 1,
        identificacao: chave.replace("|", " · "),
        status: "ok",
        mensagem: "Repetido na planilha: valeu a última linha deste abastecimento.",
      });
  });

  // 4) Grava em lotes. Se um lote falhar, todas as linhas dele voltam como erro.
  for (let i = 0; i < validos.length; i += LOTE) {
    const lote = validos.slice(i, i + LOTE);
    const { error } = await supabase
      .from("abastecimento_precos")
      .upsert(lote.map((p) => p.registro), { onConflict: "provedor,abastecimento_id" });
    for (const p of lote) {
      const colunas = linhas[p.linhaIdx];
      resultado.push({
        linha: p.linhaIdx + 1,
        identificacao: `${p.registro.provedor} · ${(colunas[col("abastecimento")] ?? "").trim()}`,
        status: error ? "erro" : "ok",
        mensagem: error ? `Falha ao gravar: ${error.message}` : "Preço gravado.",
        campos: error ? camposDaLinha(cabecalho, colunas) : undefined,
      });
    }
  }

  resultado.sort((a, b) => a.linha - b.linha);
  revalidatePath("/administracao/rebate");
  return {
    total: resultado.length,
    sucesso: resultado.filter((r) => r.status === "ok").length,
    erros: resultado.filter((r) => r.status === "erro").length,
    linhas: resultado,
  };
}
