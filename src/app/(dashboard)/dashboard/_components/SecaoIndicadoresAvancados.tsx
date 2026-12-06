import Link from "next/link";
import { AbasPaineis, Aba } from "./AbasPaineis";
import { calcularPrevisaoConsumo } from "@/lib/previsaoConsumo";
import type { Database } from "@/types/database.types";
import { AjudaIcon } from "@/components/ajuda/AjudaIcon";
import GraficoVariacaoPrecosLazy from "./GraficoVariacaoPrecosLazy";
import GraficoPrevisaoConsumoLazy from "./GraficoPrevisaoConsumoLazy";
import GraficoEvolucaoPrecoMedioLazy from "./GraficoEvolucaoPrecoMedioLazy";
import GraficoEvolutivoPostosLazy, { type PontoEvolutivoPostos } from "./GraficoEvolutivoPostosLazy";
import GraficoTopPostosLazy from "./GraficoTopPostosLazy";
import GraficoEficienciaVeiculosLazy, { type ItemEficienciaVeiculo } from "./GraficoEficienciaVeiculosLazy";
import { RankingGasto, type ItemRankingGasto } from "./RankingGasto";
import { TabelaDesempenhoPorAtivo, type ItemDesempenhoAtivo } from "./TabelaDesempenhoPorAtivo";

// Indicadores avançados do Dashboard (painéis 1 a 9), separados da página pra
// carregarem em STREAMING: a página principal aparece sem esperar estas 7
// consultas; elas entram sob <Suspense> assim que ficam prontas. Antes, uma
// única consulta lenta travava a tela inteira (incidente de 27/11/2026).
type F = Database["public"]["Functions"];
type R<N extends keyof F> = { data: F[N]["Returns"] | null };
export type PromessaAvancados = Promise<
  [
    R<"indicador_variacao_precos">,
    R<"indicador_consumo_diario">,
    R<"indicador_padrao_dia_semana">,
    R<"indicador_volume_postos">,
    R<"indicador_ranking_veiculos">,
    R<"indicador_ranking_motoristas">,
    R<"desempenho_veiculos_grupo">,
    R<"cliente_saving_anp">,
    R<"cliente_mix_combustiveis">,
    R<"cliente_nao_autorizadas_motivo">,
    R<"cliente_frota_ativa">,
    R<"cliente_qualidade_hodometro">,
    R<"cliente_desvios_abastecimento">,
    R<"cliente_rankings_extremos">,
    R<"cliente_gasto_projecao">,
    R<"cliente_nf_pendente">,
    R<"cliente_negociado_vs_nao">,
  ]
