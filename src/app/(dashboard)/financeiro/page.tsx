import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { resolverEmpresaAtual } from "@/lib/empresaAtual";
import {
  formatarMoeda,
  formatarMesAnoSemFuso,
  NOMES_MES,
  type CategoriaOrcamento,
} from "@/lib/financeiro";
import { resumoAjustesAbastecimentos } from "@/lib/ajustesAbastecimentos";
import { buscarCiclosAbertos, agruparCiclosPorContraparte } from "@/lib/ciclosAbertos";
import { SecaoAjustesAbastecimentos } from "../_components/SecaoAjustesAbastecimentos";
import { IndicadoresFinanceirosFni } from "../_components/IndicadoresFinanceirosFni";
import { CobrancaEmAberto, type FaturaCobranca } from "./_components/CobrancaEmAberto";
import { SecaoContasReceberFretes } from "./_components/SecaoContasReceberFretes";
import { SecaoContasPagar } from "./_components/SecaoContasPagar";
import { SecaoMovimentoBancario } from "./_components/SecaoMovimentoBancario";
import GraficoEvolucaoFinanceiraLazy, { type PontoFinanceiro } from "./_components/GraficoEvolucaoFinanceiraLazy";
import { FormularioOrcamento } from "./_components/FormularioOrcamento";
import { FormularioCustoFixo } from "./_components/FormularioCustoFixo";
import { TabelaOrcamento, type LinhaOrcamento } from "./_components/TabelaOrcamento";
import { TabelaCustosFixos, type LinhaCustoFixo } from "./_components/TabelaCustosFixos";
import { SecaoDreFrota, type DreFrotaDados } from "./_components/SecaoDreFrota";
import { AjudaIcon } from "@/components/ajuda/AjudaIcon";
import { LogoProvedor } from "@/components/LogoProvedor";
// Fase Redesign-Telas-Densas (12/08/2026) — pedido do Daniel: aplicar o
// mesmo toque visual do Dashboard/Veículos (cor + ícone por indicador) nas
// telas mais usadas do dia a dia. Ver @/components/IndicadorColorido.
import { IndicadorColorido } from "@/components/IndicadorColorido";
import { DollarSign, Gauge, ClipboardList, TrendingUp, TrendingDown, Fuel, Wrench, Receipt } from "lucide-react";
import { GraficoResumoFinanceiro } from "./_components/GraficoResumoFinanceiro";

type SearchParams = { empresa?: string };

