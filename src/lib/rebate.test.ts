import { describe, expect, it } from "vitest";
import { numeroBr, validarFaixas, validarMeta } from "./rebate";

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
