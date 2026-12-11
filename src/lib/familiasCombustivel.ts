// Indicadores das famílias Otto (gasolina, etanol, GNV) e Diesel (S-10, S-500) para o cliente.
// Todas as médias são PONDERADAS por litros (nunca média simples).
export type LinhaFamilia = {
  mes: string;
  familia: string;
  subfamilia: string;
  litros: number;
  valor: number;
  litros_com_ref: number | null;
  valor_pago_com_ref: number | null;
  valor_ref: number | null;
  litros_aditivado: number | null;
  qtd_abastecimentos: number;
  veiculos_familia: number | null;
};

export type ResumoSub = { litros: number; valor: number; precoMedio: number | null; deltaAnpPct: number | null };
export type ResumoFamilia = {
  litros: number;
  gasto: number;
  precoMedio: number | null;
  deltaAnpPct: number | null; // % pago acima (+) / abaixo (-) da ANP
  savingVsAnp: number; // R$ economizados vs ANP (positivo = economia)
  shareLitrosPct: number | null; // participação da família no total (Otto+Diesel)
  aditivadoPct: number | null;
  veiculos: number;
  litrosMesAnteriorPct: number | null; // variação de litros vs mês anterior
  gastoMesAnteriorPct: number | null;
  subs: Record<string, ResumoSub>;
};
export type IndicadoresFamilias = {
  otto: ResumoFamilia;
  diesel: ResumoFamilia;
  paridadeEtanolGasolina: number | null; // preço PAGO etanol / gasolina (%)
  spreadS10S500: number | null; // R$/L
};

const n = (v: number | string | null | undefined) => (v == null ? 0 : Number(v));
const div = (a: number, b: number) => (b > 0 ? a / b : null);

function somar(rows: LinhaFamilia[]) {
  const t = { litros: 0, valor: 0, lRef: 0, vRef: 0, vAnp: 0, adit: 0 };
  for (const r of rows) {
    t.litros += n(r.litros);
    t.valor += n(r.valor);
    t.lRef += n(r.litros_com_ref);
    t.vRef += n(r.valor_pago_com_ref);
    t.vAnp += n(r.valor_ref);
    t.adit += n(r.litros_aditivado);
  }
  return t;
}

function resumir(rows: LinhaFamilia[], mesSel: string, mesAnt: string, totalLitros: number, familia: string): ResumoFamilia {
  const sel = rows.filter((r) => r.mes === mesSel && r.familia === familia);
  const ant = rows.filter((r) => r.mes === mesAnt && r.familia === familia);
  const t = somar(sel);
  const a = somar(ant);
  const subs: Record<string, ResumoSub> = {};
  for (const sub of new Set(sel.map((r) => r.subfamilia))) {
    const s = somar(sel.filter((r) => r.subfamilia === sub));
    subs[sub] = { litros: s.litros, valor: s.valor, precoMedio: div(s.valor, s.litros), deltaAnpPct: s.vAnp > 0 ? (s.vRef / s.vAnp - 1) * 100 : null };
  }
  const pct = (x: number, y: number) => (y > 0 ? (x / y - 1) * 100 : null);
  return {
    litros: t.litros,
    gasto: t.valor,
    precoMedio: div(t.valor, t.litros),
    deltaAnpPct: t.vAnp > 0 ? (t.vRef / t.vAnp - 1) * 100 : null,
    savingVsAnp: t.vAnp > 0 ? t.vAnp - t.vRef : 0,
    shareLitrosPct: div(t.litros * 100, totalLitros),
    aditivadoPct: div(t.adit * 100, t.litros),
    veiculos: Math.max(0, ...sel.map((r) => n(r.veiculos_familia))),
    litrosMesAnteriorPct: pct(t.litros, a.litros),
    gastoMesAnteriorPct: pct(t.valor, a.valor),
    subs,
  };
}

// mesSel / mesAnt no formato "YYYY-MM-01".
export function calcularFamilias(rows: LinhaFamilia[], mesSel: string, mesAnt: string): IndicadoresFamilias {
  const totalLitros = somar(rows.filter((r) => r.mes === mesSel)).litros;
  const otto = resumir(rows, mesSel, mesAnt, totalLitros, "otto");
  const diesel = resumir(rows, mesSel, mesAnt, totalLitros, "diesel");
  const et = otto.subs.etanol?.precoMedio ?? null;
  const gas = otto.subs.gasolina?.precoMedio ?? null;
  const s10 = diesel.subs.diesel_s10?.precoMedio ?? null;
  const s500 = diesel.subs.diesel_s500?.precoMedio ?? null;
  return {
    otto,
    diesel,
    paridadeEtanolGasolina: et != null && gas != null && gas > 0 ? (et / gas) * 100 : null,
    spreadS10S500: s10 != null && s500 != null ? s10 - s500 : null,
  };
}
