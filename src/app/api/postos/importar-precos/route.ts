import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { lerAba, indiceColunas, texto, textoOuNull, numero, data as celulaData } from "@/lib/xlsx";
import {
  camposComoTexto,
  dedupeComRepetidas,
  limitarLista,
  somenteChaves,
  type ComLinha,
  type Divergencia,
  type Repetida,
} from "@/lib/divergenciasImportacao";
import { normalizarCNPJ, resolverUf } from "@/lib/utils";
import type { Database } from "@/types/database.types";
import { verificarLimite, ipDaRequisicao, respostaLimiteExcedido } from "@/lib/rateLimit";

export type ResultadoImportacaoPrecos =
  | { erro: string }
  | {
      total: number;
      sucesso: number;
      erros: number; // linhas com erro de dado (editáveis na tela)
      duplicadas: number; // repetidas na planilha (informativo; NÃO entram em "erros")
      divergencias: Divergencia[];
      divergenciasOcultas: number; // erros além do limite listado
      repetidas: Repetida[];
    };

type LinhaPreco = Database["public"]["Tables"]["historico_precos"]["Insert"];

// Colunas da aba "Preços" de preco_posto.xlsx, na ordem exata do arquivo
// exportado (planilha recorrente da integração Pró-Frotas):
// 0 Data de Vigência · 1 Data de Atualização · 2 Código Pró-Frotas ·
// 3 Ponto de Venda · 4 CNPJ do Ponto de Venda · 5 Cidade · 6 UF ·
// 7 Código ABADI · 8 Produto · 9 Preço Posto (R$) · 10 Preço Anterior ·
// 11 Preço Referência · 12 Status · 13 Status do Ponto de Venda ·
// 14 Origem da Alteração Preço · 15 Bandeira
const COL = {
  dataVigencia: 0,
  dataAtualizacao: 1,
  codigoProfrotas: 2,
  pontoDeVenda: 3,
  cnpj: 4,
  cidade: 5,
  uf: 6,
  codigoAbadi: 7,
  produto: 8,
  precoPosto: 9,
  precoAnterior: 10,
  precoReferencia: 11,
  status: 12,
  statusPontoVenda: 13,
  origemAlteracao: 14,
  bandeira: 15,
} as const;

// Fase template-padrao-planilhas — pedido do Daniel: além do arquivo
// "preco_posto.xlsx" da integração Pró-Frotas (layout posicional fixo
// acima), também aceitamos um "modelo padrão" genérico — cabeçalho por NOME
// de coluna (qualquer ordem), pra qualquer sistema externo que não seja o
// Pró-Frotas. Baixável em /postos/importar-precos/modelo-padrao. Colunas
// reconhecidas (cabeçalho normalizado entre parênteses; cnpj, combustivel,
// preco e ao menos uma das duas datas são obrigatórias): CNPJ (cnpj) ·
// Combustível (combustivel) · Preço (preco) · Data de Vigência (data de
// vigencia) · Data de Atualização (data de atualizacao) · Razão Social
// (razao social) · Município (municipio) · UF (uf) · Bandeira (bandeira).
// Campos de uma linha de preço que o usuário pode corrigir na tela (sempre como texto) e dados
// da linha que ele não edita (voltam no reenvio, filtrados por EXTRAS_PERMITIDOS).
const CAMPOS_EDITAVEIS = ["cnpj", "combustivel", "preco", "dataVigencia"] as const;
const EXTRAS_PERMITIDOS = [
  "data_atualizacao",
  "razao_social",
  "municipio",
  "uf",
  "codigo_profrotas",
  "codigo_abadi",
  "preco_anterior",
  "preco_referencia",
  "status",
  "status_ponto_venda",
  "origem_alteracao",
  "bandeira",
] as const;
const FONTES_PERMITIDAS = ["preco_posto.xlsx", "modelo_padrao.xlsx"];
const MAX_REENVIO = 1000;

type CamposPreco = Record<(typeof CAMPOS_EDITAVEIS)[number], string>;
type ExtrasPreco = Record<string, unknown>;
type AvaliacaoPreco = { registro: LinhaPreco } | { motivo: string };

