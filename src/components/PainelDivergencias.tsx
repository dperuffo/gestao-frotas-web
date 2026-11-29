"use client";

import { useState } from "react";
import type { Divergencia, Repetida } from "@/lib/divergenciasImportacao";

export type ColunaEditavel = { chave: string; rotulo: string; placeholder?: string; largura?: string };

// Mostra, depois de uma importação, o que ficou de fora e por quê — em grupos separados — e deixa
// o usuário corrigir na tela e reenviar só essas linhas (sem refazer a planilha inteira).
// O pai deve usar `key` diferente a cada resposta nova (reinicia a edição).
export function PainelDivergencias({
  titulo = "Linhas com erro",
  descricao,
  colunas,
  divergencias,
  repetidas = [],
  ocultas = 0,
  reenviando,
  onReenviar,
  corBloco = "red",
}: {
  titulo?: string;
  descricao?: string;
  colunas: ColunaEditavel[];
  divergencias: Divergencia[];
  repetidas?: Repetida[];
  ocultas?: number;
  reenviando: boolean;
  onReenviar: (itens: Divergencia[]) => void;
  corBloco?: "red" | "amber";
}) {
  const [linhas, setLinhas] = useState<Divergencia[]>(divergencias);

  function editar(idx: number, chave: string, valor: string) {
    setLinhas((atual) => atual.map((l, i) => (i === idx ? { ...l, campos: { ...l.campos, [chave]: valor } } : l)));
  }
  function descartar(idx: number) {
    setLinhas((atual) => atual.filter((_, i) => i !== idx));
  }

  const borda = corBloco === "red" ? "border-red-200 dark:border-red-900/50" : "border-amber-200 dark:border-amber-900/50";

  return (
    <div className="space-y-4">
      {linhas.length > 0 && (
        <div className={`card border ${borda} p-4`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {titulo} ({linhas.length})
          </h3>
          <p className="mb-3 mt-1 text-xs text-slate-500 dark:text-slate-400">
            {descricao ?? "Corrija os campos abaixo e reenvie só essas linhas. Use “Descartar” para ignorar uma linha."}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Linha</th>
                  <th className="py-2 pr-3">Motivo</th>
                  {colunas.map((c) => (
                    <th key={c.chave} className="py-2 pr-3">
                      {c.rotulo}
                    </th>
                  ))}
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {linhas.map((l, idx) => (
                  <tr key={`${l.linha}-${idx}`} className="align-top">
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{l.linha}</td>
                    <td className="py-2 pr-3 text-xs text-red-700 dark:text-red-400">
                      {l.motivo}
                      {l.contexto ? <span className="mt-0.5 block text-slate-500 dark:text-slate-400">{l.contexto}</span> : null}
                    </td>
                    {colunas.map((c) => (
                      <td key={c.chave} className="py-2 pr-3">
                        <input
                          value={l.campos[c.chave] ?? ""}
                          onChange={(e) => editar(idx, c.chave, e.target.value)}
                          placeholder={c.placeholder}
                          className={`input ${c.largura ?? "w-40"} py-1 text-sm`}
                        />
                      </td>
                    ))}
                    <td className="py-2">
                      <button type="button" onClick={() => descartar(idx)} className="text-xs text-slate-500 hover:text-red-600 hover:underline">
                        Descartar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" disabled={reenviando} onClick={() => onReenviar(linhas)} className="btn-primary disabled:opacity-50">
              {reenviando ? "Reenviando..." : `Reenviar ${linhas.length} corrigida(s)`}
            </button>
            {ocultas > 0 && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Mais {ocultas} linha(s) com erro não foram listadas aqui: corrija estas e reenvie a planilha para ver as demais.
              </span>
            )}
          </div>
        </div>
      )}

      {repetidas.length > 0 && (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-semibold text-amber-800 dark:text-amber-300">
            Repetidas na planilha ({repetidas.length}) — não são erro: só a última linha de cada uma foi usada
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Linha descartada</th>
                  <th className="py-2 pr-3">Valeu a linha</th>
                  <th className="py-2">Registro repetido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {repetidas.slice(0, 200).map((r) => (
                  <tr key={r.linha}>
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{r.linha}</td>
                    <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">{r.mantidaLinha}</td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">
                      {r.chave}
                      {r.contexto ? <span className="ml-1 text-xs text-slate-400">{r.contexto}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {repetidas.length > 200 && <p className="mt-2 text-xs text-slate-400">Mostrando as primeiras 200.</p>}
          </div>
        </details>
      )}
    </div>
  );
}
