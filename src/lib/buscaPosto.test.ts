import { describe, expect, it } from "vitest";
import { formatarCnpj, postoCombinaBusca } from "./buscaPosto";

describe("buscaPosto", () => {
  it("formata CNPJ", () => expect(formatarCnpj("12345678000195")).toBe("12.345.678/0001-95"));
  it("vazio combina tudo", () => expect(postoCombinaBusca("", "X", "1")).toBe(true));
  it("busca por nome sem acento e parcial", () => {
    expect(postoCombinaBusca("sao jo", "Posto São João Ltda", "1")).toBe(true);
    expect(postoCombinaBusca("joao sao", "Posto São João Ltda", "1")).toBe(true);
    expect(postoCombinaBusca("xyz", "Posto São João Ltda", "1")).toBe(false);
  });
  it("busca por CNPJ com ou sem máscara", () => {
    expect(postoCombinaBusca("12.345", "A", "12345678000195")).toBe(true);
    expect(postoCombinaBusca("0001-95", "A", "12345678000195")).toBe(true);
    expect(postoCombinaBusca("999", "A", "12345678000195")).toBe(false);
  });
});
