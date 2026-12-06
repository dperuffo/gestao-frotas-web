import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { obterUsuarioAtual } from "@/lib/supabase/usuarioAtual";
import { resolverEmpresaAtual } from "@/lib/empresaAtual";
import { rpcCacheado } from "@/lib/rpcCacheado";
import { lerEscopo } from "@/lib/kpis";
import { hojeBrasilIso, formatarDataBr, formatarDataHoraBr } from "@/lib/utils";
import {
  EXPLICACAO_CLASSIFICACAO,
  ORDEM_CLASSIFICACAO,
  ROTULO_CLASSIFICACAO,
  ROTULO_REVISAO,
  ROTULO_SINAL_KM,
  ehClassificacao,
  formatarKm,
  ordenarParaRevisao,
  precisaRevisao,
  resumirAuditoria,
  sinalKm,
  type LinhaAuditoriaHodometro,
} from "@/lib/auditoriaHodometro";
import { RevisaoHodometro } from "./_components/RevisaoHodometro";

// Etapa 3 (06/12/2026) — auditoria de hodômetro por foto.
// No abastecimento PDV, o app do motorista fotografa o painel e o OCR sugere
// o valor; o motorista confirma ou corrige. Esta tela compara o valor
// digitado com a leitura da foto, mostra a foto e deixa o gestor marcar
// "valor correto" ou "suspeito". A classificação vem do banco
// (cliente_auditoria_hodometro); a revisão, de revisar_auditoria_hodometro.
// Abastecimentos de outros canais (Pró-Frotas, importação) não têm foto e
// não aparecem aqui.

type SearchParams = { empresa?: string; escopo?: string; dias?: string; filtro?: string };

const OPCOES_DIAS = [30, 90, 180];
const LIMITE_LINHAS = 200;

const COR_CLASSIFICACAO: Record<string, string> = {
  divergente: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  sem_foto: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  ilegivel: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  confere: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
};

