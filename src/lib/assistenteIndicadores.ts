import type Anthropic from "@anthropic-ai/sdk";
import type { createClient } from "@/lib/supabase/server";

// Etapa 2D (06/12/2026) — "Indicadores oficiais" do Assistente FNI.
//
// Antes, o Assistente respondia TODA pergunta de número escrevendo SQL por
// conta própria (ferramenta consultar_banco). Para totais simples isso bate com
// o painel, mas diverge fácil em visão de grupo, data de faturamento, saving,
// negadas e rebate — cada resposta recalculava do seu jeito. Esta ferramenta
// chama as MESMAS funções do banco usadas pelo Dashboard, pela tela Rebate e
// Saving, pela API e pelo PWA (camada única de KPIs, Etapas 1 e 2). Assim o
// número do chat é, por construção, o mesmo da tela.
//
// O SQL livre continua disponível para o que esta ferramenta não cobre
// (rankings, listas, detalhes).

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const INDICADORES = ["resumo", "negadas", "rebate_termometro", "saving_veia"] as const;
export type Indicador = (typeof INDICADORES)[number];
export const DIMENSOES_NEGADAS = ["motivo", "posto", "motorista", "veiculo", "dia", "mes"] as const;
const CHAVES_FILTRO = ["uf", "municipio", "bandeira", "produto", "placa", "posto_cnpj", "provedor", "centro_custo_id"] as const;
const MAX_DIAS = 400;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export type EntradaIndicadores = {
  indicador: Indicador;
  inicio: string;
  fim: string;
  escopo: "empresa" | "grupo";
  tipoData: "operacao" | "faturamento";
  filtros: Record<string, string>;
  dimensao: (typeof DIMENSOES_NEGADAS)[number];
  dataRef: string;
};

function dataValida(t: unknown): t is string {
  return typeof t === "string" && DATA_ISO.test(t) && !Number.isNaN(new Date(`${t}T00:00:00Z`).getTime());
}

// Valida e normaliza o que o modelo mandou. Devolve uma mensagem de erro (string)
// quando algo está fora do esperado — o modelo lê a mensagem e corrige a chamada.
export function validarEntradaIndicadores(entrada: unknown, hojeIso: string): EntradaIndicadores | string {
  if (!entrada || typeof entrada !== "object") return "Entrada inválida.";
  const e = entrada as Record<string, unknown>;

  const indicador = e.indicador;
  if (typeof indicador !== "string" || !(INDICADORES as readonly string[]).includes(indicador)) {
    return `"indicador" deve ser um de: ${INDICADORES.join(", ")}.`;
  }

  const escopo = e.escopo === "grupo" ? "grupo" : "empresa";
  const tipoData = e.tipo_data === "faturamento" ? "faturamento" : "operacao";
  const dataRef = dataValida(e.data_ref) ? e.data_ref : hojeIso;

  let inicio = "";
  let fim = "";
  if (indicador !== "rebate_termometro") {
    if (!dataValida(e.inicio) || !dataValida(e.fim)) return '"inicio" e "fim" são obrigatórios no formato AAAA-MM-DD.';
    inicio = e.inicio;
    fim = e.fim;
    if (fim < inicio) return '"fim" precisa ser igual ou posterior a "inicio".';
    const dias = (new Date(`${fim}T00:00:00Z`).getTime() - new Date(`${inicio}T00:00:00Z`).getTime()) / 86_400_000;
    if (dias > MAX_DIAS) return `Período máximo de ${MAX_DIAS} dias por chamada. Divida em períodos menores.`;
  }

  const dimensao = typeof e.dimensao === "string" && (DIMENSOES_NEGADAS as readonly string[]).includes(e.dimensao) ? e.dimensao : "motivo";

  // Só chaves conhecidas e valores de texto: o filtro vai para o banco como jsonb.
  const filtros: Record<string, string> = {};
  if (e.filtros && typeof e.filtros === "object") {
    for (const chave of CHAVES_FILTRO) {
      const v = (e.filtros as Record<string, unknown>)[chave];
      if (typeof v === "string" && v.trim()) filtros[chave] = v.trim().slice(0, 100);
    }
  }

  return {
    indicador: indicador as Indicador,
    inicio,
    fim,
    escopo,
    tipoData,
    filtros,
    dimensao: dimensao as EntradaIndicadores["dimensao"],
    dataRef,
  };
}

