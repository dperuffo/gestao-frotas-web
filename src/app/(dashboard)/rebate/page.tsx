import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { obterUsuarioAtual } from "@/lib/supabase/usuarioAtual";
import { resolverEmpresaAtual } from "@/lib/empresaAtual";
import { rpcCacheado } from "@/lib/rpcCacheado";
import { lerEscopo } from "@/lib/kpis";
import { hojeBrasilIso, formatarDataBr } from "@/lib/utils";
import {
  ROTULO_STATUS_APURACAO,
  agruparSaving,
  formatarLitros,
  formatarReais,
  type LinhaSavingVeia,
} from "@/lib/rebate";
import { CartaoTermometro, type LinhaTermometro } from "./_components/CartaoTermometro";

// Etapa 2C (06/12/2026) — tela do CLIENTE: termômetro de rebate (quanto
// falta para a meta do ciclo, mês, trimestre e ano), histórico das apurações
// e Saving na veia (preço de bomba x preço pago). O preço de bomba é o da
// planilha de preços dos postos que o PRÓPRIO CLIENTE carrega em Postos >
// Importar preços (historico_precos), válido na data de cada abastecimento;
// o preço pago é o negociado com o posto. Os números vêm das mesmas
// funções do banco usadas pela API e pelo PWA (cliente_rebate_termometro e
// cliente_saving_veia), então batem entre si.
//
// Quem vê: gestor do cliente e admin FNI (mesma regra de pode_ver_rebate no
// banco). Analistas e postos não veem rebate (decisão da Etapa 2).

type SearchParams = { empresa?: string; escopo?: string; meses?: string; dataBase?: string };

const OPCOES_MESES = [3, 6, 12];
const NOMES_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function rotuloMes(iso: string) {
  const [ano, mes] = iso.slice(0, 7).split("-").map(Number);
  return `${NOMES_MES[mes - 1]}/${String(ano).slice(2)}`;
}

function inicioMesesAtras(hojeIso: string, meses: number) {
  const [ano, mes] = hojeIso.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1 - (meses - 1), 1));
  return d.toISOString().slice(0, 10);
}

const ORDEM_PERIODO: Record<string, number> = { ciclo: 0, mensal: 1, trimestral: 2, anual: 3 };

