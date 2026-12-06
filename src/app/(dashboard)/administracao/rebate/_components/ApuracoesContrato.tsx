"use client";

import { useState, useTransition, type FormEvent } from "react";
import { apurarAgoraAcao, registrarOficialAcao } from "../actions";
import { ROTULO_STATUS_APURACAO, STATUS_APURACAO, formatarLitros, formatarReais } from "@/lib/rebate";
import { formatarDataBr } from "@/lib/utils";

type Apuracao = {
  id: string;
  ciclo_inicio: string;
  ciclo_fim: string;
  volume: number;
  valor_base: number;
  rebate_calculado: number;
  rebate_oficial: number | null;
  status: string;
  fatura_ref: string | null;
  origem: string;
};

const corStatus: Record<string, string> = {
  previsto: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  apurado: "bg-amber-100 text-amber-800",
  aplicado_boleto: "bg-emerald-100 text-emerald-800",
};

function LinhaApuracao({ contratoId, a }: { contratoId: string; a: Apuracao }) {
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await registrarOficialAcao(contratoId, a.id, formData);
      if (r?.erro) setErro(r.erro);
      else {
        setErro(undefined);
        setEditando(false);
      }
    });
  }

  return (
    <>
      <tr>
        <td className="px-3 py-2 whitespace-nowrap">
          {formatarDataBr(a.ciclo_inicio)} a {formatarDataBr(a.ciclo_fim)}
        </td>
        <td className="px-3 py-2">{formatarLitros(a.volume)}</td>
        <td className="px-3 py-2">{formatarReais(a.valor_base)}</td>
        <td className="px-3 py-2">{formatarReais(a.rebate_calculado)}</td>
        <td className="px-3 py-2 font-medium">{formatarReais(a.rebate_oficial)}</td>
        <td className="px-3 py-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${corStatus[a.status] ?? ""}`}>
            {ROTULO_STATUS_APURACAO[a.status as keyof typeof ROTULO_STATUS_APURACAO] ?? a.status}
          </span>
        </td>
        <td className="px-3 py-2 text-slate-500">{a.fatura_ref ?? "—"}</td>
        <td className="px-3 py-2 text-right">
          <button type="button" onClick={() => setEditando((v) => !v)} className="text-xs font-medium text-frota-600 hover:underline">
            {editando ? "Fechar" : "Registrar oficial"}
          </button>
        </td>
      </tr>
      {editando && (
        <tr>
          <td colSpan={8} className="bg-slate-50 px-3 py-3 dark:bg-slate-800/40">
            <form onSubmit={salvar} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
              <div>
                <label className="text-xs text-slate-500">Rebate oficial (R$)</label>
                <input name="rebate_oficial" inputMode="decimal" defaultValue={a.rebate_oficial ?? ""} className="input" />
              </div>
              <div>
                <label className="text-xs text-slate-500">Status</label>
                <select name="status" defaultValue={a.status === "previsto" ? "apurado" : a.status} className="input">
                  {STATUS_APURACAO.map((s) => (
                    <option key={s} value={s}>
                      {ROTULO_STATUS_APURACAO[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500">Referência da fatura/boleto</label>
                <input name="fatura_ref" defaultValue={a.fatura_ref ?? ""} className="input" />
              </div>
              <button type="submit" disabled={isPending} className="btn-primary">
                {isPending ? "Salvando..." : "Salvar"}
              </button>
            </form>
            <p className="mt-2 text-xs text-slate-500">
              Ao sair de &quot;Previsto&quot;, a rotina diária para de recalcular este ciclo, então o número fica congelado.
            </p>
            {erro && <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</div>}
          </td>
        </tr>
      )}
    </>
  );
}

export function ApuracoesContrato({ contratoId, apuracoes }: { contratoId: string; apuracoes: Apuracao[] }) {
  const [erro, setErro] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();

  function apurar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await apurarAgoraAcao(contratoId, String(fd.get("inicio") ?? ""), String(fd.get("fim") ?? ""));
      setErro(r?.erro);
    });
  }

  return (
    <div className="card p-6">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Apurações por ciclo</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        A rotina diária recalcula sozinha os ciclos em &quot;Previsto&quot; (todo dia às 02:10). Use o botão abaixo para apurar um período na hora.
      </p>

      <form onSubmit={apurar} className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs text-slate-500">Início</label>
          <input type="date" name="inicio" required className="input" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Fim</label>
          <input type="date" name="fim" required className="input" />
        </div>
        <button type="submit" disabled={isPending} className="btn-secondary">
          {isPending ? "Apurando..." : "Apurar agora"}
        </button>
      </form>
      {erro && <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</div>}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2">Ciclo</th>
              <th className="px-3 py-2">Volume</th>
              <th className="px-3 py-2">Valor base</th>
              <th className="px-3 py-2">Calculado</th>
              <th className="px-3 py-2">Oficial</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Fatura</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {apuracoes.map((a) => (
              <LinhaApuracao key={a.id} contratoId={contratoId} a={a} />
            ))}
            {apuracoes.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                  Nenhuma apuração ainda. A primeira aparece depois da rotina da madrugada ou ao clicar em &quot;Apurar agora&quot;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