export const FERRAMENTA_INDICADORES: Anthropic.Tool = {
  name: "consultar_indicadores",
  description:
    "Indicadores OFICIAIS da frota, calculados pelas mesmas funções do Dashboard e da tela Rebate e Saving (o número sai igual ao da tela). " +
    "indicador='resumo': litros, valor total, preço médio por litro, qtd de abastecimentos, veículos, motoristas, postos e Saving ANP (economia vs preço médio ANP), num período. " +
    "indicador='negadas': abastecimentos negados agrupados por 'dimensao' (motivo, posto, motorista, veiculo, dia, mes). " +
    "indicador='rebate_termometro': posição de cada contrato de rebate (ciclo, mês, trimestre, ano) na data_ref: realizado, meta, quanto falta, projeção, rebate estimado. " +
    "indicador='saving_veia': diferença entre o preço de bomba (planilha de preços do posto do cliente) e o preço negociado pago, por mês e produto. " +
    "Sempre usa a empresa selecionada pelo usuário; escopo='grupo' soma as empresas do grupo econômico que ele pode ver.",
  input_schema: {
    type: "object",
    properties: {
      indicador: { type: "string", enum: [...INDICADORES] },
      inicio: { type: "string", description: "Data inicial AAAA-MM-DD (obrigatória, exceto em rebate_termometro)." },
      fim: { type: "string", description: "Data final AAAA-MM-DD, inclusiva (obrigatória, exceto em rebate_termometro)." },
      escopo: { type: "string", enum: ["empresa", "grupo"], description: "Padrão: empresa." },
      tipo_data: {
        type: "string",
        enum: ["operacao", "faturamento"],
        description: "Data base do período. operacao = data do abastecimento (padrão). faturamento = vencimento do boleto. Vale para resumo e saving_veia.",
      },
      filtros: {
        type: "object",
        description: "Só para indicador='resumo'. Chaves opcionais: uf, municipio, bandeira, produto, placa, posto_cnpj, provedor, centro_custo_id.",
        properties: Object.fromEntries(CHAVES_FILTRO.map((c) => [c, { type: "string" }])),
      },
      dimensao: { type: "string", enum: [...DIMENSOES_NEGADAS], description: "Só para indicador='negadas'. Padrão: motivo." },
      data_ref: { type: "string", description: "Só para rebate_termometro: data de referência AAAA-MM-DD (padrão: hoje)." },
    },
    required: ["indicador"],
  },
};

