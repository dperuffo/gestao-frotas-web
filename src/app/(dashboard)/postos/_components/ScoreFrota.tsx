"use client";

import { BotaoExportarTabela } from "@/components/exportar/BotaoExportarTabela";
import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatarCnpj, postoCombinaBusca } from "@/lib/buscaPosto";
import { BuscaPosto } from "@/components/BuscaPosto";

export type DesvioAnpFrota = {
  cnpj: string;
  razaoSocial: string | null;
  municipio: string | null;
  uf: string | null;
  combustivel: string;
  diffPct: number;
};

export type ServicoPostoFrota = {
  cnpj: string;
  arla: boolean | null;
  funciona24h: boolean | null;
  possuiBanheiro: boolean | null;
  possuiEstacionamento: boolean | null;
  possuiInternet: boolean | null;
  possuiOleoGranel: boolean | null;
  possuiRestaurante: boolean | null;
  possuiTrocaOleo: boolean | null;
  pistaCaminhao: boolean | null;
  conveniencia: boolean | null;
  convenienciaAmPm: boolean | null;
};

const PRIORIDADE_COMBUSTIVEL = ["Diesel S-10 Comum", "Diesel S-10 Aditivado", "Diesel S-500 Comum", "Diesel S-500 Aditivado", "Gasolina Comum"];
const CORES_GRADE: Record<string, string> = { A: "#27AE60", B: "#3498DB", C: "#F39C12", D: "#E74C3C" };

function calcularScore(diffPctSigned: number, nServicos: number): { score: number; grade: "A" | "B" | "C" | "D" } {
  const diff = diffPctSigned / 100;
  const sPreco = Math.max(0, Math.min(100, 50 - diff * 500));
  const sServ = Math.max(0, Math.min(100, (nServicos / 11) * 100));
  const sDist = 50;
  const score = Math.round((0.5 * sPreco + 0.3 * sServ + 0.2 * sDist) * 10) / 10;
  const grade: "A" | "B" | "C" | "D" = score >= 75 ? "A" : score >= 55 ? "B" : score >= 35 ? "C" : "D";
  return { score, grade };
}

