// Conteúdo compartilhado do Assistente FNI: cartões por tema (tela inicial),
// sugestões de continuação e sugestão por tela (botão flutuante / Ctrl+K).
import type { VisaoAssistente } from "@/lib/assistentePosto";

export type TemaAssistente = {
  id: string;
  titulo: string;
  perguntas: string[];
};

export const TEMAS_ASSISTENTE: TemaAssistente[] = [
  {
    id: "custos",
    titulo: "Custos",
    perguntas: [
      "Qual a previsão de custo com combustível da minha frota até o fim do mês?",
      "Mostre em gráfico o custo de combustível por mês nos últimos 6 meses",
      "Gasto por meio de pagamento (PróFrotas, PDV, outros) nos últimos 90 dias",
    ],
  },
  {
    id: "rotas",
    titulo: "Rotas e preços",
    perguntas: [
      "Qual o melhor posto para abastecer Diesel S-10 entre Curitiba e São Paulo?",
      "Mostre a variação de preço da Gasolina Comum entre Florianópolis e Porto Alegre",
    ],
  },
  {
    id: "veiculos",
    titulo: "Veículos e motoristas",
    perguntas: [
      "Quais os 10 veículos que mais gastaram com combustível este ano? (gráfico)",
      "Qual veículo está sem manutenção registrada há mais tempo?",
      "Quantos motoristas ativos temos por centro de custo?",
    ],
  },
  {
    id: "regras",
    titulo: "Regras e cadastros",
    perguntas: [
      "Parametrize os veículos da Fiat com consumo médio entre 9 e 12 km/l para autorizar o abastecimento",
    ],
  },
  {
    id: "operacao",
    titulo: "Multas, fretes e estoque",
    perguntas: [
      "Quais multas estão em aberto e quanto somam? Mostre por motorista",
      "Fretes por status neste ano, em gráfico",
      "Quais peças estão com estoque abaixo do mínimo?",
    ],
  },
  {
    id: "ajuda",
    titulo: "Como usar a FNI",
    perguntas: [
      "Como funciona a integração com o Pró-Frotas?",
      "O que preciso configurar pra abastecimentos aparecerem certo nos indicadores?",
    ],
  },
];

// Sugestões de continuação após uma resposta (genéricas, valem para qualquer tema).
export const CONTINUACOES_ASSISTENTE = [
  "Detalhe isso por veículo",
  "Compare com o período anterior",
  "Explique em poucas palavras o que mais chama atenção",
];

// ---------------------------------------------------------------------------
// Visão POSTO REVENDEDOR: perguntas sobre vendas, preços, clientes, negociações,
// faturas e despesas do posto (nada de frota própria, veículos ou rotas).
// ---------------------------------------------------------------------------
export const TEMAS_ASSISTENTE_POSTO: TemaAssistente[] = [
  {
    id: "vendas",
    titulo: "Vendas",
    perguntas: [
      "Quanto vendi de combustível nos últimos 30 dias, por produto? (gráfico)",
      "Mostre em gráfico minhas vendas por mês nos últimos 6 meses",
      "Vendas por meio de pagamento (PróFrotas, PDV, outros) nos últimos 90 dias",
    ],
  },
  {
    id: "clientes",
    titulo: "Clientes de frota",
    perguntas: [
      "Quais clientes mais abasteceram no meu posto este mês? (top 10 em gráfico)",
      "Quais clientes tinham movimento e pararam de abastecer nos últimos 30 dias?",
    ],
  },
  {
    id: "precos",
    titulo: "Preços",
    perguntas: [
      "Meus preços de hoje estão acima ou abaixo da média da ANP na minha cidade?",
      "Quais combustíveis estão com preço desatualizado há mais de 7 dias?",
    ],
  },
  {
    id: "negociacoes",
    titulo: "Negociações",
    perguntas: [
      "Quais negociações estão aguardando a minha resposta?",
      "Quais acordos vigentes vencem nos próximos 60 dias?",
      "Quais clientes têm acordo de preço comigo e a que preço?",
    ],
  },
  {
    id: "financeiro",
    titulo: "Financeiro",
    perguntas: [
      "Quanto vou receber nos próximos 30 dias? Separe por faixa de vencimento",
      "Quais faturas estão em atraso e de quais clientes?",
      "Como está o resultado (DRE) deste mês?",
      "Minhas despesas por tipo neste ano, em gráfico",
    ],
  },
  {
    id: "ajustes",
    titulo: "Ajustes de abastecimento",
    perguntas: ["Quais ajustes de abastecimento estão pendentes para eu responder?", "Quantos ajustes foram aceitos e recusados nos últimos 90 dias?"],
  },
  {
    id: "ajuda",
    titulo: "Como usar a FNI",
    perguntas: [
      "Como atualizo os preços do meu posto na FNI?",
      "Como funciona a negociação de preço com clientes de frota?",
      "Como consulto e confirmo o recebimento de uma fatura?",
    ],
  },
];

export const CONTINUACOES_ASSISTENTE_POSTO = [
  "Detalhe isso por cliente",
  "Compare com o mês anterior",
  "Explique em poucas palavras o que mais chama atenção",
];

