import { describe, it, expect } from "vitest";
import { classeDaMensagem, dividirErros, mesclarReenvio, recontar, type LinhaBase } from "./reenvioPlanilha";

const L = (o: Partial<LinhaBase>): LinhaBase => ({ linha: 2, status: "erro", mensagem: "x", campos: { a: "1" }, ...o });

describe("reenvioPlanilha", () => {
  it("separa duplicidade de erro", () => {
    expect(classeDaMensagem('duplicate key value violates unique constraint "x"')).toBe("duplicada");
    expect(classeDaMensagem("Veículo já existe nesta empresa")).toBe("duplicada");
    expect(classeDaMensagem("Placa é obrigatória.")).toBe("erro");
  });
  it("só inclui linhas com erro e com campos", () => {
    const r = dividirErros([L({ linha: 2 }), L({ linha: 3, status: "ok" }), L({ linha: 4, campos: undefined }), L({ linha: 5, mensagem: "duplicate key" })]);
    expect(r.erros.map((e) => e.linha)).toEqual([2]);
    expect(r.duplicadas.map((e) => e.linha)).toEqual([5]);
  });
  it("mescla o resultado do reenvio na linha original", () => {
    const originais = [L({ linha: 7 }), L({ linha: 9 })];
    const enviadas = [{ linha: 7, motivo: "", campos: {} }, { linha: 9, motivo: "", campos: {} }];
    // mini-planilha: linha 2 -> original 7 (agora ok); linha 3 -> original 9 (ainda erro)
    const novas = [L({ linha: 2, status: "ok", mensagem: "Importado", campos: undefined }), L({ linha: 3, mensagem: "outro erro", campos: { a: "2" } })];
    const m = mesclarReenvio(originais, enviadas, novas);
    expect(m[0]).toMatchObject({ linha: 7, status: "ok", mensagem: "Importado", campos: undefined });
    expect(m[1]).toMatchObject({ linha: 9, status: "erro", mensagem: "outro erro", campos: { a: "2" } });
    expect(recontar(m)).toEqual({ total: 2, sucesso: 1, erros: 1 });
  });
});