// Valida UMA linha (vinda da planilha ou corrigida na tela) e devolve o registro pronto ou o
// motivo exato da recusa — o mesmo critério para a importação e para o reenvio.
function avaliarLinhaPreco(
  campos: CamposPreco,
  extras: ExtrasPreco,
  fonte: string,
  empresaPorCnpj: Map<string, string | null>,
  isAdmin: boolean
): AvaliacaoPreco {
  const cnpj = normalizarCNPJ(campos.cnpj);
  if (!cnpj) return { motivo: "CNPJ vazio" };
  const combustivel = textoOuNull(campos.combustivel);
  if (!combustivel) return { motivo: "Combustível vazio" };
  const preco = numero(campos.preco);
  if (preco === null) return { motivo: "Preço ausente ou em formato inválido" };
  const dataRef = celulaData(campos.dataVigencia) ?? (typeof extras.data_atualizacao === "string" ? extras.data_atualizacao : null);
  if (!dataRef) return { motivo: "Data de vigência ausente ou em formato inválido (use dd/mm/aaaa)" };

  // Fase abre-import-precos-cliente — usuário de cliente só pode atualizar preço de posto que já
  // faz parte da rede negociada da SUA empresa (ver comentário grande mais abaixo).
  const empresaId = empresaPorCnpj.get(cnpj) ?? null;
  if (!isAdmin && !empresaId) return { motivo: "CNPJ fora da rede negociada da sua empresa (confira se digitou certo)" };

  return {
    registro: {
      ...(extras as Partial<LinhaPreco>),
      cnpj,
      combustivel,
      preco,
      data_ref: dataRef,
      fonte,
      empresa_id: empresaId,
    },
  };
}

function contextoDoPosto(extras: ExtrasPreco): string | undefined {
  const nome = typeof extras.razao_social === "string" ? extras.razao_social : "";
  const local = [extras.municipio, extras.uf].filter((v): v is string => typeof v === "string" && v !== "").join("/");
  const t = [nome, local].filter(Boolean).join(" · ");
  return t || undefined;
}

function divergenciaDe(linha: number, motivo: string, campos: CamposPreco, extras: ExtrasPreco, fonte: string): Divergencia {
  return { linha, motivo, contexto: contextoDoPosto(extras), campos, extras, origem: fonte };
}

// Layout Pró-Frotas (posicional) — campos editáveis + extras da linha.
function lerLinhaProFrotas(linha: unknown[]): { campos: CamposPreco; extras: ExtrasPreco } {
  return {
    campos: {
      cnpj: texto(linha[COL.cnpj]),
      combustivel: texto(linha[COL.produto]),
      preco: texto(linha[COL.precoPosto]),
      dataVigencia: textoOuNull(linha[COL.dataVigencia]) ?? "",
    },
    extras: {
      data_atualizacao: celulaData(linha[COL.dataAtualizacao]),
      razao_social: textoOuNull(linha[COL.pontoDeVenda]),
      municipio: textoOuNull(linha[COL.cidade]),
      uf: resolverUf(textoOuNull(linha[COL.uf])),
      codigo_profrotas: textoOuNull(linha[COL.codigoProfrotas]),
      codigo_abadi: textoOuNull(linha[COL.codigoAbadi]),
      preco_anterior: numero(linha[COL.precoAnterior]),
      preco_referencia: numero(linha[COL.precoReferencia]),
      status: textoOuNull(linha[COL.status]),
      status_ponto_venda: textoOuNull(linha[COL.statusPontoVenda]),
      origem_alteracao: textoOuNull(linha[COL.origemAlteracao]),
      bandeira: textoOuNull(linha[COL.bandeira]),
    },
  };
}

// Modelo padrão (cabeçalho por NOME de coluna) — Fase template-padrao-planilhas. Colunas
// reconhecidas: CNPJ · Combustível · Preço · Data de Vigência · Data de Atualização · Razão Social ·
// Município · UF · Bandeira (cnpj, combustivel, preco e ao menos uma das duas datas são obrigatórias).
function lerLinhaGenerica(linha: unknown[], idx: Map<string, number>): { campos: CamposPreco; extras: ExtrasPreco } {
  const pegar = (nomeColuna: string) => {
    const i = idx.get(nomeColuna);
    return i === undefined ? undefined : linha[i];
  };
  return {
    campos: {
      cnpj: texto(pegar("cnpj")),
      combustivel: texto(pegar("combustivel")),
      preco: texto(pegar("preco")),
      dataVigencia: textoOuNull(pegar("data de vigencia")) ?? "",
    },
    extras: {
      data_atualizacao: celulaData(pegar("data de atualizacao")),
      razao_social: textoOuNull(pegar("razao social")),
      municipio: textoOuNull(pegar("municipio")),
      uf: resolverUf(textoOuNull(pegar("uf"))),
      bandeira: textoOuNull(pegar("bandeira")),
    },
  };
}

