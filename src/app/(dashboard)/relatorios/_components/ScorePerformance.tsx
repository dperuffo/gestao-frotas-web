"use client";

import { BotaoExportarTabela } from "@/components/exportar/BotaoExportarTabela";
import { useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { calcularScorePosto, CORES_GRADE } from "@/lib/scorePosto";
// Fase Redesign-Telas-Densas (12/08/2026) — mesmo toque visual já aplicado
// nas demais telas densas do app.
import { IndicadorColorido } from "@/components/IndicadorColorido";
import { TrendingUp, CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";
import { formatarCnpj, postoCombinaBusca } from "@/lib/buscaPosto";
import { BuscaPosto } from "@/components/BuscaPosto";
import { descompactarHistorico, type HistoricoCompacto } from "@/lib/historicoCompacto";
import type { DesvioAnpFrota, ServicoPostoFrota } from "../../postos/_components/ScoreFrota";

const PRIORIDADE_COMBUSTIVEL = ["Diesel S-10 Comum", "Diesel S-10 Aditivado", "Diesel S-500 Comum", "Diesel S-500 Aditivado", "Gasolina Comum"];

// Matriz quadrante: cruza o score de qualidade do posto (preço vs ANP +
// serviços) com o quanto ele é utilizado (nº de registros de preço no
// histórico, como proxy de movimentação/relevância). Ajuda a identificar
// onde investir (score alto + baixa utilização = oportunidade de crescer
// volume) e onde tem risco (score baixo + alta utilização = muito usado
// mas caro/mal avaliado).
export function ScorePerformance({
  historico: historicoCompacto,
  desvios,
  servicos,
}: {
  historico: HistoricoCompacto;
  desvios: DesvioAnpFrota[];
  servicos: ServicoPostoFrota[];
}) {
  const historico = useMemo(() => descompactarHistorico(historicoCompacto), [historicoCompacto]);
  // Fase Dark-Mode — mesmo padrão de GraficoPrevisaoConsumo.tsx.
  const { resolvedTheme } = useTheme();
  const corEixo = resolvedTheme === "dark" ? "#94A3B8" : "#64748B";
  const corGrade = resolvedTheme === "dark" ? "#334155" : "#e2e8f0";

  const pontos = useMemo(() => {
    const desviosPorCnpj = new Map<string, DesvioAnpFrota[]>();
    for (const d of desvios) {
      if (!d.uf) continue;
      if (!desviosPorCnpj.has(d.cnpj)) desviosPorCnpj.set(d.cnpj, []);
      desviosPorCnpj.get(d.cnpj)!.push(d);
    }
    const servicosPorCnpj = new Map(servicos.map((s) => [s.cnpj, s]));
    const utilizacaoPorCnpj = new Map<string, number>();
    for (const r of historico) {
      utilizacaoPorCnpj.set(r.cnpj, (utilizacaoPorCnpj.get(r.cnpj) ?? 0) + 1);
    }

    const resultado: { cnpj: string; razaoSocial: string | null; uf: string; score: number; grade: "A" | "B" | "C" | "D"; utilizacao: number }[] = [];
    for (const [cnpj, linhas] of desviosPorCnpj.entries()) {
      let preferida = linhas[0];
      for (const pref of PRIORIDADE_COMBUSTIVEL) {
        const achada = linhas.find((l) => l.combustivel === pref);
        if (achada) {
          preferida = achada;
          break;
        }
      }
      const s = servicosPorCnpj.get(cnpj);
      const nServicos = s
        ? [s.arla, s.funciona24h, s.possuiBanheiro, s.possuiEstacionamento, s.possuiInternet, s.possuiOleoGranel, s.possuiRestaurante, s.possuiTrocaOleo, s.pistaCaminhao, s.conveniencia, s.convenienciaAmPm].filter(Boolean).length
        : 0;
      const { score, grade } = calcularScorePosto(preferida.diffPct, nServicos);
      resultado.push({
        cnpj,
        razaoSocial: preferida.razaoSocial,
        uf: preferida.uf!,
        score,
        grade,
        utilizacao: utilizacaoPorCnpj.get(cnpj) ?? 0,
      });
    }
    return resultado;
  }, [historico, desvios, servicos]);

  const scoreMedio = pontos.length ? pontos.reduce((s, p) => s + p.score, 0) / pontos.length : 50;
  const utilizacaoMedia = pontos.length ? pontos.reduce((s, p) => s + p.utilizacao, 0) / pontos.length : 0;

  const quadrantes = useMemo(() => {
    const q: Record<"investir" | "manter" | "risco" | "revisar", typeof pontos> = { investir: [], manter: [], risco: [], revisar: [] };
    for (const p of pontos) {
      const scoreAlto = p.score >= scoreMedio;
      const usoAlto = p.utilizacao >= utilizacaoMedia;
      if (scoreAlto && usoAlto) q.manter.push(p);
      else if (scoreAlto && !usoAlto) q.investir.push(p);
      else if (!scoreAlto && usoAlto) q.risco.push(p);
      else q.revisar.push(p);
    }
    return q;
  }, [pontos, scoreMedio, utilizacaoMedia]);

  const [busca, setBusca] = useState("");
  const pontosFiltrados = useMemo(() => pontos.filter((p) => postoCombinaBusca(busca, p.razaoSocial, p.cnpj)), [pontos, busca]);
  const riscoFiltrado = useMemo(
    () => quadrantes.risco.filter((p) => postoCombinaBusca(busca, p.razaoSocial, p.cnpj)).sort((a, b) => b.utilizacao - a.utilizacao),
    [quadrantes.risco, busca]
  );

  if (pontos.length === 0) {
    return <p className="p-4 text-sm text-slate-400">Ainda não há score e utilização suficientes pra montar a matriz.</p>;
  }

  return (
    <div>
      <div className="mb-4 rounded-lg border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        Cada ponto é um posto: eixo X = utilização (registros de preço no histórico), eixo Y = score de
        qualidade. Linhas tracejadas marcam a média de cada eixo, dividindo em 4 quadrantes.
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <IndicadorColorido
          cor="green"
          icon={TrendingUp}
          label="Oportunidade de crescer"
          valor={String(quadrantes.investir.length)}
          sub="Score alto, uso baixo"
        />
        <IndicadorColorido cor="sky" icon={CheckCircle2} label="Manter" valor={String(quadrantes.manter.length)} sub="Score alto, uso alto" />
        <IndicadorColorido cor="red" icon={AlertTriangle} label="Risco" valor={String(quadrantes.risco.length)} sub="Score baixo, uso alto" />
        <IndicadorColorido cor="amber" icon={HelpCircle} label="Revisar" valor={String(quadrantes.revisar.length)} sub="Score baixo, uso baixo" />
      </div>

      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <BuscaPosto valor={busca} onChange={setBusca} total={pontos.length} encontrados={pontosFiltrados.length} />
        <BotaoExportarTabela
          nomeArquivo="score_x_performance"
          titulo="Score x Performance dos postos"
          colunas={[
            { header: "Posto", chave: "posto" },
            { header: "CNPJ", chave: "cnpj" },
            { header: "UF", chave: "uf" },
            { header: "Score", chave: "score" },
            { header: "Grau", chave: "grau" },
            { header: "Utilização", chave: "utilizacao" },
            { header: "Quadrante", chave: "quadrante" },
          ]}
          linhas={pontosFiltrados.map((p) => {
            const scoreAlto = p.score >= scoreMedio;
            const usoAlto = p.utilizacao >= utilizacaoMedia;
            return {
              posto: p.razaoSocial ?? p.cnpj,
              cnpj: formatarCnpj(p.cnpj),
              uf: p.uf,
              score: p.score.toFixed(1),
              grau: p.grade,
              utilizacao: p.utilizacao,
              quadrante: scoreAlto ? (usoAlto ? "Manter" : "Oportunidade de crescer") : usoAlto ? "Risco" : "Revisar",
            };
          })}
        />
      </div>

      <ResponsiveContainer width="100%" height={420}>
        <ScatterChart margin={{ top: 20, right: 24, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={corGrade} />
          <XAxis type="number" dataKey="utilizacao" name="Utilização" tick={{ fontSize: 12, fill: corEixo }} label={{ value: "Utilização (registros)", position: "insideBottom", offset: -4, fontSize: 11, fill: corEixo }} />
          <YAxis type="number" dataKey="score" name="Score" domain={[0, 100]} tick={{ fontSize: 12, fill: corEixo }} label={{ value: "Score", angle: -90, position: "insideLeft", fontSize: 11, fill: corEixo }} />
          <ZAxis range={[60, 60]} />
          <ReferenceLine x={utilizacaoMedia} stroke={corEixo} strokeDasharray="4 4" />
          <ReferenceLine y={scoreMedio} stroke={corEixo} strokeDasharray="4 4" />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const p = payload[0].payload as (typeof pontos)[number];
              return (
                <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs shadow-sm">
                  <p className="font-medium text-slate-800 dark:text-slate-100">{p.razaoSocial ?? p.cnpj}</p>
                  <p className="text-slate-500 dark:text-slate-400">CNPJ {formatarCnpj(p.cnpj)} · {p.uf}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Score: <strong>{p.score.toFixed(1)}</strong> (Grau {p.grade}) · Utilização: <strong>{p.utilizacao}</strong>
                  </p>
                </div>
              );
            }}
          />
          {(["A", "B", "C", "D"] as const).map((g) => (
            <Scatter key={g} name={`Grau ${g}`} data={pontosFiltrados.filter((p) => p.grade === g)} fill={CORES_GRADE[g]} />
          ))}
        </ScatterChart>
      </ResponsiveContainer>

      <p className="mb-2 mt-4 text-xs font-medium text-slate-600 dark:text-slate-300">🔴 Postos em risco (score baixo, uso alto) — atenção prioritária</p>
      {riscoFiltrado.length === 0 ? (
        <p className="text-sm text-slate-400">{busca ? "Nenhum posto em risco corresponde à busca." : "Nenhum posto nesse quadrante."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 pr-3">Posto</th>
                <th className="py-2 pr-3">CNPJ</th>
                <th className="py-2 pr-3">UF</th>
                <th className="py-2 pr-3">Score</th>
                <th className="py-2">Utilização</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {riscoFiltrado.map((p) => (
                  <tr key={p.cnpj} className="transition-colors hover:bg-frota-50/60">
                    <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{p.razaoSocial ?? p.cnpj}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarCnpj(p.cnpj)}</td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{p.uf}</td>
                    <td className="py-2 pr-3 tabular-nums font-medium" style={{ color: CORES_GRADE[p.grade] }}>
                      {p.score.toFixed(1)}
                    </td>
                    <td className="py-2 tabular-nums text-slate-600 dark:text-slate-300">{p.utilizacao}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// QuadranteKpi() local removido — troca pelo IndicadorColorido
// compartilhado (ver Fase Redesign-Telas-Densas).