export default async function RebateClientePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { perfil, empresas, empresaSelecionada, nomeEmpresaSelecionada } = await resolverEmpresaAtual(supabase, params.empresa);

  if (perfil !== "admin" && perfil !== "gestor_frota") {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Acesso restrito</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">O rebate e o Saving na veia ficam visíveis só para o gestor da frota.</p>
      </div>
    );
  }

  const usuarioId = (await obterUsuarioAtual()).data.user?.id ?? "anon";
  const meses = OPCOES_MESES.includes(Number(params.meses)) ? Number(params.meses) : 6;
  const dataBase = params.dataBase === "faturamento" ? "faturamento" : "transacao";
  const hoje = hojeBrasilIso();
  const inicioSaving = inicioMesesAtras(hoje, meses);

  // O seletor "Visão" só aparece quando o grupo tem mais de uma empresa (igual ao Dashboard).
  let qtdEmpresasGrupo = 0;
  if (empresaSelecionada) {
    const grupo = await rpcCacheado(supabase, usuarioId, "kpi_escopo", { p_empresa_id: empresaSelecionada, p_escopo: "grupo" });
    qtdEmpresasGrupo = grupo.data?.length ?? 0;
  }
  const escopo = qtdEmpresasGrupo > 1 ? lerEscopo(params.escopo) : "empresa";

  const [termometroRes, savingRes] = empresaSelecionada
    ? await Promise.all([
        rpcCacheado(supabase, usuarioId, "cliente_rebate_termometro", { p_empresa_id: empresaSelecionada, p_data_ref: hoje, p_escopo: escopo }),
        rpcCacheado(supabase, usuarioId, "cliente_saving_veia", {
          p_empresa_id: empresaSelecionada,
          p_data_inicio: inicioSaving,
          p_data_fim: hoje,
          p_escopo: escopo,
          p_base_data: dataBase,
        }),
      ])
    : [{ data: null, error: null }, { data: null, error: null }];

  const termometro = (termometroRes.data ?? []) as LinhaTermometro[];
  const savingLinhas = (savingRes.data ?? []) as LinhaSavingVeia[];

  // Agrupa o termômetro por contrato, na ordem ciclo > mês > trimestre > ano.
  const porContrato = new Map<string, { nome: string; linhas: LinhaTermometro[] }>();
  for (const t of termometro) {
    const item = porContrato.get(t.contrato_id) ?? { nome: t.contrato_nome, linhas: [] };
    item.linhas.push(t);
    porContrato.set(t.contrato_id, item);
  }
  for (const c of porContrato.values()) c.linhas.sort((a, b) => (ORDEM_PERIODO[a.periodicidade] ?? 9) - (ORDEM_PERIODO[b.periodicidade] ?? 9));

  // Histórico de apurações (RLS: só contratos que o usuário pode ver).
  const idsContratos = Array.from(porContrato.keys());
  const { data: apuracoes } =
    idsContratos.length > 0
      ? await supabase
          .from("rebate_apuracoes")
          .select("id, contrato_id, ciclo_inicio, ciclo_fim, volume, rebate_calculado, rebate_oficial, status")
          .in("contrato_id", idsContratos)
          .order("ciclo_inicio", { ascending: false })
          .limit(12)
      : { data: [] };

  const [totalSaving] = agruparSaving(savingLinhas, () => "total");
  const savingPorMes = agruparSaving(savingLinhas, (l) => l.mes.slice(0, 7)).sort((a, b) => a.chave.localeCompare(b.chave));
  const savingPorProduto = agruparSaving(savingLinhas, (l) => l.categoria).sort((a, b) => b.saving - a.saving);
  const maiorSavingMes = Math.max(1, ...savingPorMes.map((m) => Math.abs(m.saving)));
  // Cobertura: parte dos litros cujo posto tem preço de bomba na planilha do
  // cliente até a data do abastecimento. Sem preço, o litro fica fora do saving.
  const pctCobertura = totalSaving && totalSaving.litros > 0 ? (totalSaving.litrosComBomba / totalSaving.litros) * 100 : 0;

  // Quando falta preço para uma parte relevante dos litros, busca QUAIS postos
  // ficaram de fora, para o aviso ser acionável (e não um "atualize a planilha" genérico).
  const postosSemPreco =
    empresaSelecionada && totalSaving && pctCobertura < 90
      ? ((
          await rpcCacheado(supabase, usuarioId, "cliente_saving_postos_sem_preco", {
            p_empresa_id: empresaSelecionada,
            p_data_inicio: inicioSaving,
            p_data_fim: hoje,
            p_escopo: escopo,
            p_base_data: dataBase,
            p_limite: 5,
          })
        ).data ?? [])
      : [];

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Rebate e Saving na veia"
        descricao="Quanto falta para bater as metas do contrato e quanto você economiza em relação ao preço de bomba."
      />

      <form className="card flex flex-wrap items-end gap-3 p-4">
        {empresas.length > 1 && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Cliente</label>
            <select name="empresa" defaultValue={empresaSelecionada ?? ""} className="input text-sm">
              <option value="">Selecione um cliente...</option>
              {empresas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </select>
          </div>
        )}
        {qtdEmpresasGrupo > 1 && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Visão</label>
            <select name="escopo" defaultValue={escopo} className="input text-sm">
              <option value="empresa">Só esta empresa</option>
              <option value="grupo">Grupo consolidado ({qtdEmpresasGrupo} empresas)</option>
            </select>
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Saving: período</label>
          <select name="meses" defaultValue={String(meses)} className="input text-sm">
            {OPCOES_MESES.map((m) => (
              <option key={m} value={m}>
                Últimos {m} meses
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Saving: data base</label>
          <select name="dataBase" defaultValue={dataBase} className="input text-sm">
            <option value="transacao">Data do abastecimento</option>
            <option value="faturamento">Data de faturamento</option>
          </select>
        </div>
        <button type="submit" className="btn-secondary text-sm">
          Aplicar
        </button>
      </form>

      {!empresaSelecionada && <div className="card p-6 text-sm text-slate-500">Selecione um cliente para ver o rebate e o saving.</div>}

      {empresaSelecionada && (
        <>
          {/* ---------- Termômetro ---------- */}
          <section className="card p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Termômetro do rebate</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Posição em {formatarDataBr(hoje)}
              {escopo === "grupo" ? ` · grupo de ${nomeEmpresaSelecionada ?? "a empresa selecionada"}` : ""}. O rebate estimado é calculado pela regra do
              contrato; o valor oficial aparece no histórico quando a FNI fecha o ciclo.
            </p>

            {termometroRes.error && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Não foi possível carregar o termômetro agora. Tente de novo em instantes.</p>
            )}
            {!termometroRes.error && porContrato.size === 0 && (
              <p className="mt-4 text-sm text-slate-500">Nenhum contrato de rebate ativo para este cliente. Fale com o time FNI para cadastrar.</p>
            )}

            <div className="mt-4 space-y-6">
              {Array.from(porContrato.entries()).map(([id, c]) => (
                <div key={id}>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">{c.nome}</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {c.linhas.map((t) => (
                      <CartaoTermometro key={`${id}-${t.periodicidade}`} t={t} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ---------- Histórico ---------- */}
          {(apuracoes ?? []).length > 0 && (
            <section className="card overflow-x-auto p-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Histórico de apurações</h2>
              <table className="mt-4 w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Contrato</th>
                    <th className="px-3 py-2">Ciclo</th>
                    <th className="px-3 py-2">Volume</th>
                    <th className="px-3 py-2">Estimado</th>
                    <th className="px-3 py-2">Oficial</th>
                    <th className="px-3 py-2">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {(apuracoes ?? []).map((a) => (
                    <tr key={a.id}>
                      <td className="px-3 py-2">{porContrato.get(a.contrato_id)?.nome ?? "—"}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatarDataBr(a.ciclo_inicio)} a {formatarDataBr(a.ciclo_fim)}
                      </td>
                      <td className="px-3 py-2">{formatarLitros(a.volume)}</td>
                      <td className="px-3 py-2">{formatarReais(a.rebate_calculado)}</td>
                      <td className="px-3 py-2 font-medium">{formatarReais(a.rebate_oficial)}</td>
                      <td className="px-3 py-2 text-slate-500">{ROTULO_STATUS_APURACAO[a.status as keyof typeof ROTULO_STATUS_APURACAO] ?? a.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* ---------- Saving na veia ---------- */}
          <section className="card p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Saving na veia</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Diferença entre o preço de bomba do posto (da sua planilha de preços, válido no dia de cada abastecimento) e o preço negociado que você
              pagou, de {formatarDataBr(inicioSaving)} a {formatarDataBr(hoje)}, pela {dataBase === "faturamento" ? "data de faturamento" : "data do abastecimento"}.
            </p>

            {savingRes.error && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Não foi possível carregar o saving agora. Tente de novo em instantes.</p>
            )}

            {!savingRes.error && !totalSaving && <p className="mt-4 text-sm text-slate-500">Nenhum abastecimento no período.</p>}

            {totalSaving && (
              <>
                <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/40">
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">Saving no período</p>
                    <p className={`mt-1 text-2xl font-bold ${totalSaving.saving >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-600"}`}>
                      {formatarReais(totalSaving.saving)}
                    </p>
                    <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                      {totalSaving.pctSaving !== null ? `${totalSaving.pctSaving.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% abaixo da bomba` : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
                    <p className="text-xs text-slate-500">Economia por litro</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {totalSaving.savingPorLitro !== null ? formatarReais(totalSaving.savingPorLitro) : "—"}
                    </p>
                    <p className="text-xs text-slate-500">nos litros com preço de bomba</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
                    <p className="text-xs text-slate-500">Litros no período</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{formatarLitros(totalSaving.litros)}</p>
                    <p className="text-xs text-slate-500">{totalSaving.qtdAbastecimentos.toLocaleString("pt-BR")} abastecimentos</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
                    <p className="text-xs text-slate-500">Litros com preço de bomba</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{pctCobertura.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%</p>
                    <p className="text-xs text-slate-500">postos com preço na sua planilha de preços</p>
                  </div>
                </div>

                {pctCobertura < 90 && postosSemPreco.length > 0 && (
                  <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <p>
                      {(100 - pctCobertura).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% dos litros não entram no saving porque estes postos não têm
                      preço de bomba na sua planilha de preços:
                    </p>
                    <ul className="mt-1 list-disc pl-5">
                      {postosSemPreco.map((p) => (
                        <li key={p.posto_cnpj || p.posto_nome}>
                          <span className="font-medium">{p.posto_nome || "Posto sem nome"}</span>
                          {p.posto_cnpj ? ` (CNPJ ${p.posto_cnpj})` : " (sem CNPJ no abastecimento)"} — {formatarLitros(p.litros)}
                          {p.tem_preco_em_outra_data ? " · a planilha só tem preço deste posto em datas posteriores" : ""}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1">
                      Para incluí-los, adicione o preço de bomba desses postos na planilha em{" "}
                      <Link href="/postos/importar-precos" className="font-medium underline">
                        Postos › Importar preços
                      </Link>
                      . O histórico que você já carregou continua valendo para os demais postos, inclusive em meses anteriores.
                    </p>
                  </div>
                )}

                <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Por mês</h3>
                    <ul className="space-y-2">
                      {savingPorMes.map((m) => (
                        <li key={m.chave} className="grid grid-cols-[56px_1fr_110px] items-center gap-2 text-sm">
                          <span className="text-slate-500">{rotuloMes(`${m.chave}-01`)}</span>
                          <span className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <span
                              className={`block h-full rounded-full ${m.saving >= 0 ? "bg-emerald-500" : "bg-red-500"}`}
                              style={{ width: `${(Math.abs(m.saving) / maiorSavingMes) * 100}%` }}
                            />
                          </span>
                          <span className={`text-right font-medium ${m.saving >= 0 ? "text-slate-900 dark:text-slate-100" : "text-red-600"}`}>{formatarReais(m.saving)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="overflow-x-auto">
                    <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Por produto</h3>
                    <table className="w-full text-left text-sm">
                      <thead className="text-xs uppercase text-slate-500">
                        <tr>
                          <th className="py-1 pr-2">Produto</th>
                          <th className="py-1 pr-2 text-right">Litros</th>
                          <th className="py-1 pr-2 text-right">R$/L</th>
                          <th className="py-1 text-right">Saving</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                        {savingPorProduto.map((p) => (
                          <tr key={p.chave}>
                            <td className="py-1.5 pr-2">{p.chave}</td>
                            <td className="py-1.5 pr-2 text-right">{formatarLitros(p.litros)}</td>
                            <td className="py-1.5 pr-2 text-right">{p.savingPorLitro !== null ? formatarReais(p.savingPorLitro) : "—"}</td>
                            <td className={`py-1.5 text-right font-medium ${p.saving >= 0 ? "" : "text-red-600"}`}>{formatarReais(p.saving)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {dataBase === "faturamento" && (
                  <p className="mt-4 text-xs text-slate-500">
                    Na visão por faturamento, cada abastecimento entra no mês do vencimento: o da fatura real, quando existe, ou o estimado pelo ciclo de
                    faturamento e prazo de vencimento do cliente.
                  </p>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