// Executa a chamada já validada. Roda com o cliente do usuário logado: as
// funções do banco aplicam as mesmas regras de acesso das telas (kpi_escopo,
// pode_ver_rebate), então o Assistente nunca vê mais do que o usuário veria.
export async function executarIndicadores(
  entrada: unknown,
  supabase: Supabase,
  empresaId: string | null | undefined,
  hojeIso: string
): Promise<{ conteudo: string; erro?: boolean }> {
  if (!empresaId) {
    return {
      conteudo:
        "Nenhum cliente selecionado. Peça ao usuário para escolher o cliente no seletor do topo (ou use consultar_banco se a pergunta não depender de um cliente).",
      erro: true,
    };
  }
  const p = validarEntradaIndicadores(entrada, hojeIso);
  if (typeof p === "string") return { conteudo: p, erro: true };

  const cliente = supabase as unknown as {
    rpc: (nome: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };

  let nome = "";
  let args: Record<string, unknown> = {};
  switch (p.indicador) {
    case "resumo":
      nome = "kpi_resumo";
      args = { p_empresa_id: empresaId, p_inicio: p.inicio, p_fim: p.fim, p_escopo: p.escopo, p_tipo_data: p.tipoData, p_filtros: p.filtros };
      break;
    case "negadas":
      nome = "kpi_negadas";
      args = { p_empresa_id: empresaId, p_inicio: p.inicio, p_fim: p.fim, p_escopo: p.escopo, p_dimensao: p.dimensao };
      break;
    case "rebate_termometro":
      nome = "cliente_rebate_termometro";
      args = { p_empresa_id: empresaId, p_data_ref: p.dataRef, p_escopo: p.escopo };
      break;
    case "saving_veia":
      nome = "cliente_saving_veia";
      args = {
        p_empresa_id: empresaId,
        p_data_inicio: p.inicio,
        p_data_fim: p.fim,
        p_escopo: p.escopo,
        p_base_data: p.tipoData === "faturamento" ? "faturamento" : "transacao",
      };
      break;
  }

  const { data, error } = await cliente.rpc(nome, args);
  if (error) {
    const semAcesso = /sem acesso|42501|permission/i.test(error.message);
    return {
      conteudo: semAcesso ? "O usuário não tem acesso a esse cliente ou a esse indicador." : `Erro ao calcular o indicador: ${error.message}`,
      erro: true,
    };
  }

  if (p.indicador === "rebate_termometro" && Array.isArray(data) && data.length === 0) {
    return {
      conteudo:
        "Nenhum contrato de rebate ativo visível para este usuário neste cliente. O rebate só aparece para o gestor da frota e o admin FNI, e só se houver contrato cadastrado pela FNI.",
    };
  }
  if (p.indicador === "saving_veia" && Array.isArray(data)) {
    // Acrescenta o saving já calculado em cada linha, para o modelo não precisar fazer conta.
    const linhas = data.map((l: Record<string, unknown>) => ({
      ...l,
      saving: Number(l.valor_bomba ?? 0) - Number(l.valor_pago_com_bomba ?? 0),
      litros_sem_preco_bomba: Number(l.litros ?? 0) - Number(l.litros_com_bomba ?? 0),
    }));
    return { conteudo: JSON.stringify({ parametros: args, linhas }) };
  }
  return { conteudo: JSON.stringify({ parametros: args, resultado: data }) };
}

export const PROMPT_INDICADORES = `## Indicadores oficiais (use ANTES do SQL livre)

Para totais e médias de abastecimento (litros, gasto, preço médio por litro, quantidade de
abastecimentos, veículos/motoristas/postos atendidos), Saving ANP, abastecimentos negados,
rebate (termômetro, meta, quanto falta) e Saving na veia, use SEMPRE a ferramenta
"consultar_indicadores". Ela usa as mesmas funções do Dashboard, então o número que você
responder é exatamente o que o usuário vê na tela. Não recalcule esses números com
consultar_banco e não "corrija" o resultado dela.
- "Este mês": inicio = primeiro dia do mês atual, fim = hoje. "Mês passado": o mês anterior inteiro.
- Visão de grupo: só use escopo='grupo' se o usuário pedir o grupo/consolidado; o padrão é a empresa selecionada.
- Data de faturamento: use tipo_data='faturamento' só se o usuário pedir explicitamente (pelo vencimento
  do boleto). O padrão é a data do abastecimento. Na resposta, diga qual data base foi usada.
- Saving ANP (indicador 'resumo', campo saving_anp): economia em relação ao preço médio ANP da região.
  Valor negativo = pagou ACIMA da média ANP; diga isso com clareza, sem amenizar.
- Saving na veia (indicador 'saving_veia'): preço de bomba da planilha de preços dos postos, que o PRÓPRIO
  CLIENTE carrega em Postos > Importar preços, contra o preço negociado pago. Litros de postos sem preço na
  planilha ficam fora do cálculo; se forem relevantes, diga quantos e oriente atualizar a planilha.
- Rebate: se a ferramenta disser que não há contrato visível, explique que o rebate é cadastrado pela FNI
  e só aparece para o gestor da frota.
- Para comparar com o período anterior, chame a ferramenta duas vezes (um período em cada chamada).
- Use consultar_banco só para o que essa ferramenta não cobre: rankings por veículo/motorista/posto,
  listas, detalhes de um abastecimento, manutenção, multas, fretes, estoque.`;
