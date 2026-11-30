import { describe, expect, it } from "vitest";
import { lerEscopo, lerResumoKpi, periodoMesAnterior } from "./kpis";

describe("lerEscopo", () => {
  it("só aceita 'grupo' explícito; o resto vira 'empresa'", () => {
    expect(lerEscopo("grupo")).toBe("grupo");
    expect(lerEscopo("empresa")).toBe("empresa");
    expect(lerEscopo(undefined)).toBe("empresa");
    expect(lerEscopo("GRUPO")).toBe("empresa");
    expect(lerEscopo("tudo")).toBe("empresa");
  });
});

describe("lerResumoKpi", () => {
  it("converte o jsonb do kpi_resumo (números como string inclusive)", () => {
    const r = lerResumoKpi({
      qtd_abastecimentos: 1791,
      litros: "56624.90",
      valor_total: 379466.89,
      preco_medio_litro: 6.7014,
      veiculos: 439,
      motoristas: 424,
      postos: 665,
      empresas: 1,
      valor_a_faturar: 379466.89,
      saving_anp: { valor_pago: 379628.73, valor_referencia: 370778.12, economia: -8850.61, cobertura_litros: 1 },
      parametros: {},
    });
    expect(r).not.toBeNull();
    expect(r!.litros).toBeCloseTo(56624.9);
    expect(r!.valorTotal).toBeCloseTo(379466.89);
    expect(r!.empresas).toBe(1);
    expect(r!.savingAnp?.economia).toBeCloseTo(-8850.61);
  });

  it("aceita saving_anp nulo (visão faturamento ou com filtros)", () => {
    const r = lerResumoKpi({ valor_total: 0, litros: 0, preco_medio_litro: null, saving_anp: null });
    expect(r?.savingAnp).toBeNull();
    expect(r?.precoMedioLitro).toBeNull();
  });

  it("devolve null quando a resposta não tem o formato esperado", () => {
    expect(lerResumoKpi(null)).toBeNull();
    expect(lerResumoKpi([])).toBeNull();
    expect(lerResumoKpi({ outra: 1 })).toBeNull();
  });
});

describe("periodoMesAnterior", () => {
  it("devolve o mês anterior completo", () => {
    expect(periodoMesAnterior(2026, 11)).toEqual({ inicio: "2026-10-01", fim: "2026-10-31" });
  });
  it("vira o ano em janeiro", () => {
    expect(periodoMesAnterior(2026, 1)).toEqual({ inicio: "2025-12-01", fim: "2025-12-31" });
  });
  it("trata fevereiro", () => {
    expect(periodoMesAnterior(2028, 3)).toEqual({ inicio: "2028-02-01", fim: "2028-02-29" });
  });
});
