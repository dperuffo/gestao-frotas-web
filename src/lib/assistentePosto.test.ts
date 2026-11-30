import { describe, expect, it } from "vitest";
import { contextoPostoSelecionado, soDigitos, visaoDoAssistente } from "./assistentePosto";
import { sugestaoParaTela, temasDaVisao } from "./assistenteTemas";

describe("visão do assistente", () => {
  it("posto por perfil ou segmento Revenda", () => {
    expect(visaoDoAssistente("posto", null)).toBe("posto");
    expect(visaoDoAssistente("gestor_frota", "Revenda")).toBe("posto");
    expect(visaoDoAssistente("gestor_frota", "Frota")).toBe("frota");
    expect(visaoDoAssistente(null, null)).toBe("frota");
  });
  it("CNPJ só com dígitos no contexto do posto", () => {
    expect(soDigitos("11.222.333/0001-44")).toBe("11222333000144");
    const ctx = contextoPostoSelecionado("Posto X", "id-1", "11.222.333/0001-44");
    expect(ctx).toContain("11222333000144");
    expect(ctx).toContain("empresa_id = 'id-1'");
  });
  it("temas do posto não falam de frota/veículos/rotas", () => {
    const texto = JSON.stringify(temasDaVisao("posto")).toLowerCase();
    expect(texto).not.toMatch(/veículo|motorista|\brotas?\b|minha frota/);
    expect(temasDaVisao("posto").length).toBeGreaterThan(4);
    expect(temasDaVisao("frota")).not.toEqual(temasDaVisao("posto"));
  });
  it("sugestão por tela usa a visão", () => {
    expect(sugestaoParaTela("/financeiro-posto", "posto")).toMatch(/receber/);
    expect(sugestaoParaTela("/dashboard", "frota")).toMatch(/veículos/);
    expect(sugestaoParaTela("/rota-desconhecida", "posto")).toMatch(/vendi/);
  });
});
