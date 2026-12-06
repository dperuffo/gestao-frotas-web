import { describe, expect, it } from "vitest";
import { validarEntradaIndicadores } from "./assistenteIndicadores";

const HOJE = "2026-12-06";

describe("validarEntradaIndicadores", () => {
  it("normaliza um resumo válido e descarta filtros desconhecidos", () => {
    const r = validarEntradaIndicadores(
      { indicador: "resumo", inicio: "2026-11-01", fim: "2026-11-30", escopo: "grupo", filtros: { uf: "PR", hack: "x", placa: 123 } },
      HOJE
    );
    expect(typeof r).toBe("object");
    if (typeof r === "object") {
      expect(r.escopo).toBe("grupo");
      expect(r.tipoData).toBe("operacao");
      expect(r.filtros).toEqual({ uf: "PR" });
    }
  });

  it("qualquer escopo diferente de grupo vira empresa", () => {
    const r = validarEntradaIndicadores({ indicador: "resumo", inicio: "2026-11-01", fim: "2026-11-30", escopo: "tudo" }, HOJE);
    expect(typeof r === "object" && r.escopo).toBe("empresa");
  });

  it("recusa indicador desconhecido, datas inválidas e período invertido ou longo demais", () => {
    expect(typeof validarEntradaIndicadores({ indicador: "lucro" }, HOJE)).toBe("string");
    expect(typeof validarEntradaIndicadores({ indicador: "resumo", inicio: "01/11/2026", fim: "2026-11-30" }, HOJE)).toBe("string");
    expect(typeof validarEntradaIndicadores({ indicador: "resumo", inicio: "2026-11-30", fim: "2026-11-01" }, HOJE)).toBe("string");
    expect(typeof validarEntradaIndicadores({ indicador: "negadas", inicio: "2024-01-01", fim: "2026-11-30" }, HOJE)).toBe("string");
  });

  it("termômetro de rebate não exige período e usa hoje como data de referência", () => {
    const r = validarEntradaIndicadores({ indicador: "rebate_termometro" }, HOJE);
    expect(typeof r === "object" && r.dataRef).toBe(HOJE);
  });

  it("dimensão inválida de negadas cai no padrão (motivo)", () => {
    const r = validarEntradaIndicadores({ indicador: "negadas", inicio: "2026-11-01", fim: "2026-11-30", dimensao: "cor" }, HOJE);
    expect(typeof r === "object" && r.dimensao).toBe("motivo");
  });
});
