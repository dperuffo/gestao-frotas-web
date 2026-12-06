"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { excluirMetaAcao, salvarMetaAcao } from "../actions";
import { formatarLitros, formatarReais } from "@/lib/rebate";

type Meta = {
  id: string;
  periodicidade: string;
  ano: number;
  periodo: number;
  meta_volume: number | null;
  meta_valor: number | null;
};

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function rotuloPeriodo(m: Meta) {
  if (m.periodicidade === "mensal") return `${MESES[m.periodo - 1]}/${m.ano}`;
  if (m.periodicidade === "trimestral") return `${m.periodo}º tri/${m.ano}`;
  return String(m.ano);
}

export function MetasContrato({ contratoId, metas }: { contratoId: string; metas: Meta[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [periodicidade, setPeriodicidade] = useState("mensal");
  const [erro, setErro] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();
  const anoAtual = new Date().getFullYear();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(undefined);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await salvarMetaAcao(contratoId, undefined, formData);
      if (r?.erro) setErro(r.erro);
      else formRef.current?.reset();
    });
  }

  function excluir(id: string) {
    if (!confirm("Excluir esta meta?")) return;
    startTransition(async () => {
      const r = await excluirMetaAcao(contratoId, id);
      if (r?.erro) setErro(r.erro);
    });
  }

  return (
    <div className="card p-6">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Metas</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Alimentam o termômetro do cliente. Salvar a mesma periodicidade e período de novo substitui o valor.
      </p>

      <form ref={formRef} onSubmit={handleSubmit} className="mt-4 grid grid-cols-2 items-end gap-3 sm:grid-cols-6">
        <div>
          <label className="text-xs text-slate-500">Periodicidade</label>
          <select name="periodicidade" value={periodicidade} onChange={(e) => setPeriodicidade(e.target.value)} className="input">
            <option value="mensal">Mensal</option>
            <option value="trimestral">Trimestral</option>
            <option value="anual">Anual</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-500">Ano</label>
          <input name="ano" type="number" min={2020} max={2100} defaultValue={anoAtual} className="input" />
        </div>
        <div>
          <label className="text-xs text-slate-500">{periodicidade === "trimestral" ? "Trimestre" : "Mês"}</label>
          {periodicidade === "anual" ? (
            <input disabled value="—" className="input" />
          ) : (
            <select name="periodo" className="input">
              {(periodicidade === "mensal" ? MESES : ["1º", "2º", "3º", "4º"]).map((r, i) => (
                <option key={r} value={i + 1}>
                  {r}
                </option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label className="text-xs text-slate-500">Meta (litros)</label>
          <input name="meta_volume" inputMode="decimal" className="input" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Meta (R$)</label>
          <input name="meta_valor" inputMode="decimal" className="input" />
        </div>
        <button type="submit" disabled={isPending} className="btn-primary">
          {isPending ? "..." : "Salvar meta"}
        </button>
      </form>
      {erro && <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</div>}

      <table className="mt-4 w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
          <tr>
            <th className="px-3 py-2">Período</th>
            <th className="px-3 py-2">Tipo</th>
            <th className="px-3 py-2">Meta em litros</th>
            <th className="px-3 py-2">Meta em R$</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
          {metas.map((m) => (
            <tr key={m.id}>
              <td className="px-3 py-2 font-medium">{rotuloPeriodo(m)}</td>
              <td className="px-3 py-2 capitalize text-slate-500">{m.periodicidade}</td>
              <td className="px-3 py-2">{formatarLitros(m.meta_volume)}</td>
              <td className="px-3 py-2">{formatarReais(m.meta_valor)}</td>
              <td className="px-3 py-2 text-right">
                <button type="button" onClick={() => excluir(m.id)} className="text-xs font-medium text-red-600 hover:underline">
                  Excluir
                </button>
              </td>
            </tr>
          ))}
          {metas.length === 0 && (
            <tr>
              <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                Nenhuma meta cadastrada.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
