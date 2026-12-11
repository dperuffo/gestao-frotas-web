import { describe, it, expect } from "vitest";
import { calcularFamilias, type LinhaFamilia } from "./familiasCombustivel";

const base = { litros_aditivado: 0, qtd_abastecimentos: 1, veiculos_familia: 5, litros_com_ref: null, valor_pago_com_ref: null, valor_ref: null };
const L = (o: Partial<LinhaFamilia>): LinhaFamilia => ({ mes: "2026-11-01", familia: "otto", subfamilia: "gasolina", litros: 100, valor: 600, ...base, ...o });

describe("calcularFamilias", () => {
  it("pondera preço médio por litros", () => {
    const r = calcularFamilias([L({ litros: 100, valor: 600 }), L({ litros: 300, valor: 1800 })], "2026-11-01", "2026-10-01");
    expect(r.otto.precoMedio).toBeCloseTo(6);
  });
  it("paridade etanol/gasolina usa preço pago", () => {
    const r = calcularFamilias([L({ subfamilia: "gasolina", litros: 100, valor: 700 }), L({ subfamilia: "etanol", litros: 100, valor: 490 })], "2026-11-01", "2026-10-01");
    expect(r.paridadeEtanolGasolina).toBeCloseTo(70);
  });
  it("spread S-10 vs S-500", () => {
    const r = calcularFamilias([L({ familia: "diesel", subfamilia: "diesel_s10", litros: 100, valor: 600 }), L({ familia: "diesel", subfamilia: "diesel_s500", litros: 100, valor: 550 })], "2026-11-01", "2026-10-01");
    expect(r.spreadS10S500).toBeCloseTo(0.5);
  });
  it("saving vs ANP e delta", () => {
    const r = calcularFamilias([L({ litros_com_ref: 100, valor_pago_com_ref: 600, valor_ref: 650 })], "2026-11-01", "2026-10-01");
    expect(r.otto.savingVsAnp).toBe(50);
    expect(r.otto.deltaAnpPct).toBeCloseTo(-7.69, 1);
  });
  it("variação vs mês anterior e share", () => {
    const r = calcularFamilias([L({ litros: 150, valor: 900 }), L({ mes: "2026-10-01", litros: 100, valor: 600 }), L({ familia: "diesel", subfamilia: "diesel_s10", litros: 50, valor: 300 })], "2026-11-01", "2026-10-01");
    expect(r.otto.litrosMesAnteriorPct).toBeCloseTo(50);
    expect(r.otto.shareLitrosPct).toBeCloseTo(75);
  });
  it("sem dados retorna nulos", () => {
    const r = calcularFamilias([], "2026-11-01", "2026-10-01");
    expect(r.otto.precoMedio).toBeNull();
    expect(r.paridadeEtanolGasolina).toBeNull();
  });
});