// Grava em lotes de 500. Devolve o total gravado ou a mensagem de falha.
async function gravarPrecos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  registros: LinhaPreco[]
): Promise<{ sucesso: number } | { erro: string }> {
  let sucesso = 0;
  const tamanhoLote = 500;
  for (let i = 0; i < registros.length; i += tamanhoLote) {
    const lote = registros.slice(i, i + tamanhoLote);
    const { error } = await supabase.from("historico_precos").upsert(lote, { onConflict: "cnpj,combustivel,data_ref" });
    if (error) {
      return { erro: `Falha ao gravar o lote que começa no registro ${i + 1}: ${error.message}. Registros já gravados até aqui foram mantidos.` };
    }
    sucesso += lote.length;
  }
  return { sucesso };
}

// Mesmo posto+combustível pode aparecer mais de uma vez na planilha com a mesma data resolvida (ex:
// duas atualizações no mesmo dia) — o Postgres recusa o upsert nesse caso, então mantemos só a
// última linha e listamos as descartadas (grupo "Repetidas", separado dos erros).
function removerRepetidas(candidatos: ComLinha<LinhaPreco>[]) {
  return dedupeComRepetidas(
    candidatos,
    (r) => `${r.cnpj}__${r.combustivel}__${r.data_ref}`,
    (r) => `${r.cnpj} · ${r.combustivel} · ${r.data_ref}`,
    (r) => [r.razao_social, [r.municipio, r.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ") || undefined
  );
}

// Fase corrige-bloqueio-cloudflare-waf — mesma razão do route.ts de
// /api/postos/importar: trocado de Server Action pra Route Handler pra
// escapar da regra do WAF que confunde o protocolo de Server Actions com o
// CVE-2025-55183 (já corrigido nesta versão do Next, mas o Free plan da
// Cloudflare não deixa criar exceção pra essa regra).
// Bugfix de segurança (09/08/2026, achado C1 da varredura de segurança) —
// esta rota gravava direto em historico_precos usando o cliente de
// SERVICE ROLE sem checar absolutamente nada: nem sessão, nem perfil. Era a
// única das 4 rotas irmãs de importação (postos, postos-anp, importar-precos,
// inteligencia-rede/importar-precos-anp) sem essa checagem — as outras 3 já
// exigem perfil admin, e esta foi corrigida pra exigir admin também.
//
// Fase abre-import-precos-cliente (10/08/2026) — Daniel pediu pra abrir essa
// tela: "Importar preco_posto é da operação de cliente. Qualquer usuário
// cliente com permissão deveria poder importar preços de postos do
// relacionamento do cliente." Restringir a admin fazia sentido enquanto a
// rota gravava sem NENHUM filtro (era literalmente cross-tenant irrestrito),
// mas a operação do dia a dia é do cliente atualizar o preço da própria
// rede — não devia depender de um admin.
//
// Desenho adotado (as 3 perguntas foram tiradas a limpo com o Daniel):
//  1. Admin continua com o caminho antigo, sem filtro nenhum: service role,
//     as duas planilhas (Pró-Frotas e modelo padrão), CNPJ sem cliente ainda
//     grava com empresa_id null de propósito (é o uso real: uma planilha da
//     Pró-Frotas mistura postos de vários clientes, muitos ainda não
//     negociados por ninguém).
//  2. Usuário de cliente (qualquer perfil vinculado a uma empresa — inclusive
//     colaborador, não só gestor_frota/analista) pode importar as DUAS
//     planilhas, mas só grava preço de posto que já pertence à rede
//     negociada da própria empresa dele (postos_gf.empresa_id). Linha cujo
//     CNPJ não é encontrado nessa rede é ignorada (vira "erro" no resultado,
//     não cria posto novo nem vaza pra empresa de outro cliente).
//  3. Pra isso o caminho de cliente usa o CLIENTE DE SESSÃO (não o de
//     service role) tanto pra ler postos_gf quanto pra gravar em
//     historico_precos — a RLS (`postos_gf_tenant_all`,
//     `historico_precos_tenant_all`, ambas via `empresas_do_usuario()`) faz
//     a segunda camada de proteção: mesmo que o filtro em código aqui tenha
//     algum bug, o Postgres recusaria de qualquer forma gravar preço fora da
//     rede do usuário. `empresas_do_usuario()` já expande de propósito pras
//     empresas irmãs do mesmo grupo econômico (Rede de Postos) — comportamento
//     documentado e reaproveitado aqui sem precisar de lógica nova.
export async function POST(request: Request) {
  const supabaseSessao = await createClient();
  const { data: perfil } = await supabaseSessao.rpc("perfil_usuario_atual");
  const isAdmin = perfil === "admin";

  // Usuário de cliente precisa estar vinculado a pelo menos uma empresa —
  // sem isso, `empresas_do_usuario()` (e a RLS que depende dela) não libera
  // nenhuma linha de postos_gf, e a importação não teria o que atualizar.
  // Checamos isso antes de processar o arquivo pra dar um erro claro em vez
  // de "100% das linhas deram erro" sem explicação.
  if (!isAdmin) {
    const {
      data: { user },
    } = await supabaseSessao.auth.getUser();
    const { data: minhasEmpresas } = await supabaseSessao.rpc("empresas_do_usuario", {
      p_email: user?.email ?? "",
    });
    if (!minhasEmpresas || minhasEmpresas.length === 0) {
      return NextResponse.json<ResultadoImportacaoPrecos>({
        erro: "Você não está vinculado a nenhuma empresa cliente — não é possível importar preços.",
      });
    }
  }

  // M2 — protege processamento pesado (parsing de planilha).
  const limite = verificarLimite(`importar-precos:${ipDaRequisicao(request)}`, 15, 10 * 60 * 1000);
  if (!limite.permitido) return respostaLimiteExcedido(limite);

  // Admin: rota cross-tenant por natureza (ver comentário grande acima) — usa service role, enxerga e
  // grava em postos de qualquer cliente, CNPJ sem cliente ainda grava com empresa_id null de propósito.
  //
  // Cliente: usa o cliente de SESSÃO — a RLS de postos_gf e historico_precos já restringe
  // automaticamente à rede do próprio usuário (e das empresas irmãs do mesmo grupo econômico, se
  // houver). Nenhum filtro extra por empresa_id é necessário aqui: o que a SELECT abaixo devolve já É
  // a rede dele.
  const supabase = isAdmin ? createAdminClient() : supabaseSessao;

  // Casa o CNPJ do posto com o cliente dono dele (se já estiver na rede negociada em postos_gf) para
  // preencher empresa_id automaticamente. Pro caminho de cliente, isso também define quais CNPJs são
  // "conhecidos" — os demais são rejeitados.
  const { data: postos } = await supabase.from("postos_gf").select("cnpj, empresa_id");
  const empresaPorCnpj = new Map((postos ?? []).map((p) => [normalizarCNPJ(p.cnpj), p.empresa_id]));

  // ---- Reenvio das linhas corrigidas na tela (JSON) ----
  if ((request.headers.get("content-type") ?? "").includes("application/json")) {
    const corpo = (await request.json().catch(() => null)) as { itens?: Divergencia[] } | null;
    const itens = Array.isArray(corpo?.itens) ? corpo.itens.slice(0, MAX_REENVIO) : [];
    if (itens.length === 0) {
      return NextResponse.json<ResultadoImportacaoPrecos>({ erro: "Nenhuma linha para reenviar." });
    }
    const candidatos: ComLinha<LinhaPreco>[] = [];
    const divergencias: Divergencia[] = [];
    for (const item of itens) {
      const campos = camposComoTexto(item.campos, CAMPOS_EDITAVEIS) as CamposPreco;
      const extras = somenteChaves(item.extras, EXTRAS_PERMITIDOS);
      const fonte = FONTES_PERMITIDAS.includes(String(item.origem)) ? String(item.origem) : "preco_posto.xlsx";
      const linha = Number.isFinite(item.linha) ? Number(item.linha) : 0;
      const r = avaliarLinhaPreco(campos, extras, fonte, empresaPorCnpj, isAdmin);
      if ("motivo" in r) divergencias.push(divergenciaDe(linha, r.motivo, campos, extras, fonte));
      else candidatos.push({ linha, registro: r.registro });
    }
    const { unicos, repetidas } = removerRepetidas(candidatos);
    const gravacao = await gravarPrecos(supabase, unicos.map((u) => u.registro));
    if ("erro" in gravacao) return NextResponse.json<ResultadoImportacaoPrecos>({ erro: gravacao.erro });
    revalidatePath("/postos");
    revalidatePath("/inteligencia-rede");
    return NextResponse.json<ResultadoImportacaoPrecos>({
      total: itens.length,
      sucesso: gravacao.sucesso,
      erros: divergencias.length,
      duplicadas: repetidas.length,
      divergencias,
      divergenciasOcultas: 0,
      repetidas,
    });
  }

  const formData = await request.formData();

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return NextResponse.json<ResultadoImportacaoPrecos>({ erro: "Selecione o arquivo preco_posto.xlsx." });
  }

  const buffer = await arquivo.arrayBuffer();
  const linhasDaAbaProFrotas = lerAba(buffer, "Preços");
  const usaLayoutProFrotas = linhasDaAbaProFrotas.length > 0;
  const linhas = usaLayoutProFrotas ? linhasDaAbaProFrotas : lerAba(buffer);
  if (linhas.length < 2) {
    return NextResponse.json<ResultadoImportacaoPrecos>({ erro: "A planilha está vazia ou não tem nenhuma linha de dados." });
  }

  if (usaLayoutProFrotas) {
    const primeiraCelula = texto(linhas[0][COL.dataVigencia]).toLowerCase();
    if (!primeiraCelula.includes("vig")) {
      return NextResponse.json<ResultadoImportacaoPrecos>({
        erro: 'A primeira coluna da planilha precisa ser "Data de Vigência" — confira se o arquivo enviado é o modelo correto (aba "Preços").',
      });
    }
  }

  const candidatos: ComLinha<LinhaPreco>[] = [];
  const divergencias: Divergencia[] = [];
  const fonte = usaLayoutProFrotas ? "preco_posto.xlsx" : "modelo_padrao.xlsx";

  let idx = new Map<string, number>();
  if (!usaLayoutProFrotas) {
    // Não é o layout Pró-Frotas (não tem aba "Preços") — tratamos como o modelo padrão genérico,
    // mapeando por NOME de cabeçalho.
    idx = indiceColunas(linhas[0]);
    const temColunasMinimas =
      idx.has("cnpj") && idx.has("combustivel") && idx.has("preco") && (idx.has("data de vigencia") || idx.has("data de atualizacao"));
    if (!temColunasMinimas) {
      return NextResponse.json<ResultadoImportacaoPrecos>({
        erro:
          'Planilha não reconhecida: envie o arquivo "preco_posto.xlsx" da integração Pró-Frotas (aba "Preços") ou o ' +
          'modelo padrão (colunas "CNPJ", "Combustível", "Preço" e "Data de Vigência") — baixe o modelo padrão na tela de importação.',
      });
    }
  }

  for (let i = 1; i < linhas.length; i++) {
    const numeroLinha = i + 1; // linha na planilha (cabeçalho = 1)
    const { campos, extras } = usaLayoutProFrotas ? lerLinhaProFrotas(linhas[i]) : lerLinhaGenerica(linhas[i], idx);
    const r = avaliarLinhaPreco(campos, extras, fonte, empresaPorCnpj, isAdmin);
    if ("motivo" in r) divergencias.push(divergenciaDe(numeroLinha, r.motivo, campos, extras, fonte));
    else candidatos.push({ linha: numeroLinha, registro: r.registro });
  }

  const { unicos, repetidas } = removerRepetidas(candidatos);
  const gravacao = await gravarPrecos(supabase, unicos.map((u) => u.registro));
  if ("erro" in gravacao) return NextResponse.json<ResultadoImportacaoPrecos>({ erro: gravacao.erro });

  revalidatePath("/postos");
  revalidatePath("/inteligencia-rede");

  const lista = limitarLista(divergencias);
  return NextResponse.json<ResultadoImportacaoPrecos>({
    total: linhas.length - 1,
    sucesso: gravacao.sucesso,
    erros: divergencias.length,
    duplicadas: repetidas.length,
    divergencias: lista.itens,
    divergenciasOcultas: lista.ocultas,
    repetidas: limitarLista(repetidas).itens,
  });
}
