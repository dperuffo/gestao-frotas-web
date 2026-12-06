import { formatarLitros, formatarReais, situacaoTermometro } from "@/lib/rebate";
import { formatarDataBr } from "@/lib/utils";

export type LinhaTermometro = {
  contrato_id: string;
  contrato_nome: string;
  periodicidade: string;
  periodo_inicio: string;
  periodo_fim: string;
  volume: number;
  valor: number;
  meta_volume: number | null;
  meta_valor: number | null;
  falta_volume: number | null;
  falta_valor: number | null;
  pct_meta: number | null;
  dias_restantes: number | null;
  projecao_volume: number | null;
  projecao_valor: number | null;
  rebate_estimado: number | null;
};

const ROTULO_PERIODO: Record<string, string> = {
  ciclo: "Ciclo atual",
  mensal: "Mês",
  trimestral: "Trimestre",
  anual: "Ano",
};

const COR_TOM = {
  ok: { barra: "bg-emerald-500", texto: "text-emerald-700 dark:text-emerald-300" },
  atencao: { barra: "bg-amber-500", texto: "text-amber-700 dark:text-amber-300" },
  risco: { barra: "bg-red-500", texto: "text-red-700 dark:text-red-300" },
  neutro: { barra: "bg-slate-400", texto: "text-slate-500 dark:text-slate-400" },
};

// Um cartão por período (ciclo, mês, trimestre, ano) de um contrato. A meta
// pode ser em litros ou em R$: mostramos a que estiver cadastrada, dando
// preferência a litros (é como a maioria dos contratos de rebate é escrita).
export function CartaoTermometro({ t }: { t: LinhaTermometro }) {
  const emLitros = t.meta_volume !== null || t.meta_valor === null;
  const meta = emLitros ? t.meta_volume : t.meta_valor;
  const realizado = emLitros ? t.volume : t.valor;
  const falta = emLitros ? t.falta_volume : t.falta_valor;
  const projecao = emLitros ? t.projecao_volume : t.projecao_valor;
  const fmt = emLitros ? formatarLitros : formatarReais;
  const situacao = situacaoTermometro(t.pct_meta, projecao, meta);
  const cor = COR_TOM[situacao.tom];
  const largura = Math.max(0, Math.min(100, t.pct_meta ?? 0));

  return (
    <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {ROTULO_PERIODO[t.periodicidade] ?? t.periodicidade}
        </p>
        <p className="text-xs text-slate-400">
          {formatarDataBr(t.periodo_inicio)} a {formatarDataBr(t.periodo_fim)}
        </p>
      </div>

      <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">{fmt(realizado)}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">{meta !== null ? `de ${fmt(meta)} de meta` : "sem meta para este período"}</p>

      {meta !== null && (
        <>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuenow={largura} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full ${cor.barra}`} style={{ width: `${largura}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-xs">
            <span className={`font-medium ${cor.texto}`}>{situacao.rotulo}</span>
            <span className="text-slate-500">{(t.pct_meta ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>
          </div>
        </>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        {meta !== null && (
          <>
            <dt className="text-slate-500">Falta</dt>
            <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{fmt(Math.max(0, falta ?? 0))}</dd>
            <dt className="text-slate-500">Projeção no fim</dt>
            <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{fmt(projecao)}</dd>
          </>
        )}
        <dt className="text-slate-500">Dias restantes</dt>
        <dd className="text-right font-medium text-slate-800 dark:text-slate-200">{t.dias_restantes ?? "—"}</dd>
        <dt className="text-slate-500">Rebate estimado</dt>
        <dd className="text-right font-semibold text-emerald-700 dark:text-emerald-300">{formatarReais(t.rebate_estimado)}</dd>
      </dl>
    </div>
  );
}
