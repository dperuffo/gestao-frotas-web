import { describe, expect, it } from "vitest";
import { calcularIndicadoresCiclos } from "./indicadoresCiclos";

const itens = [
  { combustivel: "Gasolina Comum", precoMedio: 6.5, qtdPostos: 100, referencia: 6.4 },
  { combustivel: "Gasolina Aditivada", precoMedio: 6.9, qtdPostos: 50, referencia: 6.6 },
  { combustivel: "Etanol Comum", precoMedio: 4.5, qtdPostos: 80, referencia: 4.6 },
  { combustivel: "GNV", precoMedio: 4.0, qtdPostos: 10, referencia: null },
  { combustivel: "Diesel S-10 Comum", precoMedio: 7.0, qtdPostos: 100, referencia: 7.1 },
  { combustivel: "Diesel S-10 Aditivado", precoMedio: 7.3, qtdPostos: 50, referencia: 7.1 },
  { combustivel: "Diesel S-500 Comum", precoMedio: 6.8, qtdPostos: 40, referencia: 6.9 },
];

describe("calcularIndicadoresCiclos", () => {
  const k = calcularIndicadoresCiclos(itens);

  it("pondera a gasolina pela quantidade de postos", () => {
    expect(k.gasolina.preco).toBeCloseTo((6.5 * 100 + 6.9 * 50) / 150, 6);
    expect(k.gasolina.postos).toBe(100);
  });

  it("calcula a paridade etanol/gasolina em %", () => {
    expect(k.paridadeEtanolGasolina).toBeCloseTo((4.5 / k.gasolina.preco!) * 100, 6);
  });

  it("GNV sem referência ANP não tem delta", () => {
    expect(k.gnv.preco).toBe(4.0);
    expect(k.gnv.deltaPct).toBeNull();
  });

  it("separa S-10 e S-500 e calcula o spread", () => {
    expect(k.dieselS500.preco).toBe(6.8);
    expect(k.spreadS10S500).toBeCloseTo(k.dieselS10.preco! - 6.8, 6);
  });

  it("prêmio do aditivado = aditivado − comum", () => {
    expect(k.premioAditivadoDiesel).toBeCloseTo(7.3 - (7.0 * 100 + 6.8 * 40) / 140, 6);
  });

  it("saving potencial só existe quando o preço GF está abaixo da referência", () => {
    // Etanol (4,5 < 4,6) gera saving; gasolina (acima da ANP) não.
    expect(k.savingOttoAno).toBeCloseTo((4.6 - 4.5) * 100 * 52 * 80, 4);
  });

  it("sem dados devolve nulos, sem quebrar", () => {
    const vazio = calcularIndicadoresCiclos([]);
    expect(vazio.gasolina.preco).toBeNull();
    expect(vazio.paridadeEtanolGasolina).toBeNull();
    expect(vazio.savingDieselAno).toBeNull();
  });
});
