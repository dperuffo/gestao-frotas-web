import { describe, expect, it } from "vitest";
import { agruparSaving, numeroBr, situacaoTermometro, validarFaixas, validarMeta, type LinhaSavingVeia } from "./rebate";

const linha = (p: Partial<LinhaSavingVeia>): LinhaSavingVeia => ({
  mes: "2026-11-01",
  categoria: "Diesel",
  litros: 0,
  litros_com_bomba: 0,
  valor_pago_com_bomba: 0,
  valor_bomba: 0,
  qtd_abastecimentos: 0,
  qtd_bomba_real: 0,
  qtd_bomba_estimada: 0,
  ...p,
});

describe("agruparSaving", () => {
  it("soma por chave e calcula saving só nos litros com bomba", () => {
    const [total] = agruparSaving(
      [
        linha({ litros: 100, litros_com_bomba: 100, valor_pago_com_bomba: 580, valor_bomba: 620, qtd_abastecimentos: 2, qtd_bomba_estimada: 2 }),
        linha({ categoria: "Gasolina", litros: 50, litros_com_bomba: 0, qtd_abastecimentos: 1 }),
      ],
      () => "tudo"
    );
    expect(total.litros).toBe(150);
    expect(total.saving).toBe(40);
    expect(total.savingPorLitro).toBe(0.4);
    expect(total.pctSaving).toBeCloseTo(6.45, 2);
    expect(total.qtdAbastecimentos).toBe(3);
  });

  it("sem bomba conhecida não inventa saving", () => {
    const [t] = agruparSaving([linha({ litros: 10 })], (l) => l.categoria);
    expect(t.saving).toBe(0);
    expect(t.savingPorLitro).toBeNull();
    expect(t.pctSaving).toBeNull();
  });
});

describe("situacaoTermometro", () => {
  it("classifica pelo ritmo", () => {
    expect(situacaoTermometro(null, null, null).tom).toBe("neutro");
    expect(situacaoTermometro(100, 5000, 5000).rotulo).toBe("Meta batida");
    expect(situacaoTermometro(60, 5200, 5000).tom).toBe("ok");
    expect(situacaoTermometro(60, 4600, 5000).tom).toBe("atencao");
    expect(situacaoTermometro(30, 3000, 5000).tom).toBe("risco");
  });
});

describe("numeroBr", () => {
  it("aceita formatos brasileiro e americano", () => {
    expect(numeroBr("1.234,56")).toBe(1234.56);
    expect(numeroBr("0,03")).toBe(0.03);
    expect(numeroBr("R$ 5,10")).toBe(5.1);
    expect(numeroBr("12.5")).toBe(12.5);
    expect(numeroBr("")).toBeNull();
    expect(numeroBr("abc")).toBeNull();
  });
});

describe("validarFaixas", () => {
  it("aceita faixas contínuas a partir de zero", () => {
    expect(
      validarFaixas([
        { de: 0, ate: 5000, percentual: null, valor_por_litro: 0.02 },
        { de: 5000, ate: null, percentual: null, valor_por_litro: 0.03 },
      ])
    ).toBeNull();
  });

  it("recusa buraco entre faixas", () => {
    expect(
      validarFaixas([
        { de: 0, ate: 5000, percentual: 1, valor_por_litro: null },
        { de: 6000, ate: null, percentual: 2, valor_por_litro: null },
      ])
    ).toMatch(/deveria começar em 5000/);
  });

  it("recusa faixa sem regra e lista vazia", () => {
    expect(validarFaixas([])).toMatch(/pelo menos uma faixa/);
    expect(validarFaixas([{ de: 0, ate: null, percentual: null, valor_por_litro: null }])).toMatch(/percentual ou o R\$/);
  });
});

describe("validarMeta", () => {
  it("segue as mesmas regras do banco", () => {
    expect(validarMeta({ periodicidade: "mensal", ano: 2026, periodo: 11, meta_volume: 5000, meta_valor: null })).toBeNull();
    expect(validarMeta({ periodicidade: "trimestral", ano: 2026, periodo: 5, meta_volume: 1, meta_valor: null })).toMatch(/Período inválido/);
    expect(validarMeta({ periodicidade: "anual", ano: 2026, periodo: 2, meta_volume: 1, meta_valor: null })).toMatch(/período 1/);
    expect(validarMeta({ periodicidade: "mensal", ano: 2026, periodo: 1, meta_volume: null, meta_valor: null })).toMatch(/Informe a meta/);
  });
});
