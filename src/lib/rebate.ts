// Etapa 2B (06/12/2026) — regras de cadastro de rebate usadas pelas telas do
// admin FNI (/administracao/rebate), pelas importações por planilha e pela API.
// O cálculo em si mora no banco (rebate_calcular / apurar_rebate_interno /
// cliente_rebate_termometro, Etapa 2A). Aqui só validamos o que entra, com as
// mesmas regras das CHECKs das tabelas, para o usuário ver uma mensagem clara
// em vez do erro cru do Postgres.

export const TIPOS_REBATE = ["percentual", "valor_litro", "escalonado"] as const;
export type TipoRebate = (typeof TIPOS_REBATE)[number];

export const ROTULO_TIPO_REBATE: Record<TipoRebate, string> = {
  percentual: "Percentual sobre o valor",
  valor_litro: "R$ por litro",
  escalonado: "Escalonado por faixa",
};

export const BASES_REBATE = ["volume", "valor"] as const;
export const ROTULO_BASE_REBATE: Record<(typeof BASES_REBATE)[number], string> = {
  volume: "Volume (litros)",
  valor: "Valor (R$)",
};

export const CICLOS_REBATE = ["mensal", "decendial"] as const;
export const ROTULO_CICLO_REBATE: Record<(typeof CICLOS_REBATE)[number], string> = {
  mensal: "Mensal",
  decendial: "Decendial (01-10, 11-20, 21-fim)",
};

export const PERIODICIDADES_META = ["mensal", "trimestral", "anual"] as const;
export type PeriodicidadeMeta = (typeof PERIODICIDADES_META)[number];

export const STATUS_APURACAO = ["previsto", "apurado", "aplicado_boleto"] as const;
export const ROTULO_STATUS_APURACAO: Record<(typeof STATUS_APURACAO)[number], string> = {
  previsto: "Previsto",
  apurado: "Apurado",
  aplicado_boleto: "Aplicado no boleto",
};

export const DESCONTO_ORIGENS = ["pista", "negociado", "campanha"] as const;

