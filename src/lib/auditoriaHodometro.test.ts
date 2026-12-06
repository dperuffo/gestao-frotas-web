import { describe, expect, it } from "vitest";
import { ordenarParaRevisao, precisaRevisao, resumirAuditoria, sinalKm, type LinhaAuditoriaHodometro } from "./auditoriaHodometro";

function linha(p: Partial<LinhaAuditoriaHodometro>): LinhaAuditoriaHodometro {
  return {
    id: 1,
    data_abastecimento: "2026-12-01T10:00:00Z",
    placa: "ABC1D23",
    motorista_nome: "Motorista",
    posto_nome: "Posto",
    litros: 100,
    hodometro_digitado: 50000,
    hodometro_ocr: 50000,
    ocr_confianca: 90,
    diferenca_km: 0,
    hodometro_anterior: 49500,
    km_rodados: 500,
    km_por_litro: 5,
    classificacao: "confere",
    foto_path: "m/pdv/1.jpg",
    revisao: null,
    revisao_obs: null,
    revisado_por: null,
    revisado_em: null,
    tolerancia_km: 5,
    ...p,
  };
}

describe("auditoria de hodômetro", () => {
  it("resume por classificação e calcula os percentuais", () => {
    const r = resumirAuditoria([
      linha({ id: 1 }),
      linha({ id: 2, classificacao: "divergente", diferenca_km: 100 }),
      linha({ id: 3, classificacao: "sem_foto", foto_path: null, hodometro_ocr: null }),
      linha({ id: 4, classificacao: "ilegivel", hodometro_ocr: null }),
    ]);
    expect(r.total).toBe(4);
    expect(r.porClassificacao).toEqual({ divergente: 1, sem_foto: 1, ilegivel: 1, confere: 1 });
    expect(r.pctComFoto).toBe(75);
    expect(r.pctConfere).toBe(50);
    expect(r.pendentesRevisao).toBe(2);
  });

  it("sem linhas não divide por zero", () => {
    const r = resumirAuditoria([]);
    expect(r.pctComFoto).toBeNull();
    expect(r.pctConfere).toBeNull();
  });

  it("aponta hodômetro que voltou e km/l fora do razoável", () => {
    expect(sinalKm({ km_rodados: -28, km_por_litro: null })).toBe("km_negativo");
    expect(sinalKm({ km_rodados: 8714, km_por_litro: 87 })).toBe("km_por_litro_alto");
    expect(sinalKm({ km_rodados: 500, km_por_litro: 5 })).toBeNull();
  });

  it("linha revisada sai da fila, mesmo divergente", () => {
    expect(precisaRevisao(linha({ classificacao: "divergente" }))).toBe(true);
    expect(precisaRevisao(linha({ classificacao: "divergente", revisao: "valor_correto" }))).toBe(false);
    expect(precisaRevisao(linha({ classificacao: "sem_foto", km_rodados: -10 }))).toBe(true);
  });

  it("ordena: divergentes e sinais de km primeiro, conferidas por último", () => {
    const ordem = ordenarParaRevisao([
      linha({ id: 1, classificacao: "confere" }),
      linha({ id: 2, classificacao: "ilegivel", hodometro_ocr: null }),
      linha({ id: 3, classificacao: "divergente" }),
      linha({ id: 4, classificacao: "sem_foto", km_rodados: -5 }),
    ]).map((l) => l.id);
    expect(ordem).toEqual([3, 4, 2, 1]);
  });
});
