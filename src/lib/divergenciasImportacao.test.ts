import { describe, it, expect } from "vitest";
import { camposComoTexto, dedupeComRepetidas, limitarLista, somenteChaves } from "./divergenciasImportacao";

describe("divergenciasImportacao", () => {
  it("dedupe mantém a última e informa a linha que valeu", () => {
    const itens = [
      { linha: 2, registro: { k: "A", v: 1 } },
      { linha: 3, registro: { k: "B", v: 2 } },
      { linha: 4, registro: { k: "A", v: 3 } },
    ];
    const { unicos, repetidas } = dedupeComRepetidas(itens, (r) => r.k);
    expect(unicos.map((u) => u.linha)).toEqual([3, 4]);
    expect(repetidas).toEqual([{ linha: 2, mantidaLinha: 4, chave: "A", contexto: undefined }]);
  });
  it("sem repetição não gera repetidas", () => {
    const { repetidas } = dedupeComRepetidas([{ linha: 2, registro: { k: "A" } }], (r) => r.k);
    expect(repetidas).toHaveLength(0);
  });
  it("limitarLista corta e conta as ocultas", () => {
    expect(limitarLista([1, 2, 3, 4], 3)).toEqual({ itens: [1, 2, 3], ocultas: 1 });
    expect(limitarLista([1], 3)).toEqual({ itens: [1], ocultas: 0 });
  });
  it("somenteChaves ignora chaves desconhecidas e valores não simples", () => {
    const r = somenteChaves({ a: "x", b: 2, c: { z: 1 }, empresa_id: "hack" }, ["a", "b", "c"]);
    expect(r).toEqual({ a: "x", b: 2 });
  });
  it("camposComoTexto converte número e zera o resto", () => {
    expect(camposComoTexto({ p: 5.5, c: "x", q: {} }, ["p", "c", "q", "z"])).toEqual({ p: "5.5", c: "x", q: "", z: "" });
  });
});