const SUGESTAO_PADRAO_POSTO = "Quanto vendi de combustível nos últimos 30 dias, por produto?";

const SUGESTOES_POR_TELA_POSTO: { prefixo: string; sugestao: string }[] = [
  { prefixo: "/dashboard", sugestao: "Quais clientes mais abasteceram no meu posto este mês?" },
  { prefixo: "/abastecimentos", sugestao: "Vendas por meio de pagamento nos últimos 90 dias" },
  { prefixo: "/financeiro", sugestao: "Quanto vou receber nos próximos 30 dias? Separe por faixa de vencimento" },
  { prefixo: "/faturas", sugestao: "Quais faturas estão em atraso e de quais clientes?" },
  { prefixo: "/negociac", sugestao: "Quais negociações estão aguardando a minha resposta?" },
  { prefixo: "/meu-posto", sugestao: "Meus preços de hoje estão acima ou abaixo da média da ANP na minha cidade?" },
  { prefixo: "/precos", sugestao: "Meus preços de hoje estão acima ou abaixo da média da ANP na minha cidade?" },
  { prefixo: "/clientes-posto", sugestao: "Quais clientes mais abasteceram no meu posto este mês?" },
  { prefixo: "/relatorios-posto", sugestao: "Mostre em gráfico minhas vendas por mês nos últimos 6 meses" },
  { prefixo: "/inteligencia-comercial-posto", sugestao: "Quais clientes tinham movimento e pararam de abastecer nos últimos 30 dias?" },
];

export function temasDaVisao(visao: VisaoAssistente = "frota"): TemaAssistente[] {
  return visao === "posto" ? TEMAS_ASSISTENTE_POSTO : TEMAS_ASSISTENTE;
}

export function continuacoesDaVisao(visao: VisaoAssistente = "frota"): string[] {
  return visao === "posto" ? CONTINUACOES_ASSISTENTE_POSTO : CONTINUACOES_ASSISTENTE;
}

// Exemplos curtos para o campo "Pergunte à FNI" do Dashboard.
export function exemplosDashboard(visao: VisaoAssistente = "frota"): { placeholder: string; sugestoes: string[] } {
  return visao === "posto"
    ? {
        placeholder: "Ex.: quanto vou receber nos próximos 30 dias?",
        sugestoes: [
          "Quais clientes mais abasteceram no meu posto este mês?",
          "Meus preços estão acima ou abaixo da ANP na minha cidade?",
          "Quais faturas estão em atraso?",
        ],
      }
    : {
        placeholder: "Ex.: qual a previsão de gasto com combustível até o fim do mês?",
        sugestoes: [
          "Qual a previsão de custo com combustível até o fim do mês?",
          "Quais veículos gastam acima da média este mês?",
          "Quais multas estão em aberto?",
        ],
      };
}

// Sugestão por tela: primeira rota que casar (prefixo) vence.
const SUGESTOES_POR_TELA: { prefixo: string; sugestao: string }[] = [
  { prefixo: "/dashboard", sugestao: "Quais veículos gastam acima da média este mês?" },
  { prefixo: "/abastecimentos", sugestao: "Gasto por meio de pagamento nos últimos 90 dias" },
  { prefixo: "/veiculos", sugestao: "Quais os 10 veículos que mais gastaram com combustível este ano?" },
  { prefixo: "/motoristas", sugestao: "Quantos motoristas ativos temos por centro de custo?" },
  { prefixo: "/multas", sugestao: "Quais multas estão em aberto e quanto somam? Mostre por motorista" },
  { prefixo: "/fretes", sugestao: "Fretes por status neste ano, em gráfico" },
  { prefixo: "/roteirizacao", sugestao: "Qual o melhor posto para abastecer Diesel S-10 entre Curitiba e São Paulo?" },
  { prefixo: "/parametros-uso", sugestao: "Parametrize os veículos da Fiat com consumo médio entre 9 e 12 km/l" },
  { prefixo: "/manutencao", sugestao: "Qual veículo está sem manutenção registrada há mais tempo?" },
  { prefixo: "/financeiro", sugestao: "Qual a previsão de custo com combustível até o fim do mês?" },
];

export function sugestaoParaTela(pathname: string, visao: VisaoAssistente = "frota"): string {
  if (visao === "posto") {
    return (
      SUGESTOES_POR_TELA_POSTO.find((s) => pathname === s.prefixo || pathname.startsWith(s.prefixo))?.sugestao ?? SUGESTAO_PADRAO_POSTO
    );
  }
  return (
    SUGESTOES_POR_TELA.find((s) => pathname === s.prefixo || pathname.startsWith(s.prefixo + "/"))?.sugestao ??
    "Qual a previsão de custo com combustível da minha frota até o fim do mês?"
  );
}

// Caminho que abre o Assistente já enviando uma pergunta.
export function caminhoAssistenteComPergunta(pergunta: string, empresaId?: string | null): string {
  const q = new URLSearchParams({ pergunta });
  if (empresaId) q.set("empresa", empresaId);
  return `/assistente?${q.toString()}`;
}