// Painel Financeiro do cliente (Fase 22): consolida o que já existia
// espalhado (custo de combustível e manutenção, já rastreados desde as
// Fases 3/8/9) com o que era novo — custos fixos (seguro, IPVA,
// licenciamento, rastreamento, multas) e orçamento planejado por mês. O
// detalhamento por centro de custo já existe no Dashboard (seção "Por
// Centro de Custo", Fase 8) — aqui só linkamos pra lá em vez de duplicar.
export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { empresa: empresaParam } = await searchParams;
  const supabase = await createClient();
  const { empresas, empresaSelecionada, perfil } = await resolverEmpresaAtual(supabase, empresaParam);
  const ehAdmin = perfil === "admin";

  const agora = new Date();
  const inicioMesAtual = new Date(agora.getFullYear(), agora.getMonth(), 1);
  const fimMesAtual = new Date(agora.getFullYear(), agora.getMonth() + 1, 0);
  const seisMesesAtras = new Date(agora.getFullYear(), agora.getMonth() - 5, 1);
  const paraISO = (d: Date) => d.toISOString().slice(0, 10);

  // Fase 27.70 — pedido do Daniel: seção "Ajustes de abastecimento" também
  // no painel financeiro do cliente (impacto financeiro dos ajustes aceitos
  // é justamente um indicador financeiro).
  const JANELA_AJUSTES_DIAS = 30;
  const desdeAjustesIso = new Date(Date.now() - JANELA_AJUSTES_DIAS * 24 * 60 * 60 * 1000).toISOString();
  const resumoAjustes = empresaSelecionada
    ? await resumoAjustesAbastecimentos(supabase, {
        lado: "cliente",
        empresaId: empresaSelecionada,
        desde: desdeAjustesIso,
      })
    : null;

  // Fase 27.75 — pedido do Daniel: painel financeiro do cliente precisa
  // mostrar a "cobrança em aberto" — faturas emitidas pelos postos com quem
  // negociou (faturas_postos.empresa_cliente_id), cruzando TODOS os postos.
  // Nome do posto resolvido via negociacoes_postos (mesmo truque das Fases
  // 27.71/27.72 — faturas_postos não denormaliza nome do posto, e um join
  // direto em `empresas` esbarraria na mesma RLS cross-tenant da Fase 27.68).
  let faturasCobranca: FaturaCobranca[] = [];
  let negociacoesDoCliente: {
    empresa_posto_id: string;
    posto_nome: string | null;
    status: string;
  }[] = [];
  // Fase 27.108 — ciclo/prazo agora é atributo do CLIENTE (empresas), único
  // pra qualquer posto com quem ele negocie — não varia mais por linha de
  // negociacoes_postos.
  let cicloFaturamentoDiasCliente = 30;
  if (empresaSelecionada) {
    const [{ data: negociacoesData }, { data: clienteEmpresa }] = await Promise.all([
      supabase
        .from("negociacoes_postos")
        .select("empresa_posto_id, posto_nome, status")
        .eq("empresa_cliente_id", empresaSelecionada),
      supabase
        .from("empresas")
        .select("ciclo_faturamento_dias")
        .eq("id", empresaSelecionada)
        .maybeSingle(),
    ]);
    negociacoesDoCliente = (negociacoesData ?? []).filter(
      (n): n is typeof n & { empresa_posto_id: string } => n.empresa_posto_id !== null
    );
    const nomePorPostoId = new Map(negociacoesDoCliente.map((n) => [n.empresa_posto_id, n.posto_nome]));

    // Fase Auditoria-Paginacao (17/08/2026, risco médio) — cap fixo de 200
    // alimentava a "Cobrança em Aberto" (agrupamento por posto) — fatura mais
    // antiga em aberto podia ficar de fora se a empresa já tivesse mais de
    // 200 faturas históricas com esse posto. Busca em lotes de 1.000.
    const LOTE_FATURAS_POSTOS = 1000;
    const faturasData: {
      id: string;
      empresa_posto_id: string;
      periodo_inicio: string;
      periodo_fim: string;
      vencimento: string;
      valor_total: number;
      status: string;
    }[] = [];
    let offsetFaturas = 0;
    for (;;) {
      const { data: lote } = await supabase
        .from("faturas_postos")
        .select("id, empresa_posto_id, periodo_inicio, periodo_fim, vencimento, valor_total, status")
        .eq("empresa_cliente_id", empresaSelecionada)
        .order("vencimento", { ascending: false })
        .range(offsetFaturas, offsetFaturas + LOTE_FATURAS_POSTOS - 1);
      const linhas = lote ?? [];
      if (linhas.length === 0) break;
      faturasData.push(...linhas);
      if (linhas.length < LOTE_FATURAS_POSTOS) break;
      offsetFaturas += LOTE_FATURAS_POSTOS;
    }

    faturasCobranca = faturasData.map((f) => ({
      ...f,
      posto_nome: nomePorPostoId.get(f.empresa_posto_id) ?? null,
    }));
    if (clienteEmpresa) {
      cicloFaturamentoDiasCliente = clienteEmpresa.ciclo_faturamento_dias;
    }
  }

  // Fase 27.84 — pedido do Daniel: o ciclo ATUAL (ainda não fechado pelo
  // robô) não aparecia em nenhum painel financeiro, só depois de fechado.
  const todosCiclosAbertos = empresaSelecionada ? await buscarCiclosAbertos(supabase) : [];
  const ciclosAbertosDoCliente = todosCiclosAbertos.filter((c) => c.empresa_cliente_id === empresaSelecionada);

  // Fase 27.85 — pedido do Daniel: mesmo agrupamento por contraparte do
  // lado do posto, agora do lado do cliente (agrupado por POSTO).
  const ciclosAbertosPorPosto = new Map(ciclosAbertosDoCliente.map((c) => [c.empresa_posto_id, c]));
  const linhasPorPosto = agruparCiclosPorContraparte({
    negociacoes: negociacoesDoCliente
      .filter((n) => n.status === "aceita")
      .map((n) => ({
        contraparteId: n.empresa_posto_id,
        contraparteNome: n.posto_nome,
        cicloFaturamentoDias: cicloFaturamentoDiasCliente,
      })),
    faturas: faturasCobranca.map((f) => ({
      contraparteId: f.empresa_posto_id,
      contraparteNome: f.posto_nome,
      status: f.status,
      vencimento: f.vencimento,
      valorTotal: f.valor_total,
    })),
    ciclosAbertosPorContraparte: ciclosAbertosPorPosto,
    hojeIso: paraISO(agora),
  });

  let indicadores: {
    custo_combustivel: number;
    litros_abastecidos: number;
    km_rodado: number;
    custo_manutencao: number;
    custo_fixos: number;
    custo_total: number;
    custo_por_km: number | null;
    orcamento_planejado: number;
  } | null = null;
  let evolucao: PontoFinanceiro[] = [];
  let centrosCusto: { id: string; nome: string }[] = [];
  let ultimosCustosFixos: {
    id: string;
    tipo: string;
    valor: number;
    competencia: string;
    descricao: string | null;
    placa: string | null;
    centro_custo_id: string | null;
    origem: string;
  }[] = [];
  let orcamentosDoMes: {
    id: string;
    categoria: string;
    valor_planejado: number;
    centro_custo_id: string | null;
  }[] = [];
  let indicadoresPorCentro: {
    centro_custo_id: string;
    centro_custo_nome: string;
    custo_combustivel: number;
    custo_manutencao: number;
    custo_fixos: number;
  }[] = [];
  // Fase 27.133 — consolidado de combustível por meio de pagamento
  // (Pró-Frotas, Valecard, RedeFrota, TicketLog, Veloe...), mesmo mês do
  // painel principal.
  let indicadoresPorProvedor: {
    provedor: string;
    custo_combustivel: number;
    litros: number;
    qtd_abastecimentos: number;
  }[] = [];
  // Fase DRE-Gerencial (26/07/2026) — o DRE de Frota só faz sentido pra
  // quem fatura frete pros próprios clientes (decisão confirmada com o
  // Daniel: "só quem fatura frete"). Gate = existe ao menos 1
  // faturas_fretes histórica não cancelada; sem isso, dre_frota() sempre
  // devolveria receita zero e a seção não diria nada.
  let dreFrota: DreFrotaDados | null = null;
  let temReceitaDeFrete = false;

  if (empresaSelecionada) {
    const [
      { data: indicadoresData },
      { data: evolucaoData },
      { data: centrosCustoData },
      { data: custosFixosData },
      { data: orcamentosData },
      { data: indicadoresPorCentroData },
      { data: indicadoresPorProvedorData },
      { data: faturaFreteExistente },
    ] = await Promise.all([
        supabase
          .rpc("indicadores_financeiros", {
            p_empresa_id: empresaSelecionada,
            p_data_inicio: paraISO(inicioMesAtual),
            p_data_fim: paraISO(fimMesAtual),
          })
          .single(),
        supabase.rpc("indicadores_financeiros_evolucao", {
          p_empresa_id: empresaSelecionada,
          p_data_inicio: paraISO(seisMesesAtras),
          p_data_fim: paraISO(fimMesAtual),
        }),
        supabase.from("centros_custo").select("id, nome").eq("empresa_id", empresaSelecionada).order("nome"),
        supabase
          .from("custos_fixos")
          .select("id, tipo, valor, competencia, descricao, placa, centro_custo_id, origem")
          .eq("empresa_id", empresaSelecionada)
          .order("competencia", { ascending: false })
          .limit(10),
        supabase
          .from("orcamentos")
          .select("id, categoria, valor_planejado, centro_custo_id")
          .eq("empresa_id", empresaSelecionada)
          .eq("ano", agora.getFullYear())
          .eq("mes", agora.getMonth() + 1),
        // Mesmo período do indicador do mês (não os 6 meses da evolução) —
        // precisa bater com o mês do orçamento pra "Realizado" fazer sentido.
        supabase.rpc("indicadores_financeiros_por_centro_custo", {
          p_empresa_id: empresaSelecionada,
          p_data_inicio: paraISO(inicioMesAtual),
          p_data_fim: paraISO(fimMesAtual),
        }),
        // Fase 27.133 — RPC aditiva, mesmo período do indicador do mês.
        supabase.rpc("indicadores_financeiros_por_provedor", {
          p_empresa_id: empresaSelecionada,
          p_data_inicio: paraISO(inicioMesAtual),
          p_data_fim: paraISO(fimMesAtual),
        }),
        // Fase DRE-Gerencial — gate do DRE de Frota (ver comentário acima).
        supabase
          .from("faturas_fretes")
          .select("id")
          .eq("empresa_id", empresaSelecionada)
          .neq("status", "cancelada")
          .limit(1)
          .maybeSingle(),
      ]);

    indicadores = indicadoresData;
    evolucao = (evolucaoData ?? []).map((p) => ({
      mes: formatarMesAnoSemFuso(p.mes),
      combustivel: p.custo_combustivel,
      manutencao: p.custo_manutencao,
      custosFixos: p.custo_fixos,
    }));
    centrosCusto = centrosCustoData ?? [];
    ultimosCustosFixos = custosFixosData ?? [];
    orcamentosDoMes = orcamentosData ?? [];
    indicadoresPorCentro = indicadoresPorCentroData ?? [];
    indicadoresPorProvedor = indicadoresPorProvedorData ?? [];
    temReceitaDeFrete = !!faturaFreteExistente;

    if (temReceitaDeFrete) {
      const { data: dreFrotaData } = await supabase
        .rpc("dre_frota", {
          p_empresa_id: empresaSelecionada,
          p_data_inicio: paraISO(inicioMesAtual),
          p_data_fim: paraISO(fimMesAtual),
        })
        .single();
      dreFrota = dreFrotaData ?? null;
    }
  }

  // Orçamento "geral" (sem centro de custo — vale pra frota inteira) compara
  // com o total da empresa; orçamento de um centro de custo específico
  // precisa comparar com o realizado DAQUELE centro, não da empresa toda —
  // por isso o mapa abaixo é por centro_custo_id, e "geral" usa os
  // indicadores gerais (indicadores, já filtrados por empresa/mês).
  const realizadoPorCategoria: Record<CategoriaOrcamento, number> = {
    geral: indicadores?.custo_total ?? 0,
    combustivel: indicadores?.custo_combustivel ?? 0,
    manutencao: indicadores?.custo_manutencao ?? 0,
    custos_fixos: indicadores?.custo_fixos ?? 0,
  };

  const realizadoPorCentro: Record<string, Record<CategoriaOrcamento, number>> = {};
  for (const c of indicadoresPorCentro) {
    realizadoPorCentro[c.centro_custo_id] = {
      geral: c.custo_combustivel + c.custo_manutencao + c.custo_fixos,
      combustivel: c.custo_combustivel,
      manutencao: c.custo_manutencao,
      custos_fixos: c.custo_fixos,
    };
  }

  function nomeCentroCusto(centroCustoId: string | null): string {
    if (!centroCustoId) return "Frota inteira";
    return centrosCusto.find((c) => c.id === centroCustoId)?.nome ?? "—";
  }

  function realizadoDoOrcamento(o: { categoria: string; centro_custo_id: string | null }): number {
    const categoria = o.categoria as CategoriaOrcamento;
    if (o.centro_custo_id) return realizadoPorCentro[o.centro_custo_id]?.[categoria] ?? 0;
    return realizadoPorCategoria[categoria] ?? 0;
  }

  // Custo fixo só é editável/excluível se a competência cai no mês vigente
  // (pedido do Daniel — não mexer em lançamento de mês já fechado). Parse
  // manual da string "YYYY-MM-DD" pra evitar o bug de fuso horário já
  // corrigido na Fase 23.1 (new Date() em data sem hora desloca pro fuso
  // local, que pode "voltar" um dia/mês em UTC-3).
  function custoFixoEditavel(competenciaISO: string): boolean {
    const [ano, mes] = competenciaISO.slice(0, 10).split("-").map(Number);
    return ano === agora.getFullYear() && mes === agora.getMonth() + 1;
  }

  const linhasOrcamento: LinhaOrcamento[] = orcamentosDoMes.map((o) => ({
    id: o.id,
    centroCustoNome: nomeCentroCusto(o.centro_custo_id),
    categoria: o.categoria as CategoriaOrcamento,
    valorPlanejado: o.valor_planejado,
    realizado: realizadoDoOrcamento(o),
  }));

  const linhasCustosFixos: LinhaCustoFixo[] = ultimosCustosFixos.map((c) => ({
    id: c.id,
    tipo: c.tipo,
    valor: c.valor,
    competencia: c.competencia,
    descricao: c.descricao,
    placa: c.placa,
    centroCustoId: c.centro_custo_id,
    origem: c.origem,
    editavel: custoFixoEditavel(c.competencia),
  }));

  // Fase 27.78 — achado real (reportado pelo Daniel, print mostrando
  // "Selecione um cliente" pro usuário admin): o item de menu que o admin
  // usa é "Painel Financeiro" (aponta pra cá), mas esta tela sempre foi só
  // o painel de custo/orçamento de UM cliente selecionado — pro admin, sem
  // selecionar ninguém, isso não fazia sentido nenhum (ele não é "de" um
  // cliente). Os indicadores da FNI (MRR, faturamento, churn — Fase 27.73)
  // só existiam em /assinaturas, uma rota separada que o admin não
  // necessariamente sabe que existe. Agora, quando é admin E nenhum cliente
  // específico está selecionado, mostra os indicadores da FNI aqui mesmo —
  // se o admin selecionar um cliente no seletor, continua vendo o painel de
  // custo NORMAL daquele cliente (não perde a funcionalidade existente).
  const mostrarFni = ehAdmin && !empresaSelecionada;

  return (
    <div>
      <CabecalhoPagina
        titulo="Painel Financeiro"
        descricao={
          mostrarFni
            ? "Indicadores financeiros da FNI — planos, cobrança e MRR. Selecione um cliente abaixo para ver o painel de custo dele."
            : `Custo de combustível, manutenção, custos fixos e orçamento — ${NOMES_MES[agora.getMonth()]}/${agora.getFullYear()}.`
        }
      />

      {empresas.length > 1 && (
        <form className="mb-4 flex items-end gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Cliente</label>
            <select name="empresa" defaultValue={empresaSelecionada ?? ""} className="input text-sm">
              <option value="">{ehAdmin ? "Indicadores da FNI" : "Selecione um cliente..."}</option>
              {empresas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-secondary text-sm">
            Filtrar
          </button>
        </form>
      )}

      {mostrarFni && <IndicadoresFinanceirosFni />}

      {!ehAdmin && !empresaSelecionada && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Selecione um cliente para ver o painel financeiro dele.
        </p>
      )}

      {empresaSelecionada && indicadores && (
        <>
          {(() => {
            const estourouOrcamento =
              indicadores.orcamento_planejado > 0 && indicadores.custo_total > indicadores.orcamento_planejado;
            const saldo = indicadores.orcamento_planejado - indicadores.custo_total;
            return (
              <>
                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <IndicadorColorido
                    cor="sky"
                    icon={DollarSign}
                    label="Custo total do mês"
                    valor={formatarMoeda(indicadores.custo_total)}
                    ajudaChave="financeiro.custo_total"
                  />
                  <IndicadorColorido
                    cor="violet"
                    icon={Gauge}
                    label="Custo por km"
                    valor={indicadores.custo_por_km != null ? formatarMoeda(indicadores.custo_por_km) : "—"}
                    ajudaChave="financeiro.custo_por_km"
                  />
                  <IndicadorColorido
                    cor="amber"
                    icon={ClipboardList}
                    label="Orçamento planejado"
                    valor={formatarMoeda(indicadores.orcamento_planejado)}
                    ajudaChave="financeiro.orcamento_planejado"
                  />
                  <IndicadorColorido
                    cor={estourouOrcamento ? "red" : "green"}
                    icon={estourouOrcamento ? TrendingDown : TrendingUp}
                    label="Saldo do orçamento"
                    valor={formatarMoeda(saldo)}
                    ajudaChave="financeiro.saldo_orcamento"
                  />
                </div>

                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <IndicadorColorido
                    cor="sky"
                    icon={Fuel}
                    label="Combustível"
                    valor={formatarMoeda(indicadores.custo_combustivel)}
                    ajudaChave="financeiro.combustivel"
                  />
                  <IndicadorColorido
                    cor="amber"
                    icon={Wrench}
                    label="Manutenção"
                    valor={formatarMoeda(indicadores.custo_manutencao)}
                    ajudaChave="financeiro.manutencao"
                  />
                  <IndicadorColorido
                    cor="violet"
                    icon={Receipt}
                    label="Custos fixos"
                    valor={formatarMoeda(indicadores.custo_fixos)}
                    ajudaChave="financeiro.custos_fixos"
                  />
                </div>
              </>
            );
          })()}

          <GraficoResumoFinanceiro
            categorias={[
              { label: "Combustível", total: indicadores.custo_combustivel },
              { label: "Manutenção", total: indicadores.custo_manutencao },
              { label: "Custos fixos", total: indicadores.custo_fixos },
            ]}
            porProvedor={indicadoresPorProvedor.map((p) => ({ provedor: p.provedor, custo: p.custo_combustivel }))}
          />

          {indicadoresPorProvedor.length > 0 && (
            <div className="card mb-6 overflow-x-auto p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">Consolidado por meio de pagamento</h2>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-300">
                Combustível abastecido no mês, por meio de pagamento. Ticket Log, Edenred, Veloe... cobram
                você diretamente, fora do FNI — veja essas faturas em &quot;Contas a Pagar&quot; mais abaixo.
                &quot;Cobrança em aberto&quot; (negociação direta com posto) é um quadro à parte.
              </p>
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500 dark:text-slate-300">
                  <tr>
                    <th className="py-2 pr-4">Meio de pagamento</th>
                    <th className="py-2 pr-4">Abastecimentos</th>
                    <th className="py-2 pr-4">Litros</th>
                    <th className="py-2">Custo de combustível</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {indicadoresPorProvedor.map((p) => (
                    <tr key={p.provedor} className="transition-colors hover:bg-frota-50/60">
                      <td className="py-2.5 pr-4">
                        <LogoProvedor provedor={p.provedor} className="h-5 w-auto" />
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{p.qtd_abastecimentos}</td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{p.litros.toLocaleString("pt-BR")}</td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-300">{formatarMoeda(p.custo_combustivel)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <SecaoMovimentoBancario
            empresaId={empresaSelecionada}
            inicioISO={paraISO(inicioMesAtual)}
            fimISO={paraISO(fimMesAtual)}
          />

          {dreFrota && <SecaoDreFrota dados={dreFrota} />}

          <div className="card mb-6 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Evolução mensal (últimos 6 meses) <AjudaIcon chave="financeiro.evolucao_mensal" />
              </h2>
              <Link href={`/centros-custo?empresa=${empresaSelecionada}`} className="text-xs text-frota-600 hover:underline">
                Ver detalhamento por centro de custo →
              </Link>
            </div>
            <GraficoEvolucaoFinanceiraLazy dados={evolucao} />
          </div>

          <div className="card mb-6 flex items-center justify-between p-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Receita e custo por viagem planejada</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Orçamento (combustível, pedágios, diárias, manutenção) e receita de cada viagem, com margem
                estimada — ver em Planos de Viagem.
              </p>
            </div>
            <Link href={`/planos-viagem?empresa=${empresaSelecionada}`} className="btn-secondary shrink-0 text-sm">
              Ver Planos de Viagem →
            </Link>
          </div>

          {orcamentosDoMes.length > 0 && (
            <div className="card mb-6 overflow-x-auto p-6">
              <h2 className="mb-4 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Orçamento do mês por categoria <AjudaIcon chave="financeiro.orcamento_por_categoria" />
              </h2>
              <TabelaOrcamento linhas={linhasOrcamento} />
            </div>
          )}

          <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="card p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">Planejar orçamento</h2>
              <FormularioOrcamento empresaId={empresaSelecionada} centrosCusto={centrosCusto} />
            </div>
            <div className="card p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-slate-100">Lançar custo fixo</h2>
              <FormularioCustoFixo empresaId={empresaSelecionada} centrosCusto={centrosCusto} />
              <p className="mt-3 text-xs text-slate-400">
                Também dá pra receber esses custos automaticamente de um sistema externo (seguradora, ERP)
                — veja{" "}
                <Link href="/integracoes" className="text-frota-600 hover:underline">
                  Integrações
                </Link>
                .
              </p>
            </div>
          </div>

          <div className="card overflow-x-auto p-6">
            <h2 className="mb-4 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Últimos custos fixos lançados <AjudaIcon chave="financeiro.custos_fixos_lancados" />
            </h2>
            <TabelaCustosFixos linhas={linhasCustosFixos} />
          </div>

          <CobrancaEmAberto
            faturas={faturasCobranca}
            linhas={linhasPorPosto}
            empresaId={empresaSelecionada}
            ciclosAbertos={ciclosAbertosDoCliente}
          />

          <SecaoContasReceberFretes empresaId={empresaSelecionada} />

          <SecaoContasPagar empresaId={empresaSelecionada} />

          {resumoAjustes && (
            <div className="mt-6">
              <SecaoAjustesAbastecimentos
                pendentes={resumoAjustes.pendentes}
                aceitosNoPeriodo={resumoAjustes.aceitosNoPeriodo}
                impactoFinanceiro={resumoAjustes.impactoFinanceiro}
                ultimosAjustes={resumoAjustes.ultimosAjustes}
                diasPeriodo={JANELA_AJUSTES_DIAS}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Indicador() local removido — troca pelo IndicadorColorido compartilhado
// (@/components/IndicadorColorido, ver Fase Redesign-Telas-Densas).