// Score composto (mesma fórmula usada na Inteligência de Rede): preço vs
// ANP 50% + cobertura de serviços/infraestrutura 30% + distância neutra
// (20%, sem ponto de referência de rota nesta tela). Graus: A≥75, B≥55,
// C≥35, D<35.
export function ScoreFrota({ desvios, servicos }: { desvios: DesvioAnpFrota[]; servicos: ServicoPostoFrota[] }) {
  const todosScores = useMemo(() => {
    const porCnpj = new Map<string, DesvioAnpFrota[]>();
    for (const d of desvios) {
      if (!d.uf) continue;
      if (!porCnpj.has(d.cnpj)) porCnpj.set(d.cnpj, []);
      porCnpj.get(d.cnpj)!.push(d);
    }
    const servicosPorCnpj = new Map(servicos.map((s) => [s.cnpj, s]));
    const resultado: { cnpj: string; razaoSocial: string | null; municipio: string | null; uf: string; combustivel: string; score: number; grade: "A" | "B" | "C" | "D" }[] = [];
    for (const [cnpj, linhas] of porCnpj.entries()) {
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
      const { score, grade } = calcularScore(preferida.diffPct, nServicos);
      resultado.push({
        cnpj,
        razaoSocial: preferida.razaoSocial,
        municipio: preferida.municipio,
        uf: preferida.uf!,
        combustivel: preferida.combustivel,
        score,
        grade,
      });
    }
    return resultado.sort((a, b) => a.score - b.score);
  }, [desvios, servicos]);

  // ---- Filtros ----
  const [busca, setBusca] = useState("");
  const [uf, setUf] = useState("");
  const [municipio, setMunicipio] = useState("");
  const [grau, setGrau] = useState("");
  const [combustivelFiltro, setCombustivelFiltro] = useState("");
  const [scoreMin, setScoreMin] = useState("");
  const [scoreMax, setScoreMax] = useState("");
  const [ordem, setOrdem] = useState<"piores" | "melhores" | "nome">("piores");
  const LIMITE_LINHAS = 200;

  const ufs = useMemo(() => Array.from(new Set(todosScores.map((x) => x.uf))).sort(), [todosScores]);
  const municipios = useMemo(
    () => Array.from(new Set(todosScores.filter((x) => !uf || x.uf === uf).map((x) => x.municipio ?? "").filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [todosScores, uf]
  );
  const combustiveisDisp = useMemo(() => Array.from(new Set(todosScores.map((x) => x.combustivel))).sort(), [todosScores]);

  const scores = useMemo(() => {
    const min = scoreMin === "" ? null : Number(scoreMin);
    const max = scoreMax === "" ? null : Number(scoreMax);
    const lista = todosScores.filter(
      (x) =>
        postoCombinaBusca(busca, x.razaoSocial, x.cnpj) &&
        (!uf || x.uf === uf) &&
        (!municipio || x.municipio === municipio) &&
        (!grau || x.grade === grau) &&
        (!combustivelFiltro || x.combustivel === combustivelFiltro) &&
        (min === null || Number.isNaN(min) || x.score >= min) &&
        (max === null || Number.isNaN(max) || x.score <= max)
    );
    if (ordem === "melhores") lista.sort((a, b) => b.score - a.score);
    else if (ordem === "nome") lista.sort((a, b) => (a.razaoSocial ?? a.cnpj).localeCompare(b.razaoSocial ?? b.cnpj));
    else lista.sort((a, b) => a.score - b.score);
    return lista;
  }, [todosScores, busca, uf, municipio, grau, combustivelFiltro, scoreMin, scoreMax, ordem]);

  const filtrosAtivos = Boolean(busca || uf || municipio || grau || combustivelFiltro || scoreMin || scoreMax);
  function limparFiltros() {
    setBusca(""); setUf(""); setMunicipio(""); setGrau(""); setCombustivelFiltro(""); setScoreMin(""); setScoreMax("");
  }

  const contagem = useMemo(() => {
    const c: Record<"A" | "B" | "C" | "D", number> = { A: 0, B: 0, C: 0, D: 0 };
    for (const s of scores) c[s.grade] += 1;
    return c;
  }, [scores]);

  if (todosScores.length === 0) {
    return (
      <p className="p-4 text-sm text-slate-400">
        Ainda não há preços e/ou dados de serviços suficientes nos postos da sua rede pra calcular o score.
      </p>
    );
  }

  const filtros = (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      <BuscaPosto valor={busca} onChange={setBusca} total={todosScores.length} encontrados={scores.length} />
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">UF</label>
        <select value={uf} onChange={(e) => { setUf(e.target.value); setMunicipio(""); }} className="input w-24 text-sm">
          <option value="">Todas</option>
          {ufs.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Cidade</label>
        <select value={municipio} onChange={(e) => setMunicipio(e.target.value)} className="input w-48 text-sm">
          <option value="">Todas</option>
          {municipios.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Grau</label>
        <select value={grau} onChange={(e) => setGrau(e.target.value)} className="input w-24 text-sm">
          <option value="">Todos</option>
          {["A", "B", "C", "D"].map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Combustível base</label>
        <select value={combustivelFiltro} onChange={(e) => setCombustivelFiltro(e.target.value)} className="input w-48 text-sm">
          <option value="">Todos</option>
          {combustiveisDisp.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Score (mín – máx)</label>
        <div className="flex items-center gap-1">
          <input type="number" min={0} max={100} value={scoreMin} onChange={(e) => setScoreMin(e.target.value)} placeholder="0" className="input w-20 text-sm" />
          <span className="text-slate-400">–</span>
          <input type="number" min={0} max={100} value={scoreMax} onChange={(e) => setScoreMax(e.target.value)} placeholder="100" className="input w-20 text-sm" />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Ordenar</label>
        <select value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)} className="input w-40 text-sm">
          <option value="piores">Piores primeiro</option>
          <option value="melhores">Melhores primeiro</option>
          <option value="nome">Nome (A–Z)</option>
        </select>
      </div>
      {filtrosAtivos && (
        <button type="button" onClick={limparFiltros} className="btn-secondary text-sm">Limpar filtros</button>
      )}
    </div>
  );

  if (scores.length === 0) {
    return (
      <div>
        {filtros}
        <p className="p-4 text-sm text-slate-400">Nenhum posto corresponde aos filtros selecionados.</p>
      </div>
    );
  }

  const scoreMedio = scores.reduce((s, x) => s + x.score, 0) / scores.length;
  const pior = scores.reduce((a, b) => (b.score < a.score ? b : a));
  const melhor = scores.reduce((a, b) => (b.score > a.score ? b : a));
  const dadosDonut = (["A", "B", "C", "D"] as const).map((g) => ({ name: g, value: contagem[g] }));

  return (
    <div>
      {filtros}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MiniKpi label={filtrosAtivos ? "⭐ Score médio (filtro)" : "⭐ Score médio da rede"} valor={scoreMedio.toFixed(1)} />
        <MiniKpi label="✅ Melhor posto" valor={`${melhor.razaoSocial ?? melhor.cnpj} (${melhor.score.toFixed(1)})`} />
        <MiniKpi label="⚠️ Precisa de atenção" valor={`${pior.razaoSocial ?? pior.cnpj} (${pior.score.toFixed(1)})`} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">Distribuição de graus</p>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={dadosDonut} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95} label={(entry) => `${entry.name} ${entry.value}`}>
                {dadosDonut.map((d) => (
                  <Cell key={d.name} fill={CORES_GRADE[d.name]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => `${v} postos`} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-col justify-center gap-2 text-sm">
          {(["A", "B", "C", "D"] as const).map((g) => (
            <div key={g} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: CORES_GRADE[g] }} />
              <span className="font-medium text-slate-700 dark:text-slate-300">Grau {g}</span>
              <span className="text-slate-500 dark:text-slate-400">— {contagem[g]} posto(s)</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Score por posto ({scores.length}{filtrosAtivos ? ` de ${todosScores.length}` : ""})</p>
      <BotaoExportarTabela
        nomeArquivo="score_operacional_postos"
        titulo="Score Operacional dos postos"
        colunas={[
          { header: "Posto", chave: "posto" },
          { header: "CNPJ", chave: "cnpj" },
          { header: "Município/UF", chave: "local" },
          { header: "Combustível base", chave: "combustivel" },
          { header: "Score", chave: "score" },
          { header: "Grau", chave: "grau" },
        ]}
        linhas={scores.map((x) => ({
          posto: x.razaoSocial ?? x.cnpj,
          cnpj: formatarCnpj(x.cnpj),
          local: `${x.municipio ?? ""}/${x.uf}`,
          combustivel: x.combustivel,
          score: x.score.toFixed(1),
          grau: x.grade,
        }))}
      />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-2 pr-3">Posto</th>
              <th className="py-2 pr-3">CNPJ</th>
              <th className="py-2 pr-3">Município/UF</th>
              <th className="py-2 pr-3">Combustível base</th>
              <th className="py-2 pr-3">Score</th>
              <th className="py-2">Grau</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {scores.slice(0, LIMITE_LINHAS).map((s) => (
              <tr key={s.cnpj}>
                <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{s.razaoSocial ?? s.cnpj}</td>
                <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{formatarCnpj(s.cnpj)}</td>
                <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                  {s.municipio}/{s.uf}
                </td>
                <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{s.combustivel}</td>
                <td className="py-2 pr-3 tabular-nums font-medium text-slate-900 dark:text-slate-100">{s.score.toFixed(1)}</td>
                <td className="py-2" style={{ color: CORES_GRADE[s.grade] }}>
                  <strong>{s.grade}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {scores.length > LIMITE_LINHAS && (
          <p className="mt-2 text-xs text-slate-400">
            Mostrando {LIMITE_LINHAS} de {scores.length} postos — use os filtros para refinar.
          </p>
        )}
      </div>
    </div>
  );
}

function MiniKpi({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="card p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{valor}</p>
    </div>
  );
}