function diasAtras(hojeIso: string, dias: number) {
  const d = new Date(`${hojeIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (dias - 1));
  return d.toISOString().slice(0, 10);
}

function pct(v: number | null) {
  return v === null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`;
}

export default async function AuditoriaHodometroPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { perfil, empresas, empresaSelecionada } = await resolverEmpresaAtual(supabase, params.empresa);
  const usuarioId = (await obterUsuarioAtual()).data.user?.id ?? "anon";
  const podeRevisar = perfil === "admin" || perfil === "gestor_frota";

  const dias = OPCOES_DIAS.includes(Number(params.dias)) ? Number(params.dias) : 30;
  const filtro = params.filtro === "todos" || ehClassificacao(params.filtro) ? params.filtro : "pendentes";
  const hoje = hojeBrasilIso();
  const inicio = diasAtras(hoje, dias);

  let qtdEmpresasGrupo = 0;
  if (empresaSelecionada) {
    const grupo = await rpcCacheado(supabase, usuarioId, "kpi_escopo", { p_empresa_id: empresaSelecionada, p_escopo: "grupo" });
    qtdEmpresasGrupo = grupo.data?.length ?? 0;
  }
  const escopo = qtdEmpresasGrupo > 1 ? lerEscopo(params.escopo) : "empresa";

  // Sem cache: depois de uma revisão a linha tem que mudar na hora.
  const { data, error } = empresaSelecionada
    ? await supabase.rpc("cliente_auditoria_hodometro", {
        p_empresa_id: empresaSelecionada,
        p_data_inicio: inicio,
        p_data_fim: hoje,
        p_escopo: escopo,
      })
    : { data: null, error: null };

  const linhas = (data ?? []) as LinhaAuditoriaHodometro[];
  const resumo = resumirAuditoria(linhas);
  const tolerancia = linhas[0]?.tolerancia_km ?? 5;

  const filtradas = ordenarParaRevisao(
    linhas.filter((l) => (filtro === "todos" ? true : filtro === "pendentes" ? precisaRevisao(l) : l.classificacao === filtro))
  );
  const visiveis = filtradas.slice(0, LIMITE_LINHAS);

  // Links temporários (1 hora) das fotos; o bucket é privado e a política de
  // leitura só libera fotos de motoristas das empresas do usuário.
  const caminhos = visiveis.map((l) => l.foto_path).filter((c): c is string => !!c);
  const urls = new Map<string, string>();
  if (caminhos.length > 0) {
    const { data: assinadas } = await supabase.storage.from("abastecimentos-evidencias").createSignedUrls(caminhos, 3600);
    for (const a of assinadas ?? []) if (a.path && a.signedUrl) urls.set(a.path, a.signedUrl);
  }

  const cartoes: { chave: string; titulo: string; valor: string; detalhe: string }[] = [
    { chave: "total", titulo: "Abastecimentos PDV", valor: resumo.total.toLocaleString("pt-BR"), detalhe: `${formatarDataBr(inicio)} a ${formatarDataBr(hoje)}` },
    { chave: "foto", titulo: "Com foto do painel", valor: pct(resumo.pctComFoto), detalhe: `${resumo.porClassificacao.sem_foto} sem foto` },
    { chave: "confere", titulo: "Foto confere com o digitado", valor: pct(resumo.pctConfere), detalhe: `tolerância de ${tolerancia} km` },
    { chave: "pendentes", titulo: "Para revisar", valor: resumo.pendentesRevisao.toLocaleString("pt-BR"), detalhe: "divergências, fotos ilegíveis e km fora do padrão" },
  ];

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Auditoria de Hodômetro (PDV)"
        descricao="Compara o hodômetro digitado pelo motorista com a foto do painel tirada no app, para achar erros e possíveis fraudes."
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
          <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Período</label>
          <select name="dias" defaultValue={String(dias)} className="input text-sm">
            {OPCOES_DIAS.map((d) => (
              <option key={d} value={d}>
                Últimos {d} dias
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Mostrar</label>
          <select name="filtro" defaultValue={filtro} className="input text-sm">
            <option value="pendentes">Para revisar</option>
            <option value="todos">Todos</option>
            {ORDEM_CLASSIFICACAO.map((c) => (
              <option key={c} value={c}>
                {ROTULO_CLASSIFICACAO[c]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-secondary text-sm">
          Aplicar
        </button>
      </form>

      {!empresaSelecionada && <div className="card p-6 text-sm text-slate-500">Selecione um cliente para ver a auditoria.</div>}

      {empresaSelecionada && error && (
        <div className="card p-6 text-sm text-red-700">Não foi possível carregar a auditoria agora. Tente de novo em instantes.</div>
      )}

      {empresaSelecionada && !error && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cartoes.map((c) => (
              <div key={c.chave} className="card p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">{c.titulo}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{c.valor}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{c.detalhe}</p>
              </div>
            ))}
          </div>

          {resumo.total > 0 && resumo.porClassificacao.sem_foto === resumo.total && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Nenhum abastecimento do período tem foto guardada. A foto passou a ser guardada em dezembro de 2026; abastecimentos anteriores aparecem
              como &quot;Sem foto&quot;, mas os sinais de km (hodômetro que voltou, km/l fora do padrão) continuam valendo.
            </p>
          )}

          <section className="card overflow-x-auto p-0">
            {visiveis.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                {resumo.total === 0 ? "Nenhum abastecimento pelo PDV no período." : "Nada para mostrar com este filtro."}
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Foto</th>
                    <th className="px-3 py-2">Abastecimento</th>
                    <th className="px-3 py-2">Digitado</th>
                    <th className="px-3 py-2">Lido na foto</th>
                    <th className="px-3 py-2">Desde o anterior</th>
                    <th className="px-3 py-2">Situação</th>
                    <th className="px-3 py-2">Revisão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {visiveis.map((l) => {
                    const url = l.foto_path ? urls.get(l.foto_path) : undefined;
                    const sinal = sinalKm(l);
                    const classe = ehClassificacao(l.classificacao) ? l.classificacao : null;
                    return (
                      <tr key={l.id} className="align-top">
                        <td className="px-3 py-2">
                          {url ? (
                            <a href={url} target="_blank" rel="noopener noreferrer" title="Abrir a foto em tamanho real">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={url} alt={`Foto do hodômetro da placa ${l.placa ?? ""}`} className="h-16 w-24 rounded object-cover" />
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">sem foto</span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{l.placa ?? "—"}</p>
                          <p className="text-xs text-slate-500">{formatarDataHoraBr(l.data_abastecimento)}</p>
                          <p className="text-xs text-slate-500">{l.motorista_nome ?? "—"}</p>
                          <p className="text-xs text-slate-500">{l.posto_nome ?? "—"}</p>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap font-medium">{formatarKm(l.hodometro_digitado)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {formatarKm(l.hodometro_ocr)}
                          {l.diferenca_km !== null && l.diferenca_km !== 0 && (
                            <p className="text-xs text-slate-500">
                              diferença de {formatarKm(Math.abs(l.diferenca_km))}
                            </p>
                          )}
                          {l.ocr_confianca !== null && <p className="text-xs text-slate-400">confiança {Math.round(l.ocr_confianca)}%</p>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {formatarKm(l.km_rodados)}
                          {l.km_por_litro !== null && (
                            <p className="text-xs text-slate-500">{l.km_por_litro.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km/l</p>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {classe && (
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${COR_CLASSIFICACAO[classe]}`}
                              title={EXPLICACAO_CLASSIFICACAO[classe]}
                            >
                              {ROTULO_CLASSIFICACAO[classe]}
                            </span>
                          )}
                          {sinal && <p className="mt-1 text-xs text-red-700 dark:text-red-300">{ROTULO_SINAL_KM[sinal]}</p>}
                        </td>
                        <td className="min-w-[12rem] px-3 py-2">
                          {l.revisao ? (
                            <div className="text-xs">
                              <p className={`font-medium ${l.revisao === "suspeito" ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>
                                {ROTULO_REVISAO[l.revisao as keyof typeof ROTULO_REVISAO] ?? l.revisao}
                              </p>
                              {l.revisao_obs && <p className="text-slate-600 dark:text-slate-300">{l.revisao_obs}</p>}
                              <p className="text-slate-400">
                                {l.revisado_por} · {formatarDataHoraBr(l.revisado_em)}
                              </p>
                            </div>
                          ) : podeRevisar ? (
                            <RevisaoHodometro id={l.id} />
                          ) : (
                            <span className="text-xs text-slate-400">aguardando o gestor</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {filtradas.length > LIMITE_LINHAS && (
              <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-700">
                Mostrando {LIMITE_LINHAS} de {filtradas.length}. Reduza o período ou use o filtro para ver o restante.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
