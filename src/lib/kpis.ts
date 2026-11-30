import type { Json } from "@/types/database.types";

// Etapa 1 KPIs (30/11/2026) — camada única de indicadores no banco.
//
// As funções `kpi_*` do Supabase (kpi_resumo, kpi_negadas, kpi_base_abastecimentos)
// passam todas por `kpi_escopo`, que decide quais empresas entram no cálculo:
//   - "empresa": só a empresa selecionada (padrão — o lado seguro);
//   - "grupo":   todas as empresas do grupo econômico que o usuário pode ver.
// Assim o Dashboard, o PWA e a assistente chegam no MESMO número para o mesmo
// filtro. Este arquivo só tem funções puras (sem banco) para ler o que essas
// funções devolvem — por isso dá pra testar em src/lib/kpis.test.ts.

export type EscopoKpi = "empresa" | "grupo";

export type SavingAnpResumo = {
  valorPago: number;
  valorReferencia: number;
  economia: number;
  coberturaLitros: number | null;
};

export type ResumoKpi = {
  qtdAbastecimentos: number;
  litros: number;
  valorTotal: number;
  precoMedioLitro: number | null;
  veiculos: number;
  motoristas: number;
  postos: number;
  empresas: number;
  valorAFaturar: number;
  savingAnp: SavingAnpResumo | null;
};

// Qualquer coisa diferente de "grupo" vira "empresa": valor inválido na URL
// nunca pode abrir uma visão mais ampla que a padrão.
export function lerEscopo(param: string | null | undefined): EscopoKpi {
  return param === "grupo" ? "grupo" : "empresa";
}

function numero(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
}

function numeroOuNulo(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// Converte o jsonb de `kpi_resumo` (snake_case, números podendo vir como
// string) num objeto tipado. Devolve null se a resposta não tiver o formato
// esperado — a tela então cai no cálculo antigo em vez de mostrar zeros falsos.
export function lerResumoKpi(json: Json | null | undefined): ResumoKpi | null {
  if (!ehObjeto(json) || !("valor_total" in json)) return null;
  const s = json.saving_anp;
  return {
    qtdAbastecimentos: numero(json.qtd_abastecimentos),
    litros: numero(json.litros),
    valorTotal: numero(json.valor_total),
    precoMedioLitro: numeroOuNulo(json.preco_medio_litro),
    veiculos: numero(json.veiculos),
    motoristas: numero(json.motoristas),
    postos: numero(json.postos),
    empresas: numero(json.empresas),
    valorAFaturar: numero(json.valor_a_faturar),
    savingAnp: ehObjeto(s)
      ? {
          valorPago: numero(s.valor_pago),
          valorReferencia: numero(s.valor_referencia),
          economia: numero(s.economia),
          coberturaLitros: numeroOuNulo(s.cobertura_litros),
        }
      : null,
  };
}

// Período "mês anterior" completo em relação ao mês selecionado (ano, mês 1-12),
// no formato YYYY-MM-DD usado pelas RPCs. Calculado com UTC pra não depender
// do fuso do servidor.
export function periodoMesAnterior(ano: number, mes: number): { inicio: string; fim: string } {
  const inicio = new Date(Date.UTC(ano, mes - 2, 1));
  const fim = new Date(Date.UTC(ano, mes - 1, 0));
  return { inicio: inicio.toISOString().slice(0, 10), fim: fim.toISOString().slice(0, 10) };
}
