import { describe, expect, it } from "vitest";
import { parseValorBr } from "./valorBr";

describe("parseValorBr", () => {
  it("pt-BR com milhar e vírgula", () => expect(parseValorBr("4.880,00")).toBe(4880));
  it("vírgula simples", () => expect(parseValorBr("4880,5")).toBe(4880.5));
  it("ponto decimal (link/input numérico) não vira 100x", () => {
    expect(parseValorBr("4880.00")).toBe(4880);
    expect(parseValorBr("4880.5")).toBe(4880.5);
  });
  it("ponto como milhar", () => {
    expect(parseValorBr("4.880")).toBe(4880);
    expect(parseValorBr("1.234.567")).toBe(1234567);
  });
  it("inteiro e vazio", () => {
    expect(parseValorBr("2000")).toBe(2000);
    expect(parseValorBr("")).toBeNaN();
  });
});
