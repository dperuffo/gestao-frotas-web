"use client";

import { BotaoExportarTabela } from "@/components/exportar/BotaoExportarTabela";
import { useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { descompactarHistorico, type HistoricoCompacto } from "@/lib/historicoCompacto";
import { formatarDataBr, formatarDataCurta } from "@/lib/utils";
import { formatarCnpj, postoCombinaBusca } from "@/lib/buscaPosto";
import { BuscaPosto } from "@/components/BuscaPosto";

function formatarMoeda(v: number, casas = 3) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas });
}

// Score simplificado só de preço (sem serviços, ao contrário do score
// composto de Postos Revendedores) — aqui o interesse é ver a EVOLUÇÃO do
// preço ao longo do tempo, não uma foto do momento. score = 75 - desvio da
// média histórica do próprio posto, escalado.
function scorePrecoSimplificado(preco: number, mediaHistoricaPosto: number) {
  if (!mediaHistoricaPosto) return 50;
  const diff = (preco - mediaHistoricaPosto) / mediaHistoricaPosto;
  return Math.max(0, Math.min(100, 75 - diff * 200));
}

// Performance de um posto específico ao longo do tempo: evolução do score
// (aproximado por preço vs média histórica do próprio posto), competitividade
// vs média da rede por combustível e consistência (CV) — complementa o Score
// Operacional de Postos Revendedores, que é uma foto do momento, não um
// histórico.
export function PerformancePorPosto({ historico: historicoCompacto }: { historico: HistoricoCompacto }) {
  const historico = useMemo(() => descompactarHistorico(historicoCompacto), [historicoCompacto]);
  // Fase Dark-Mode — mesmo padrão de GraficoPrevisaoConsumo.tsx.
  const { resolvedTheme } = useTheme();
  const corEixo = resolvedTheme === "dark" ? "#94A3B8" : "#64748B";
  const corGrade = resolvedTheme === "dark" ? "#334155" : "#e2e8f0";
  const tooltipStyle =
    resolvedTheme === "dark" ? { backgroundColor: "#1e293b", borderColor: "#334155", color: "#f1f5f9" } : undefined;

  const postos = useMemo(() => {
    const porCnpj = new Map<string, { cnpj: string; razaoSocial: string | null; uf: string | null }>();
    for (const r of historico) {
      if (!porCnpj.has(r.cnpj)) porCnpj.set(r.cnpj, { cnpj: r.cnpj, razaoSocial: r.razaoSocial, uf: r.uf });
    }
    return Array.from(porCnpj.values()).sort((a, b) => (a.razaoSocial ?? a.cnpj).localeCompare(b.razaoSocial ?? b.cnpj));
  }, [historico]);

  const [busca, setBusca] = useState("");
  const postosFiltrados = useMemo(() => postos.filter((p) => postoCombinaBusca(busca, p.razaoSocial, p.cnpj)), [postos, busca]);
  const [cnpjSelecionado, setCnpjSelecionado] = useState(postos[0]?.cnpj ?? "");
  // Enquanto o usuário digita, o posto exibido acompanha o primeiro resultado do filtro
  // (se o selecionado sair da lista filtrada).
  const cnpjAtual = postosFiltrados.some((p) => p.cnpj === cnpjSelecionado)
    ? cnpjSelecionado
    : (postosFiltrados[0]?.cnpj ?? (postos.some((p) => p.cnpj === cnpjSelecionado) ? cnpjSelecionado : (postos[0]?.cnpj ?? "")));
  const postoAtual = postos.find((p) => p.cnpj === cnpjAtual);

  const historicoPosto = useMemo(
    () => historico.filter((r) => r.cnpj === cnpjAtual).sort((a, b) => a.dataRef.localeCompare(b.dataRef)),
    [historico, cnpjAtual]
  );

  const combustiveisPosto = useMemo(() => Array.from(new Set(historicoPosto.map((r) => r.combustivel))).sort(), [historicoPosto]);
  const [combustivelSelecionado, setCombustivelSelecionado] = useState("");
  const combustivelAtual = combustiveisPosto.includes(combustivelSelecionado) ? combustivelSelecionado : (combustiveisPosto[0] ?? "");

  const serieScore = useMemo(() => {
    if (historicoPosto.length === 0) return [];
    const mediaGeral = historicoPosto.reduce((s, r) => s + r.preco, 0) / historicoPosto.length;
    return historicoPosto.map((r) => ({
      data: r.dataRef,
      score: Math.round(scorePrecoSimplificado(r.preco, mediaGeral) * 10) / 10,
    }));
  }, [historicoPosto]);

  const comparativoCombustivel = useMemo(() => {
    if (!combustivelAtual) return null;
    const doPosto = historicoPosto.filter((r) => r.combustivel === combustivelAtual);
    const daRede = historico.filter((r) => r.combustivel === combustivelAtual);
    if (doPosto.length === 0 || daRede.length === 0) return null;
    const mediaPosto = doPosto.reduce((s, r) => s + r.preco, 0) / doPosto.length;
    const mediaRede = daRede.reduce((s, r) => s + r.preco, 0) / daRede.length;
    const deltaPct = mediaRede ? ((mediaPosto - mediaRede) / mediaRede) * 100 : 0;
    const serie = doPosto.map((r) => ({ data: r.dataRef, preco: r.preco }));
    return { mediaPosto, mediaRede, deltaPct, serie };
  }, [historico, historicoPosto, combustivelAtual]);

  const consistencia = useMemo(() => {
    return combustiveisPosto
      .map((c) => {
        const precos = historicoPosto.filter((r) => r.combustivel === c).map((r) => r.preco);
        if (precos.length < 2) return null;
        const media = precos.reduce((a, b) => a + b, 0) / precos.length;
        const variancia = precos.reduce((s, p) => s + (p - media) ** 2, 0) / precos.length;
        const desvio = Math.sqrt(variancia);
        const cv = media ? (desvio / media) * 100 : 0;
        return {
          combustivel: c,
          registros: precos.length,
          min: Math.min(...precos),
          media,
          max: Math.max(...precos),
          desvio,
          cv,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [combustiveisPosto, historicoPosto]);

  if (postos.length === 0) {
    return <p className="p-4 text-sm text-slate-400">Ainda não há histórico de preços por posto.</p>;
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <BuscaPosto valor={busca} onChange={setBusca} total={postos.length} encontrados={postosFiltrados.length} />
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Posto</label>
          <select
            value={cnpjAtual}
            onChange={(e) => setCnpjSelecionado(e.target.value)}
            className="input w-96 max-w-full text-sm"
            size={busca && postosFiltrados.length > 1 ? Math.min(postosFiltrados.length, 8) : undefined}
          >
            {(postosFiltrados.length > 0 ? postosFiltrados : postos).map((p) => (
              <option key={p.cnpj} value={p.cnpj}>
                {(p.razaoSocial ?? p.cnpj)} — {formatarCnpj(p.cnpj)} ({p.uf})
              </option>
            ))}
          </select>
          {busca && postosFiltrados.length === 0 && <p className="mt-1 text-xs text-amber-600">Nenhum posto encontrado para essa busca.</p>}
        </div>
      </div>
      {postoAtual && (
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
          <strong>{postoAtual.razaoSocial ?? postoAtual.cnpj}</strong> · CNPJ <span className="tabular-nums">{formatarCnpj(postoAtual.cnpj)}</span>
          {postoAtual.uf ? ` · ${postoAtual.uf}` : ""}
        </p>
      )}

      <div className="mb-6">
        <h3 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">📈 Evolução do score (aproximado por preço vs média histórica do posto)</h3>
        {serieScore.length < 2 ? (
          <p className="text-sm text-slate-400">Histórico insuficiente pra traçar evolução (mínimo 2 registros).</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={serieScore} margin={{ top: 20, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={corGrade} />
              <XAxis dataKey="data" tick={{ fontSize: 11, fill: corEixo }} tickFormatter={(v: string) => formatarDataCurta(v)} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: corEixo }} />
              <Tooltip labelFormatter={(v: string) => formatarDataBr(v)} contentStyle={tooltipStyle} />
              <ReferenceLine y={75} stroke="#27AE60" strokeDasharray="4 4" label={{ value: "Grau A", fontSize: 10, fill: "#27AE60" }} />
              <ReferenceLine y={55} stroke="#3498DB" strokeDasharray="4 4" label={{ value: "Grau B", fontSize: 10, fill: "#3498DB" }} />
              <ReferenceLine y={35} stroke="#F39C12" strokeDasharray="4 4" label={{ value: "Grau C", fontSize: 10, fill: "#F39C12" }} />
              <Line type="monotone" dataKey="score" stroke="#1565C0" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">⚡ Competitividade vs média da rede</h3>
          {combustiveisPosto.length > 1 && (
            <select value={combustivelAtual} onChange={(e) => setCombustivelSelecionado(e.target.value)} className="input w-auto text-sm">
              {combustiveisPosto.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>
        {!comparativoCombustivel ? (
          <p className="text-sm text-slate-400">Sem dados suficientes pra comparar com a média da rede.</p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={comparativoCombustivel.serie} margin={{ top: 20, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={corGrade} />
                <XAxis dataKey="data" tick={{ fontSize: 11, fill: corEixo }} tickFormatter={(v: string) => formatarDataCurta(v)} />
                <YAxis tick={{ fontSize: 12, fill: corEixo }} tickFormatter={(v: number) => `R$ ${v.toFixed(2)}`} />
                <Tooltip formatter={(v: number) => formatarMoeda(v)} labelFormatter={(v: string) => formatarDataBr(v)} contentStyle={tooltipStyle} />
                <ReferenceLine
                  y={comparativoCombustivel.mediaRede}
                  stroke="#E65100"
                  strokeDasharray="4 4"
                  label={{ value: `Média rede ${formatarMoeda(comparativoCombustivel.mediaRede)}`, fontSize: 10, fill: "#E65100" }}
                />
                <Line type="monotone" dataKey="preco" name="Preço do posto" stroke="#1565C0" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Preço médio do posto: <strong>{formatarMoeda(comparativoCombustivel.mediaPosto)}</strong> · Média da rede:{" "}
              <strong>{formatarMoeda(comparativoCombustivel.mediaRede)}</strong> · Posição:{" "}
              <span className={comparativoCombustivel.deltaPct < 0 ? "font-medium text-emerald-600" : "font-medium text-red-600"}>
                {comparativoCombustivel.deltaPct < 0 ? "🟢 Abaixo" : "🔴 Acima"} da média em {Math.abs(comparativoCombustivel.deltaPct).toFixed(1)}%
              </span>
            </p>
          </>
        )}
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">🎯 Consistência de preço por combustível</h3>
        <BotaoExportarTabela
          nomeArquivo={`performance_posto_${cnpjAtual}`}
          titulo={`Performance do posto — ${postoAtual?.razaoSocial ?? cnpjAtual} (${formatarCnpj(cnpjAtual)})`}
          colunas={[
            { header: "Combustível", chave: "combustivel" },
            { header: "Registros", chave: "registros" },
            { header: "Mínimo", chave: "min" },
            { header: "Médio", chave: "media" },
            { header: "Máximo", chave: "max" },
            { header: "CV", chave: "cv" },
            { header: "Consistência", chave: "consistencia" },
          ]}
          linhas={consistencia.map((c) => ({
            combustivel: c.combustivel,
            registros: c.registros,
            min: formatarMoeda(c.min),
            media: formatarMoeda(c.media),
            max: formatarMoeda(c.max),
            cv: `${c.cv.toFixed(2)}%`,
            consistencia: c.cv < 2 ? "Alta" : c.cv < 5 ? "Média" : "Baixa",
          }))}
        />
        </div>
        <p className="mb-3 text-xs text-slate-400">
          Postos com CV baixo são mais previsíveis pra planejamento de custo. 🟢 CV &lt; 2% · 🟡 CV 2-5% · 🔴 CV &gt; 5%.
        </p>
        {consistencia.length === 0 ? (
          <p className="text-sm text-slate-400">Histórico insuficiente (mínimo 2 registros por combustível).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Combustível</th>
                  <th className="py-2 pr-3">Registros</th>
                  <th className="py-2 pr-3">Mínimo</th>
                  <th className="py-2 pr-3">Médio</th>
                  <th className="py-2 pr-3">Máximo</th>
                  <th className="py-2 pr-3">CV</th>
                  <th className="py-2">Consistência</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {consistencia.map((c) => (
                  <tr key={c.combustivel} className="transition-colors hover:bg-frota-50/60">
                    <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{c.combustivel}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{c.registros}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarMoeda(c.min)}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-700 dark:text-slate-300">{formatarMoeda(c.media)}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarMoeda(c.max)}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{c.cv.toFixed(2)}%</td>
                    <td className="py-2">{c.cv < 2 ? "🟢 Alta" : c.cv < 5 ? "🟡 Média" : "🔴 Baixa"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