>;

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function FallbackAvancados() {
  return (
    <div className="space-y-6" aria-busy="true">
      {[1, 2, 3].map((n) => (
        <div key={n} className="card p-4">
          <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-4 h-48 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
      <p className="text-center text-xs text-slate-400">Carregando indicadores avançados…</p>
    </div>
  );
}

export async function SecaoIndicadoresAvancados({
  promessa,
  paineisOcultos,
  opcoesMes,
  indAno,
  indMes,
  diasNoMes,
  diaAtual,
  isMesAtual,
  isMesFuturo,
  itensEficienciaVeiculos,
  empresaId,
  escopo = "empresa",
}: {
  empresaId?: string | null;
  escopo?: "empresa" | "grupo";
  promessa: PromessaAvancados;
  paineisOcultos: string[];
  opcoesMes: { ano: number; mes: number; label: string }[];
  indAno: number;
  indMes: number;
  diasNoMes: number;
  diaAtual: number;
  isMesAtual: boolean;
  isMesFuturo: boolean;
  itensEficienciaVeiculos: ItemEficienciaVeiculo[];
}) {
  const [
    { data: variacaoPrecos },
    { data: consumoDiario },
    { data: padraoDiaSemanaRows },
    { data: volumePostos },
    { data: rankingVeiculos },
    { data: rankingMotoristas },
    { data: desempenhoPorAtivo },
    { data: savingAnp },
    { data: mixCombustiveis },
    { data: naoAutorizadas },
    { data: frotaAtivaRaw },
    { data: hodometroRaw },
    { data: desviosRaw },
    { data: rankingsRaw },
    { data: gastoProjRaw },
    { data: nfRaw },
    { data: negociadoRaw },
  ] = await promessa;
  const paineisOcultosSet = new Set(paineisOcultos);

  // Indicador 2 — Previsão de consumo: dias reais + projeção calibrada por
  // dia da semana (só projeta se o mês selecionado for o atual e ainda
  // faltar dia pra terminar).
  const diasReaisMap = new Map<number, number>();
  const diasReaisValorMap = new Map<number, number>(); // dia do mês -> valor (R$) efetivamente gasto
  for (const d of consumoDiario ?? []) {
    const dia = new Date(`${d.dia}T00:00:00`).getDate();
    diasReaisMap.set(dia, d.litros ?? 0);
    diasReaisValorMap.set(dia, d.valor ?? 0);
  }
  const padraoDiaSemana: Record<number, number> = {};
  for (const p of padraoDiaSemanaRows ?? []) {
    padraoDiaSemana[p.dia_semana] = p.media_litros;
  }
  const dadosPrevisaoConsumo = calcularPrevisaoConsumo({
    diasReais: diasReaisMap,
    padraoDiaSemana,
    ano: indAno,
    mes: indMes,
    diasNoMes,
    diaAtual: isMesFuturo ? 0 : diaAtual,
    projetarRestante: isMesAtual,
  });
  const totalLitrosMes = Array.from(diasReaisMap.values()).reduce((s, v) => s + v, 0);
  const totalLitrosProjetado = dadosPrevisaoConsumo
    .filter((p) => p.tipo === "projetado")
    .reduce((s, p) => s + p.litros, 0);

  // Custo (R$) — reaproveita o mesmo padrão de "preço médio" já usado no
  // Indicador 3 logo abaixo (valor do dia / litros do dia, vindo da mesma
  // RPC indicador_consumo_diario), em vez de inventar uma nova fonte de
  // preço. Dias reais usam o valor efetivamente gasto (diasReaisValorMap);
  // dias projetados aplicam o preço médio do período (total gasto / total
  // litros já realizados no mês) sobre os litros projetados — mesma lógica
  // de "taxa-base calibrada pelos dias já ocorridos" do cálculo de litros,
  // só que para preço (sem sazonalidade de preço por dia da semana, que não
  // existe nos dados).
  const totalValorMes = Array.from(diasReaisValorMap.values()).reduce((s, v) => s + v, 0);
  const precoMedioMes = totalLitrosMes > 0 ? totalValorMes / totalLitrosMes : 0;
  const dadosPrevisaoConsumoComCusto = dadosPrevisaoConsumo.map((p) => {
    const dia = Number(p.diaLabel);
    const valor =
      p.tipo === "real" ? diasReaisValorMap.get(dia) ?? 0 : Math.round(p.litros * precoMedioMes * 100) / 100;
    return { ...p, valor };
  });
  const totalValorProjetado = dadosPrevisaoConsumoComCusto
    .filter((p) => p.tipo === "projetado")
    .reduce((s, p) => s + p.valor, 0);

  // Indicador 3 — Evolução do preço médio (R$/L) por dia, derivada da mesma
  // série de consumo diário (valor do dia / litros do dia).
  const dadosPrecoMedio = (consumoDiario ?? [])
    .filter((d) => (d.litros ?? 0) > 0)
    .map((d) => ({
      diaLabel: new Date(`${d.dia}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
      precoMedio: d.valor / d.litros,
    }));

  // Indicadores 4 e 5 — evolutivo e ranking dos Top 5 postos por volume.
  //
  // Fase Correção-Gráfico-Evolutivo-Postos (achado do Daniel: "gráfico
  // estranho", linha cortando no meio e eixo X voltando pro início) — a RPC
  // indicador_volume_postos ordena por (posto_nome, dia), não por dia global
  // (cada posto pode ter uma faixa de dias diferente). O bug: o Map abaixo
  // era chaveado pelo diaLabel (string "DD/MM") na ordem em que as LINHAS
  // chegavam — então os dias do 1º posto (alfabético) entravam primeiro no
  // Map, e quando o 2º posto trazia um dia ainda não visto (ex.: um dia
  // anterior aos do 1º posto), ele era inserido no FIM da ordem de iteração
  // do Map, quebrando a ordem cronológica do eixo X. Corrigido chaveando
  // pelo v.dia (ISO "AAAA-MM-DD", ordenável lexicograficamente = ordenável
  // cronologicamente) e ordenando o array final antes de virar pontos do
  // gráfico.
  const postosNomes = Array.from(new Set((volumePostos ?? []).map((v) => v.posto_nome ?? v.posto_cnpj)));
  const porDiaPostos = new Map<string, PontoEvolutivoPostos>();
  const totalPorPosto = new Map<string, number>();
  for (const v of volumePostos ?? []) {
    const nome = v.posto_nome ?? v.posto_cnpj;
    const diaLabel = new Date(`${v.dia}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    const ponto = porDiaPostos.get(v.dia) ?? { diaLabel };
    ponto[nome] = v.litros;
    porDiaPostos.set(v.dia, ponto);
    totalPorPosto.set(nome, (totalPorPosto.get(nome) ?? 0) + v.litros);
  }
  const dadosEvolutivoPostos = Array.from(porDiaPostos.entries())
    .sort(([diaA], [diaB]) => diaA.localeCompare(diaB))
    .map(([, ponto]) => ponto);
  const dadosTopPostos = Array.from(totalPorPosto.entries())
    .map(([posto, litros]) => ({ posto, litros: Math.round(litros * 10) / 10 }))
    .sort((a, b) => b.litros - a.litros);

  // Indicadores 6 e 7 — ranking de veículos e motoristas por gasto.
  const itensRankingVeiculos: ItemRankingGasto[] = (rankingVeiculos ?? []).map((v) => ({
    chave: v.placa,
    label: v.placa,
    sub: [v.marca, v.modelo].filter(Boolean).join(" ") || null,
    gasto: v.gasto_total,
    litros: v.litros_total,
    qtd: v.qtd_abastecimentos,
  }));
  const itensRankingMotoristas: ItemRankingGasto[] = (rankingMotoristas ?? []).map((m) => ({
    chave: m.motorista_nome,
    label: m.motorista_nome,
    gasto: m.gasto_total,
    litros: m.litros_total,
    qtd: m.qtd_abastecimentos,
  }));

  // Indicador 9 — Desempenho por marca/modelo/motor (agregado, não por
  // placa individual, ver TabelaDesempenhoPorAtivo).
  const itensDesempenhoPorAtivo: ItemDesempenhoAtivo[] = (desempenhoPorAtivo ?? []).map((d) => ({
    marca: d.marca,
    modelo: d.modelo,
    motor: d.motor,
    qtdVeiculos: d.qtd_veiculos,
    kmTotal: d.km_total,
    litrosTotal: d.litros_total,
    mediaKmL: d.media_km_l,
    precoMedioLitro: d.preco_medio_litro,
    custoCombustivelTotal: d.custo_combustivel_total,
    tcoTotal: d.tco_total,
    custoPorKm: d.custo_por_km,
    scoreManutencaoMedio: d.score_manutencao_medio,
    qtdCriticos: d.qtd_criticos,
  }));

  // ---- Painel 10: preço pago vs. referência ANP (mês selecionado + 6 meses) ----
  const NOME_CATEGORIA: Record<string, string> = {
    "GASOLINA COMUM": "Gasolina comum",
    "GASOLINA ADITIVADA": "Gasolina aditivada / alta octanagem",
    "ETANOL HIDRATADO": "Etanol",
    "OLEO DIESEL": "Diesel S-500",
    "OLEO DIESEL S10": "Diesel S-10",
    GNV: "GNV",
  };
  const mesSelecionadoIso = `${indAno}-${String(indMes).padStart(2, "0")}-01`;
  const linhasSaving = savingAnp ?? [];
  const resumirSaving = (linhas: typeof linhasSaving) => {
    const pago = linhas.reduce((s, l) => s + (l.valor_pago_com_referencia ?? 0), 0);
    const ref = linhas.reduce((s, l) => s + (l.valor_referencia ?? 0), 0);
    const litros = linhas.reduce((s, l) => s + l.litros, 0);
    const litrosRef = linhas.reduce((s, l) => s + (l.litros_com_referencia ?? 0), 0);
    return {
      pago,
      ref,
      diferenca: ref - pago, // >0 = pagou abaixo da ANP (economia); <0 = acima
      pct: ref > 0 ? ((ref - pago) / ref) * 100 : 0,
      cobertura: litros > 0 ? (litrosRef / litros) * 100 : 0,
      litrosRef,
    };
  };
  const savingMes = resumirSaving(linhasSaving.filter((l) => l.mes === mesSelecionadoIso));
  const savingPorCategoria = Array.from(
    new Set(linhasSaving.filter((l) => l.mes === mesSelecionadoIso).map((l) => l.categoria))
  )
    .map((cat) => ({ cat, ...resumirSaving(linhasSaving.filter((l) => l.mes === mesSelecionadoIso && l.categoria === cat)) }))
    .sort((a, b) => b.litrosRef - a.litrosRef);
  const savingPorMes = Array.from(new Set(linhasSaving.map((l) => l.mes)))
    .sort()
    .map((mes) => ({ mes, ...resumirSaving(linhasSaving.filter((l) => l.mes === mes)) }));
  const formatarPct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}%`;
  const rotuloMes = (iso: string) => {
    const [a, m] = iso.split("-");
    return new Date(Number(a), Number(m) - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
  };
  const classeDif = (v: number) =>
    v >= 0 ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400";

  // ---- Painel 11: mix de combustíveis (mês selecionado) ----
  // Participação (%) dentro da categoria. Frota pesada (diesel) e leve (gasolina/etanol) NÃO se misturam;
  // GNV e Arla ficam segregados e não somam no volume das categorias.
  const mixLinhas = mixCombustiveis ?? [];
  const GRUPOS_MIX = ["Frota pesada", "Frota leve"] as const;
  const mixPorGrupo = GRUPOS_MIX.map((g) => {
    const itens = mixLinhas.filter((l) => l.categoria === g).sort((a, b) => b.litros - a.litros);
    const totalLitros = itens.reduce((s, l) => s + l.litros, 0);
    const totalValor = itens.reduce((s, l) => s + l.valor, 0);
    return { grupo: g, itens, totalLitros, totalValor };
  }).filter((g) => g.itens.length > 0);
  const mixSegregados = mixLinhas.filter((l) => l.categoria === "GNV" || l.categoria === "Aditivo (Arla)");

  // ---- Painel 12: não autorizadas por motivo ----
  const naoAutLinhas = naoAutorizadas ?? [];
  const naoAutTotal = naoAutLinhas.reduce((s, l) => s + l.qtd, 0);
  const naoAutBase = naoAutLinhas[0]?.total_periodo ?? 0;
  const naoAutMax = Math.max(1, ...naoAutLinhas.map((l) => l.qtd));

  // ---- Painéis 13 a 15: governança operacional (frota ativa, hodômetro, desvios) ----
  type FrotaAtiva = {
    cadastrados: number; ativos: number; fora_cadastro: number; motoristas: number; postos: number; transacoes: number;
    sem_abastecimento_total: number; sem_abastecimento: { placa: string; marca: string | null; modelo: string | null; ultimo: string | null }[];
  };
  type QualidadeHodometro = { total: number; sem_hodometro: number; itens: { dim: string; chave: string; total: number; sem: number }[] };
  type Desvios = {
    avaliados: number; sem_cadastro_tanque: number; resumo: Record<string, number>; litros_acima_tanque: number;
    itens: { tipo: string; placa: string; motorista: string | null; posto: string | null; dia: string; litros: number; tanque: number | null; autonomia: number | null; km_l: number | null; severidade: number; marca: string | null; modelo: string | null }[];
  };
  const frotaAtiva = (frotaAtivaRaw as unknown as FrotaAtiva | null) ?? null;
  const qualidadeHod = (hodometroRaw as unknown as QualidadeHodometro | null) ?? null;
  const desvios = (desviosRaw as unknown as Desvios | null) ?? null;
  const pctSemHod = qualidadeHod && qualidadeHod.total > 0 ? (qualidadeHod.sem_hodometro / qualidadeHod.total) * 100 : 0;
  const ROTULO_DIM: Record<string, string> = { origem: "Por origem do dado", posto: "Por posto", placa: "Por veículo", motorista: "Por motorista" };
  const ROTULO_DESVIO: Record<string, { titulo: string; dica: string }> = {
    acima_tanque: { titulo: "Litros acima da capacidade do tanque", dica: "Abasteceu mais do que cabe no tanque cadastrado (margem de 5%)." },
    consumo_abaixo: { titulo: "Consumo muito abaixo do esperado", dica: "km/L menor que 50% da autonomia do cadastro: pode indicar abastecimento acima do necessário." },
    consumo_acima: { titulo: "Consumo acima do possível", dica: "km/L maior que 180% da autonomia: costuma ser hodômetro digitado errado." },
  };

  // ---- Painéis 16 a 19 (restantes da matriz KMV-315) ----
  type ItemPosto = { nome: string | null; municipio: string | null; uf: string | null; gasto: number; litros: number; qtd: number; indice: number };
  type Rankings = {
    veiculos_menor_gasto: { placa: string; marca: string | null; gasto: number; litros: number; qtd: number }[];
    motoristas_menor_gasto: { nome: string; gasto: number; litros: number; qtd: number }[];
    postos_maior_gasto: ItemPosto[]; postos_menor_preco: ItemPosto[]; postos_maior_preco: ItemPosto[];
  };
  type GastoProj = {
    dia_atual: number; dias_no_mes: number; gasto_atual: number; litros_atual: number; gasto_mes_anterior: number; litros_mes_anterior: number;
    gasto_mesmo_periodo_anterior: number; projetar: boolean; gasto_projetado: number | null;
    por_uf: { uf: string; gasto: number; litros: number }[]; por_tipo_veiculo: { tipo: string; gasto: number; litros: number }[];
    por_dia_semana: { dow: number; gasto: number; litros: number; dias: number }[];
  };
  type NfPendente = { total: number; com_nota: number; sem_nota: number; valor_total: number; valor_sem_nota: number; por_posto: { posto: string; sem: number; total: number; valor_sem: number }[] };
  type Negociado = {
    postos_negociados: number; litros_dentro: number; litros_fora: number; valor_dentro: number; valor_fora: number;
    fora_com_alternativa_litros: number; fora_com_alternativa_valor: number; economia_potencial: number;
    itens: { posto: string; municipio: string | null; uf: string | null; litros: number; valor: number; economia: number; qtd: number }[];
  };
  const rankings = (rankingsRaw as unknown as Rankings | null) ?? null;
  const gastoProj = (gastoProjRaw as unknown as GastoProj | null) ?? null;
  const nfPend = (nfRaw as unknown as NfPendente | null) ?? null;
  const negociado = (negociadoRaw as unknown as Negociado | null) ?? null;
  const moeda0 = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const num0 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  const NOME_DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const rotuloMesPainel = opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label ?? "";

  return (
    <AbasPaineis>
<Aba id="precos">
            {!paineisOcultosSet.has("dashboard.variacao_precos") && (
              <div className="card p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">1. Variação de preços por combustível <AjudaIcon chave="dashboard.variacao_precos" /></h3>
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                  Faixa de preço paga na rede do cliente, comparada à referência ANP do estado mais frequente.
                </p>
                <GraficoVariacaoPrecosLazy dados={variacaoPrecos ?? []} />
              </div>
            )}
</Aba>

<Aba id="consumo">
            {!paineisOcultosSet.has("dashboard.consumo_diario") && (
              <div className="card p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">2. Previsão de consumo — {opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label} <AjudaIcon chave="dashboard.consumo_diario" /></h3>
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                  Litros e custo (R$) por dia; dias restantes do mês projetados com base no padrão de consumo por dia
                  da semana (últimos 90 dias) e no preço médio do período.
                </p>
                <GraficoPrevisaoConsumoLazy dados={dadosPrevisaoConsumoComCusto} />
                {isMesAtual && diaAtual < diasNoMes && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Realizado até o dia {diaAtual}: {totalLitrosMes.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} L (
                    {formatarMoeda(totalValorMes)}) · Projeção para os {diasNoMes - diaAtual} dias restantes:{" "}
                    {totalLitrosProjetado.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} L (
                    {formatarMoeda(totalValorProjetado)}) · Total estimado do mês:{" "}
                    <strong>
                      {(totalLitrosMes + totalLitrosProjetado).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} L (
                      {formatarMoeda(totalValorMes + totalValorProjetado)})
                    </strong>
                  </p>
                )}
              </div>
            )}
</Aba>

<Aba id="precos">
            {!paineisOcultosSet.has("dashboard.evolucao_preco_medio") && (
              <div className="card p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">3. Evolução do preço médio por abastecimento (R$/L) <AjudaIcon chave="dashboard.evolucao_preco_medio" /></h3>
                <GraficoEvolucaoPrecoMedioLazy dados={dadosPrecoMedio} />
              </div>
            )}
</Aba>

<Aba id="precos">
            {(!paineisOcultosSet.has("dashboard.volume_postos") || !paineisOcultosSet.has("dashboard.ranking_top5")) && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {!paineisOcultosSet.has("dashboard.volume_postos") && (
                  <div className="card p-4">
                    <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">4. Evolutivo de volume — Top 5 postos <AjudaIcon chave="dashboard.volume_postos" /></h3>
                    <GraficoEvolutivoPostosLazy dados={dadosEvolutivoPostos} postos={postosNomes} />
                  </div>
                )}
                {!paineisOcultosSet.has("dashboard.ranking_top5") && (
                  <div className="card p-4">
                    <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">5. Top 5 postos — maior volume no período <AjudaIcon chave="dashboard.ranking_top5" /></h3>
                    <GraficoTopPostosLazy dados={dadosTopPostos} />
                  </div>
                )}
              </div>
            )}
</Aba>

<Aba id="frota">
            {!paineisOcultosSet.has("dashboard.ranking_veiculos") && (
              <div className="card p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">6. Ranking de veículos — maior gasto no período <AjudaIcon chave="dashboard.ranking_veiculos" /></h3>
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">Top 10 no gráfico; frota completa não cabe num único painel.</p>
                <RankingGasto itens={itensRankingVeiculos} colunaExtra="Placa" />
              </div>
            )}
</Aba>

<Aba id="frota">
            {!paineisOcultosSet.has("dashboard.ranking_motoristas") && (
              <div className="card p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">7. Ranking de motoristas — maior gasto no período <AjudaIcon chave="dashboard.ranking_motoristas" /></h3>
                <RankingGasto itens={itensRankingMotoristas} colunaExtra="Motorista" />
              </div>
            )}
</Aba>

<Aba id="consumo">
            {!paineisOcultosSet.has("dashboard.eficiencia_veiculos") && (
              <div className="card p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">8. Eficiência real por veículo <AjudaIcon chave="dashboard.eficiencia_veiculos" /></h3>
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                  KM rodado e km/L calculados a partir de hodômetros consecutivos reais dos abastecimentos, de qualquer
                  meio de pagamento integrado (GF). Não inclui comparação com rota planejada — sem dado real de GPS/trajetória,
                  essa parte não é confiável para exibir aqui.
                </p>
                <GraficoEficienciaVeiculosLazy dados={itensEficienciaVeiculos} />
              </div>
            )}
</Aba>

<Aba id="consumo">
            {!paineisOcultosSet.has("dashboard.desempenho_por_ativo") && (
              <div className="card p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">9. Desempenho por marca/modelo/motor <AjudaIcon chave="dashboard.desempenho_por_ativo" /></h3>
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                  Km/L, R$/L pago, custo por km (TCO) e score de manutenção agrupados pelas características do veículo —
                  use pra comparar se vale continuar comprando essa marca/modelo/motor ou trocar de fornecedor.
                </p>
                <TabelaDesempenhoPorAtivo dados={itensDesempenhoPorAtivo} />
              </div>
            )}
</Aba>
<Aba id="precos">
      {!paineisOcultosSet.has("dashboard.saving_anp") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            10. Preço pago vs. referência ANP — {opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label ?? ""}
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Compara o preço de bomba pago com a média ANP da semana do abastecimento (município; se não houver, estado;
            depois Brasil). Valores positivos indicam preço abaixo da referência. Descontos negociados não estão
            incluídos: o dado recebido traz só o preço de bomba.
          </p>
          {savingMes.litrosRef === 0 ? (
            <p className="text-sm text-slate-400">Sem abastecimentos com referência ANP no período.</p>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Pago (bomba)</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{formatarMoeda(savingMes.pago)}</p>
                </div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Referência ANP</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{formatarMoeda(savingMes.ref)}</p>
                </div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    {savingMes.diferenca >= 0 ? "Economia vs. ANP" : "Acima da ANP"}
                  </p>
                  <p className={`mt-1 text-lg font-semibold ${classeDif(savingMes.diferenca)}`}>
                    {formatarMoeda(Math.abs(savingMes.diferenca))} ({formatarPct(savingMes.pct)})
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Litros com referência</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{savingMes.cobertura.toFixed(0)}%</p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="overflow-x-auto">
                  <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                    Por combustível (mês selecionado) —{" "}
                    <Link
                      href={`/dashboard/preco-anp?${new URLSearchParams({ ...(empresaId ? { empresa: empresaId } : {}), mesAno: `${indAno}-${indMes}`, ...(escopo === "grupo" ? { escopo: "grupo" } : {}) }).toString()}`}
                      className="font-semibold text-frota-700 hover:underline"
                    >
                      ver detalhe por posto, cidade e abastecimento →
                    </Link>
                  </p>
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Combustível</th>
                        <th className="py-2 pr-3">Pago</th>
                        <th className="py-2 pr-3">Ref. ANP</th>
                        <th className="py-2">Diferença</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {savingPorCategoria.map((c) => (
                        <tr key={c.cat}>
                          <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">
                            <Link
                              href={`/dashboard/preco-anp?${new URLSearchParams({ ...(empresaId ? { empresa: empresaId } : {}), mesAno: `${indAno}-${indMes}`, ...(escopo === "grupo" ? { escopo: "grupo" } : {}), cat: c.cat }).toString()}`}
                              className="underline decoration-dotted underline-offset-2 hover:text-frota-700"
                            >
                              {NOME_CATEGORIA[c.cat] ?? c.cat}
                            </Link>
                          </td>
                          <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarMoeda(c.pago)}</td>
                          <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarMoeda(c.ref)}</td>
                          <td className={`py-2 tabular-nums font-medium ${classeDif(c.diferenca)}`}>{formatarPct(c.pct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="overflow-x-auto">
                  <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Evolução mensal (6 meses)</p>
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Mês</th>
                        <th className="py-2 pr-3">Pago</th>
                        <th className="py-2 pr-3">Ref. ANP</th>
                        <th className="py-2">Diferença</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {savingPorMes.map((m) => (
                        <tr key={m.mes}>
                          <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{rotuloMes(m.mes)}</td>
                          <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarMoeda(m.pago)}</td>
                          <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarMoeda(m.ref)}</td>
                          <td className={`py-2 tabular-nums font-medium ${classeDif(m.diferenca)}`}>{formatarPct(m.pct)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
</Aba>

<Aba id="gasto">
      {!paineisOcultosSet.has("dashboard.mix_combustiveis") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            11. Mix de combustíveis — {opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label ?? ""}
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Participação de cada produto no volume da sua categoria. Frota pesada (diesel) e frota leve (gasolina e etanol)
            ficam separadas para não distorcer as médias. GNV e Arla aparecem à parte e não entram nesses totais.
          </p>
          {mixPorGrupo.length === 0 && mixSegregados.length === 0 ? (
            <p className="text-sm text-slate-400">Sem abastecimentos no período.</p>
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                {mixPorGrupo.map((g) => (
                  <div key={g.grupo}>
                    <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                      {g.grupo} — {g.totalLitros.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} L · {formatarMoeda(g.totalValor)}
                    </p>
                    <div className="space-y-2">
                      {g.itens.map((i) => {
                        const pct = g.totalLitros > 0 ? (i.litros / g.totalLitros) * 100 : 0;
                        return (
                          <div key={i.produto}>
                            <div className="mb-0.5 flex items-baseline justify-between text-sm">
                              <span className="text-slate-700 dark:text-slate-300">{i.produto}</span>
                              <span className="tabular-nums text-slate-600 dark:text-slate-300">
                                {i.litros.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} L ·{" "}
                                <strong>{pct.toFixed(1).replace(".", ",")}%</strong>
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                              <div className="h-full rounded-full bg-frota-500" style={{ width: `${Math.max(pct, 1)}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              {mixSegregados.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {mixSegregados.map((i) => (
                    <div key={i.produto} className="rounded-lg border border-slate-100 p-3 text-sm dark:border-slate-700">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{i.produto} (à parte)</p>
                      <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                        {i.litros.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} {i.produto === "GNV" ? "m³" : "L"} · {formatarMoeda(i.valor)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
</Aba>

<Aba id="gasto">
      {!paineisOcultosSet.has("dashboard.nao_autorizadas") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            12. Não autorizadas por motivo — {opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label ?? ""}
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Tentativas de abastecimento recusadas ou canceladas. Mostra onde a operação trava (código expirado, limite de
            crédito, veículo fora do raio do posto etc.).
          </p>
          {naoAutLinhas.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhuma tentativa recusada ou cancelada no período.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-700 dark:text-slate-300">
                <strong>{naoAutTotal}</strong> de {naoAutBase} tentativas (
                <strong>{naoAutBase > 0 ? ((naoAutTotal / naoAutBase) * 100).toFixed(1).replace(".", ",") : "0"}%</strong>) não foram autorizadas.
              </p>
              <div className="space-y-2">
                {naoAutLinhas.map((l) => (
                  <div key={l.motivo}>
                    <div className="mb-0.5 flex items-baseline justify-between gap-2 text-sm">
                      <span className="text-slate-700 dark:text-slate-300">{l.motivo}</span>
                      <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                        <strong>{l.qtd}</strong> · {l.qtd_veiculos} veíc. · {l.qtd_postos} posto(s)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full ${l.tipo === "cancelada" ? "bg-slate-400" : "bg-amber-500"}`}
                        style={{ width: `${Math.max((l.qtd / naoAutMax) * 100, 2)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
</Aba>

<Aba id="frota">
      {!paineisOcultosSet.has("dashboard.frota_ativa") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            13. Frota ativa — {opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label ?? ""}
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Quantos veículos, motoristas e postos realmente movimentaram o período, frente ao que está cadastrado. Veículos cadastrados sem nenhum abastecimento merecem revisão (parados, vendidos, sem uso do cartão).
          </p>
          {!frotaAtiva ? (
            <p className="text-sm text-slate-400">Sem dados no período.</p>
          ) : (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Veículos ativos</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {frotaAtiva.ativos} <span className="text-sm font-normal text-slate-500">de {frotaAtiva.cadastrados}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {frotaAtiva.cadastrados > 0 ? ((frotaAtiva.ativos / frotaAtiva.cadastrados) * 100).toFixed(0) : 0}% da frota cadastrada
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Motoristas ativos</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{frotaAtiva.motoristas}</p>
                </div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Postos utilizados</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{frotaAtiva.postos}</p>
                </div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Transações</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{frotaAtiva.transacoes}</p>
                  {frotaAtiva.fora_cadastro > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">{frotaAtiva.fora_cadastro} placa(s) sem cadastro</p>}
                </div>
              </div>
              {frotaAtiva.sem_abastecimento_total > 0 && (
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-slate-700 dark:text-slate-300">
                    {frotaAtiva.sem_abastecimento_total} veículo(s) cadastrado(s) sem abastecimento no período (mostrando os 30 com uso mais recente)
                  </summary>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2 pr-3">Placa</th>
                          <th className="py-2 pr-3">Veículo</th>
                          <th className="py-2">Último abastecimento</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {frotaAtiva.sem_abastecimento.map((v) => (
                          <tr key={v.placa}>
                            <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{v.placa}</td>
                            <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{[v.marca, v.modelo].filter(Boolean).join(" ") || "—"}</td>
                            <td className="py-2 text-slate-600 dark:text-slate-300">{v.ultimo ? v.ultimo.split("-").reverse().join("/") : "nunca"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </>
          )}
        </div>
      )}
</Aba>

<Aba id="consumo">
      {!paineisOcultosSet.has("dashboard.qualidade_hodometro") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            14. Qualidade do hodômetro — {opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label ?? ""}
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Sem hodômetro não há km/L nem custo por km confiáveis. Mostra quantos abastecimentos chegaram sem a leitura (Arla e GNV ficam de fora) e onde cobrar a captura.
          </p>
          {!qualidadeHod || qualidadeHod.total === 0 ? (
            <p className="text-sm text-slate-400">Sem abastecimentos no período.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-700 dark:text-slate-300">
                <strong className={pctSemHod > 50 ? "text-amber-700 dark:text-amber-400" : ""}>{pctSemHod.toFixed(1).replace(".", ",")}%</strong> dos {qualidadeHod.total} abastecimentos vieram sem hodômetro ({qualidadeHod.sem_hodometro}).
              </p>
              <div className="grid gap-6 lg:grid-cols-2">
                {(["origem", "posto", "placa", "motorista"] as const).map((dim) => {
                  const itens = qualidadeHod.itens.filter((i) => i.dim === dim);
                  if (itens.length === 0) return null;
                  return (
                    <div key={dim}>
                      <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">{ROTULO_DIM[dim]} (os que mais deixaram de informar)</p>
                      <div className="space-y-2">
                        {itens.map((i) => {
                          const p = i.total > 0 ? (i.sem / i.total) * 100 : 0;
                          return (
                            <div key={i.chave}>
                              <div className="mb-0.5 flex items-baseline justify-between gap-2 text-sm">
                                <span className="truncate text-slate-700 dark:text-slate-300">{i.chave}</span>
                                <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                                  {i.sem}/{i.total} · <strong>{p.toFixed(0)}%</strong>
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                                <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(p, 2)}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
</Aba>

<Aba id="consumo">
      {!paineisOcultosSet.has("dashboard.desvios_abastecimento") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            15. Desvios de abastecimento — {opcoesMes.find((o) => o.ano === indAno && o.mes === indMes)?.label ?? ""}
          </h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Abastecimentos atípicos cruzando capacidade do tanque e autonomia do cadastro do veículo. São indícios para conferir, não prova de irregularidade: dependem de tanque, autonomia e hodômetro corretos.
          </p>
          {!desvios || desvios.avaliados === 0 ? (
            <p className="text-sm text-slate-400">Sem abastecimentos no período.</p>
          ) : desvios.itens.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nenhum desvio encontrado em {desvios.avaliados} abastecimentos avaliados.
              {desvios.sem_cadastro_tanque > 0 ? ` ${desvios.sem_cadastro_tanque} sem tanque cadastrado não puderam ser avaliados.` : ""}
            </p>
          ) : (
            <div className="space-y-5">
              <p className="text-xs text-slate-500">
                {desvios.avaliados} abastecimentos avaliados
                {desvios.sem_cadastro_tanque > 0 ? ` · ${desvios.sem_cadastro_tanque} sem tanque cadastrado (não avaliados no tanque)` : ""}
                {desvios.litros_acima_tanque > 0 ? ` · ${Math.round(desvios.litros_acima_tanque)} L acima da capacidade` : ""}
              </p>
              {(["acima_tanque", "consumo_abaixo", "consumo_acima"] as const).map((tipo) => {
                const itens = desvios.itens.filter((i) => i.tipo === tipo);
                if (itens.length === 0) return null;
                return (
                  <div key={tipo}>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {ROTULO_DESVIO[tipo].titulo} ({desvios.resumo[tipo] ?? itens.length})
                    </p>
                    <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">{ROTULO_DESVIO[tipo].dica} Mostrando os {itens.length} mais graves.</p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="py-2 pr-3">Data</th>
                            <th className="py-2 pr-3">Placa</th>
                            <th className="py-2 pr-3">Motorista</th>
                            <th className="py-2 pr-3">Posto</th>
                            <th className="py-2 pr-3 text-right">Litros</th>
                            <th className="py-2 pr-3 text-right">Tanque</th>
                            <th className="py-2 pr-3 text-right">km/L</th>
                            <th className="py-2 text-right">Autonomia</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                          {itens.map((i, idx) => (
                            <tr key={`${tipo}-${idx}`}>
                              <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{i.dia.split("-").reverse().join("/")}</td>
                              <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{i.placa}</td>
                              <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{i.motorista ?? "—"}</td>
                              <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{i.posto ?? "—"}</td>
                              <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{i.litros.toFixed(1).replace(".", ",")}</td>
                              <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{i.tanque ?? "—"}</td>
                              <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{i.km_l != null ? i.km_l.toFixed(1).replace(".", ",") : "—"}</td>
                              <td className="py-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{i.autonomia ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
</Aba>

<Aba id="frota">
      {!paineisOcultosSet.has("dashboard.rankings_extremos") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">16. Rankings: promotores e postos — {rotuloMesPainel}</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Os 10 menores gastos (veículos e motoristas com ao menos 3 abastecimentos) e os postos por gasto e por preço. O índice de preço compara o que se pagou com a média da própria frota
            no mesmo produto: 100 = na média, abaixo de 100 = pagou menos. Postos só entram no índice com 3 abastecimentos e 100 L.
          </p>
          {!rankings ? (
            <p className="text-sm text-slate-400">Sem dados no período.</p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Veículos de menor gasto</p>
                {rankings.veiculos_menor_gasto.length === 0 ? <p className="text-sm text-slate-400">Sem veículos com 3 ou mais abastecimentos.</p> : (
                  <table className="w-full text-left text-sm"><tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {rankings.veiculos_menor_gasto.map((v) => (
                      <tr key={v.placa}><td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{v.placa}<span className="ml-1 text-xs text-slate-400">{v.marca ?? ""}</span></td>
                        <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(v.gasto)}</td>
                        <td className="py-1.5 text-right tabular-nums text-xs text-slate-500">{num0(v.litros)} L · {v.qtd}x</td></tr>
                    ))}
                  </tbody></table>
                )}
              </div>
              <div>
                <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Motoristas de menor gasto</p>
                {rankings.motoristas_menor_gasto.length === 0 ? <p className="text-sm text-slate-400">Sem motoristas com 3 ou mais abastecimentos.</p> : (
                  <table className="w-full text-left text-sm"><tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {rankings.motoristas_menor_gasto.map((m) => (
                      <tr key={m.nome}><td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{m.nome}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(m.gasto)}</td>
                        <td className="py-1.5 text-right tabular-nums text-xs text-slate-500">{num0(m.litros)} L · {m.qtd}x</td></tr>
                    ))}
                  </tbody></table>
                )}
              </div>
              {([
                ["Postos com maior gasto", rankings.postos_maior_gasto],
                ["Postos mais baratos (índice de preço)", rankings.postos_menor_preco],
                ["Postos mais caros (índice de preço)", rankings.postos_maior_preco],
              ] as const).map(([titulo, itens]) => (
                <div key={titulo}>
                  <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">{titulo}</p>
                  {itens.length === 0 ? <p className="text-sm text-slate-400">Sem postos na amostra mínima.</p> : (
                    <table className="w-full text-left text-sm"><tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {itens.map((p, i) => (
                        <tr key={`${titulo}-${i}`}>
                          <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{(p.nome ?? "Posto não informado").trim()}<span className="ml-1 text-xs text-slate-400">{[p.municipio, p.uf].filter(Boolean).join("/")}</span></td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(p.gasto)}</td>
                          <td className={`py-1.5 text-right tabular-nums text-xs font-medium ${p.indice > 100 ? "text-amber-700 dark:text-amber-400" : "text-green-700 dark:text-green-400"}`}>{p.indice.toFixed(1).replace(".", ",")}</td>
                        </tr>
                      ))}
                    </tbody></table>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
</Aba>

<Aba id="gasto">
      {!paineisOcultosSet.has("dashboard.gasto_projecao") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">17. Gasto, volume e projeção — {rotuloMesPainel}</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Visão operacional (data do abastecimento). A projeção do mês soma o gasto até hoje à média de cada dia da semana nos últimos 90 dias, aplicada aos dias que faltam. É uma estimativa, não inclui mudança de preço.
          </p>
          {!gastoProj ? <p className="text-sm text-slate-400">Sem dados no período.</p> : (() => {
            const varMesmoPeriodo = gastoProj.gasto_mesmo_periodo_anterior > 0 ? ((gastoProj.gasto_atual - gastoProj.gasto_mesmo_periodo_anterior) / gastoProj.gasto_mesmo_periodo_anterior) * 100 : null;
            const precoMedio = gastoProj.litros_atual > 0 ? gastoProj.gasto_atual / gastoProj.litros_atual : 0;
            const maxDow = Math.max(1, ...gastoProj.por_dia_semana.map((d) => d.gasto / Math.max(d.dias, 1)));
            return (
              <>
                <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Gasto até o dia {gastoProj.dia_atual}</p><p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{moeda0(gastoProj.gasto_atual)}</p>
                    {varMesmoPeriodo !== null && <p className={`text-xs ${varMesmoPeriodo > 0 ? "text-amber-700 dark:text-amber-400" : "text-green-700 dark:text-green-400"}`}>{varMesmoPeriodo > 0 ? "+" : ""}{varMesmoPeriodo.toFixed(1).replace(".", ",")}% vs. mesmo período do mês anterior</p>}</div>
                  <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Volume</p><p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{num0(gastoProj.litros_atual)} L</p><p className="text-xs text-slate-500">preço médio ponderado {precoMedio.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 3 })}/L</p></div>
                  <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{gastoProj.projetar ? `Projeção do mês (${gastoProj.dias_no_mes} dias)` : "Total do mês"}</p><p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{moeda0(gastoProj.projetar && gastoProj.gasto_projetado != null ? gastoProj.gasto_projetado : gastoProj.gasto_atual)}</p></div>
                  <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Mês anterior (fechado)</p><p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{moeda0(gastoProj.gasto_mes_anterior)}</p><p className="text-xs text-slate-500">{num0(gastoProj.litros_mes_anterior)} L</p></div>
                </div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <div>
                    <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Média de gasto por dia da semana</p>
                    <div className="space-y-1.5">{gastoProj.por_dia_semana.map((d) => { const m = d.gasto / Math.max(d.dias, 1); return (
                      <div key={d.dow} className="flex items-center gap-2 text-xs"><span className="w-8 text-slate-500">{NOME_DOW[d.dow]}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"><div className="h-full rounded-full bg-frota-500" style={{ width: `${Math.max((m / maxDow) * 100, 2)}%` }} /></div>
                        <span className="w-20 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(m)}</span></div>); })}</div>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Por UF</p>
                    <table className="w-full text-left text-sm"><tbody className="divide-y divide-slate-100 dark:divide-slate-700">{gastoProj.por_uf.map((u) => (
                      <tr key={u.uf}><td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{u.uf}</td><td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(u.gasto)}</td><td className="py-1.5 text-right text-xs tabular-nums text-slate-500">{num0(u.litros)} L</td></tr>))}</tbody></table>
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Por tipo de veículo</p>
                    <table className="w-full text-left text-sm"><tbody className="divide-y divide-slate-100 dark:divide-slate-700">{gastoProj.por_tipo_veiculo.map((t) => (
                      <tr key={t.tipo}><td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{t.tipo}</td><td className="py-1.5 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(t.gasto)}</td><td className="py-1.5 text-right text-xs tabular-nums text-slate-500">{num0(t.litros)} L</td></tr>))}</tbody></table>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}
</Aba>

<Aba id="gasto">
      {!paineisOcultosSet.has("dashboard.nf_pendente") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">18. Recolha de nota fiscal — {rotuloMesPainel}</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Abastecimentos autorizados do período com e sem nota fiscal vinculada, e o valor em R$ ainda sem nota (impacta o fechamento fiscal e o fluxo de caixa). Meta de referência: 80 a 90% de recolha.
          </p>
          {!nfPend || nfPend.total === 0 ? <p className="text-sm text-slate-400">Sem abastecimentos no período.</p> : (() => {
            const pct = (nfPend.com_nota / nfPend.total) * 100;
            return (
              <>
                <div className="mb-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Recolha</p><p className={`mt-1 text-lg font-semibold ${pct < 80 ? "text-amber-700 dark:text-amber-400" : "text-green-700 dark:text-green-400"}`}>{pct.toFixed(1).replace(".", ",")}%</p><p className="text-xs text-slate-500">{nfPend.com_nota} de {nfPend.total}</p></div>
                  <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Sem nota</p><p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{nfPend.sem_nota}</p></div>
                  <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Valor sem nota</p><p className="mt-1 text-lg font-semibold text-amber-700 dark:text-amber-400">{moeda0(nfPend.valor_sem_nota)}</p><p className="text-xs text-slate-500">de {moeda0(nfPend.valor_total)} no período</p></div>
                </div>
                {nfPend.por_posto.length > 0 && (
                  <><p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Postos com maior valor sem nota</p>
                  <table className="w-full text-left text-sm"><tbody className="divide-y divide-slate-100 dark:divide-slate-700">{nfPend.por_posto.map((p) => (
                    <tr key={p.posto}><td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">{p.posto.trim()}</td><td className="py-1.5 pr-3 text-right text-xs tabular-nums text-slate-500">{p.sem}/{p.total}</td><td className="py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(p.valor_sem)}</td></tr>))}</tbody></table></>
                )}
              </>
            );
          })()}
        </div>
      )}
</Aba>

<Aba id="precos">
      {!paineisOcultosSet.has("dashboard.negociado_vs_nao") && (
        <div className="card p-4">
          <h3 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">19. Posto negociado vs. não negociado — {rotuloMesPainel}</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Quanto se abasteceu fora da rede negociada em cidades onde já existe um posto negociado. A economia potencial compara com o preço que a própria frota pagou nos postos negociados da mesma cidade e produto.
          </p>
          {!negociado || negociado.postos_negociados === 0 ? (
            <p className="text-sm text-slate-400">Nenhum posto com negociação aceita cadastrado para este cliente.</p>
          ) : (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Na rede negociada</p><p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{moeda0(negociado.valor_dentro)}</p><p className="text-xs text-slate-500">{num0(negociado.litros_dentro)} L · {negociado.postos_negociados} posto(s)</p></div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Fora da rede</p><p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{moeda0(negociado.valor_fora)}</p><p className="text-xs text-slate-500">{num0(negociado.litros_fora)} L</p></div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Fora, com posto negociado na cidade</p><p className="mt-1 text-lg font-semibold text-amber-700 dark:text-amber-400">{moeda0(negociado.fora_com_alternativa_valor)}</p><p className="text-xs text-slate-500">{num0(negociado.fora_com_alternativa_litros)} L</p></div>
                <div className="rounded-lg border border-slate-100 p-3 dark:border-slate-700"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Economia potencial</p><p className="mt-1 text-lg font-semibold text-green-700 dark:text-green-400">{moeda0(negociado.economia_potencial)}</p></div>
              </div>
              {negociado.itens.length === 0 ? <p className="text-sm text-slate-400">Nenhum abastecimento fora da rede em cidades com posto negociado.</p> : (
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500 dark:text-slate-400"><tr><th className="py-2 pr-3">Posto fora da rede</th><th className="py-2 pr-3">Cidade</th><th className="py-2 pr-3 text-right">Litros</th><th className="py-2 pr-3 text-right">Valor</th><th className="py-2 text-right">Economia est.</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">{negociado.itens.map((i, idx) => (
                    <tr key={idx}><td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{i.posto.trim()}</td><td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{[i.municipio, i.uf].filter(Boolean).join("/")}</td><td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{num0(i.litros)}</td><td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{moeda0(i.valor)}</td><td className="py-2 text-right tabular-nums text-green-700 dark:text-green-400">{moeda0(i.economia)}</td></tr>))}</tbody>
                </table>
              )}
            </>
          )}
        </div>
      )}
</Aba>

    </AbasPaineis>
  );
}
