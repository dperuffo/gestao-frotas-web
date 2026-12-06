"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { lerPlanilhaComoTexto } from "@/lib/xlsx";
import { normalizarCNPJ, normalizarTexto } from "@/lib/utils";
import { camposDaLinha } from "@/lib/divergenciasImportacao";
import { numeroBr, validarMeta } from "@/lib/rebate";
import type { LinhaResultadoRebate, ResultadoImportacaoRebate } from "../importacaoTipos";

// Etapa 2B (06/12/2026) — metas de rebate em lote (mensal, trimestral, anual).
// Cada linha acha o contrato pelo CNPJ do cliente + nome do contrato. Mesma
// chave única do banco (contrato + periodicidade + ano + período): reenviar a
// planilha atualiza as metas em vez de duplicar.
const OBRIGATORIAS = ["cnpj_cliente", "contrato", "periodicidade", "ano"];

export async function importarMetasRebate(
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

  const cabecalho = linhas[0].map((c) => c.trim().toLowerCase());
  const col = (nome: string) => cabecalho.indexOf(nome);
  const faltando = OBRIGATORIAS.filter((c) => col(c) === -1);
  if (faltando.length > 0) {
    return { erro: `Faltam colunas obrigatórias: ${faltando.join(", ")}. Baixe o modelo para ver o layout.` };
  }

  // Índice "cnpj|nome do contrato" -> id, montado uma vez só.
  const { data: contratos } = await supabase.from("rebate_contratos").select("id, nome, empresas(cnpj)");
  const contratoPorChave = new Map<string, string>();
  for (const c of contratos ?? []) {
    const empresa = Array.isArray(c.empresas) ? c.empresas[0] : c.empresas;
    if (empresa?.cnpj) contratoPorChave.set(`${normalizarCNPJ(empresa.cnpj)}|${normalizarTexto(c.nome)}`, c.id);
  }

  const resultado: LinhaResultadoRebate[] = [];
  for (let i = 1; i < linhas.length; i++) {
    const colunas = linhas[i];
    const valor = (nome: string) => (col(nome) >= 0 ? (colunas[col(nome)] ?? "").trim() : "");
    const nomeContrato = valor("contrato");
    const periodicidade = valor("periodicidade").toLowerCase();
    const identificacao = `${nomeContrato || "(sem contrato)"} · ${periodicidade} ${valor("periodo")}/${valor("ano")}`;

    try {
      const cnpj = normalizarCNPJ(valor("cnpj_cliente"));
      if (!cnpj) throw new Error("Informe o CNPJ do cliente.");
      if (!nomeContrato) throw new Error("Informe o nome do contrato.");
      const contratoId = contratoPorChave.get(`${cnpj}|${normalizarTexto(nomeContrato)}`);
      if (!contratoId) throw new Error(`Contrato "${nomeContrato}" não encontrado para o CNPJ ${valor("cnpj_cliente")}.`);

      const meta = {
        periodicidade,
        ano: Number(valor("ano")),
        periodo: periodicidade === "anual" ? 1 : Number(valor("periodo")),
        meta_volume: numeroBr(valor("meta_litros")),
        meta_valor: numeroBr(valor("meta_reais")),
      };
      const invalido = validarMeta(meta);
      if (invalido) throw new Error(invalido);

      const { error } = await supabase
        .from("rebate_metas")
        .upsert({ contrato_id: contratoId, ...meta }, { onConflict: "contrato_id,periodicidade,ano,periodo" });
      if (error) throw new Error(error.message);

      resultado.push({ linha: i + 1, identificacao, status: "ok", mensagem: "Meta gravada." });
    } catch (e) {
      resultado.push({
        linha: i + 1,
        identificacao,
        status: "erro",
        mensagem: e instanceof Error ? e.message : "Erro desconhecido.",
        campos: camposDaLinha(cabecalho, colunas),
      });
    }
  }

  revalidatePath("/administracao/rebate");
  return {
    total: resultado.length,
    sucesso: resultado.filter((r) => r.status === "ok").length,
    erros: resultado.filter((r) => r.status === "erro").length,
    linhas: resultado,
  };
}