// Aceita "1.234,56", "1234,56" e "1234.56". Vazio vira null.
export function numeroBr(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const t = String(valor).trim().replace(/^R\$\s*/i, "");
  if (!t || t === "-") return null;
  const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

export type FaixaRebate = { de: number; ate: number | null; percentual: number | null; valor_por_litro: number | null };

// Mesmas regras das CHECKs de rebate_faixas, mais duas de coerência entre
// faixas: começar em 0 e não ter buraco nem sobreposição.
export function validarFaixas(faixas: FaixaRebate[]): string | null {
  if (faixas.length === 0) return "Contrato escalonado precisa de pelo menos uma faixa.";
  const ordenadas = [...faixas].sort((a, b) => a.de - b.de);
  for (let i = 0; i < ordenadas.length; i++) {
    const f = ordenadas[i];
    const n = i + 1;
    if (f.de < 0) return `Faixa ${n}: o início não pode ser negativo.`;
    if (f.ate !== null && f.ate <= f.de) return `Faixa ${n}: o fim precisa ser maior que o início.`;
    if (f.percentual === null && f.valor_por_litro === null) return `Faixa ${n}: informe o percentual ou o R$ por litro.`;
    if (f.percentual !== null && (f.percentual < 0 || f.percentual > 100)) return `Faixa ${n}: percentual entre 0 e 100.`;
    if (f.valor_por_litro !== null && f.valor_por_litro < 0) return `Faixa ${n}: R$ por litro não pode ser negativo.`;
    if (i === 0 && f.de !== 0) return "A primeira faixa precisa começar em 0.";
    if (i > 0) {
      const anterior = ordenadas[i - 1];
      if (anterior.ate === null) return `Faixa ${i} está sem fim, então não pode haver faixa depois dela.`;
      if (f.de !== anterior.ate) return `Faixa ${n} deveria começar em ${anterior.ate} (onde a faixa ${i} termina).`;
    }
  }
  return null;
}

export type MetaRebate = { periodicidade: string; ano: number; periodo: number; meta_volume: number | null; meta_valor: number | null };

// Mesmas regras das CHECKs de rebate_metas.
export function validarMeta(m: MetaRebate): string | null {
  if (!(PERIODICIDADES_META as readonly string[]).includes(m.periodicidade)) {
    return `Periodicidade inválida: use ${PERIODICIDADES_META.join(", ")}.`;
  }
  if (!Number.isInteger(m.ano) || m.ano < 2020 || m.ano > 2100) return "Ano inválido (2020 a 2100).";
  const maximo = m.periodicidade === "mensal" ? 12 : m.periodicidade === "trimestral" ? 4 : 1;
  if (!Number.isInteger(m.periodo) || m.periodo < 1 || m.periodo > maximo) {
    return m.periodicidade === "anual" ? "Meta anual usa período 1." : `Período inválido para meta ${m.periodicidade} (1 a ${maximo}).`;
  }
  if (m.meta_volume === null && m.meta_valor === null) return "Informe a meta em litros, em R$ ou as duas.";
  if ((m.meta_volume ?? 0) < 0 || (m.meta_valor ?? 0) < 0) return "Meta não pode ser negativa.";
  return null;
}

export function formatarReais(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return "—";
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatarLitros(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return "—";
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} L`;
}

// ---------- Saving na veia (Etapa 2C) ----------
// Linha devolvida por cliente_saving_veia (uma por mês e produto).
export type LinhaSavingVeia = {
  mes: string;
  categoria: string;
  litros: number;
  litros_com_bomba: number;
  valor_pago_com_bomba: number;
  valor_bomba: number;
  qtd_abastecimentos: number;
  qtd_bomba_real: number;
  qtd_bomba_estimada: number;
};

export type TotalSaving = {
  chave: string;
  litros: number;
  litrosComBomba: number;
  valorPago: number;
  valorBomba: number;
  saving: number;
  savingPorLitro: number | null; // R$ economizados por litro, só nos litros com bomba conhecida
  pctSaving: number | null; // saving / valor de bomba
  qtdAbastecimentos: number;
  qtdBombaReal: number;
  qtdBombaEstimada: number;
};

function n(v: unknown): number {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : 0;
}

// Soma as linhas por uma chave (mês, produto ou tudo). O saving só considera
// os litros que têm preço de bomba (real ou estimado); os demais entram em
// "litros" mas não distorcem a comparação.
export function agruparSaving(linhas: LinhaSavingVeia[], chaveDe: (l: LinhaSavingVeia) => string): TotalSaving[] {
  const mapa = new Map<string, TotalSaving>();
  for (const l of linhas) {
    const chave = chaveDe(l);
    const t =
      mapa.get(chave) ??
      { chave, litros: 0, litrosComBomba: 0, valorPago: 0, valorBomba: 0, saving: 0, savingPorLitro: null, pctSaving: null, qtdAbastecimentos: 0, qtdBombaReal: 0, qtdBombaEstimada: 0 };
    t.litros += n(l.litros);
    t.litrosComBomba += n(l.litros_com_bomba);
    t.valorPago += n(l.valor_pago_com_bomba);
    t.valorBomba += n(l.valor_bomba);
    t.qtdAbastecimentos += n(l.qtd_abastecimentos);
    t.qtdBombaReal += n(l.qtd_bomba_real);
    t.qtdBombaEstimada += n(l.qtd_bomba_estimada);
    mapa.set(chave, t);
  }
  for (const t of mapa.values()) {
    t.saving = t.valorBomba - t.valorPago;
    t.savingPorLitro = t.litrosComBomba > 0 ? t.saving / t.litrosComBomba : null;
    t.pctSaving = t.valorBomba > 0 ? (t.saving / t.valorBomba) * 100 : null;
  }
  return Array.from(mapa.values());
}

// Rótulo e cor do termômetro: verde quando a projeção bate a meta.
export function situacaoTermometro(pctMeta: number | null, projecao: number | null, meta: number | null): { rotulo: string; tom: "ok" | "atencao" | "risco" | "neutro" } {
  if (meta === null || meta <= 0 || pctMeta === null) return { rotulo: "Sem meta cadastrada", tom: "neutro" };
  if (pctMeta >= 100) return { rotulo: "Meta batida", tom: "ok" };
  if (projecao !== null && projecao >= meta) return { rotulo: "No ritmo para bater", tom: "ok" };
  if (projecao !== null && projecao >= meta * 0.9) return { rotulo: "Perto: acelere um pouco", tom: "atencao" };
  return { rotulo: "Abaixo do ritmo", tom: "risco" };
}

// Descrição curta da regra, para listas e respostas da API.
export function resumoRegra(c: { tipo: string; percentual: number | null; valor_por_litro: number | null }): string {
  if (c.tipo === "percentual") return `${(c.percentual ?? 0).toLocaleString("pt-BR")}% do valor`;
  if (c.tipo === "valor_litro") return `${formatarReais(c.valor_por_litro)} por litro`;
  return "Escalonado por faixa";
}
