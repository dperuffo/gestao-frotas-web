// Indicadores da Visão Geral da Rede por família de combustível:
// Ciclo Otto (gasolina, etanol, GNV) e família Diesel (S-10, S-500).
// Parte pura (sem React) para ser testada. Todas as médias são PONDERADAS pela
// quantidade de postos de cada produto — nunca média simples.

export type ItemPrecoRede = {
  combustivel: string;
  precoMedio: number;
  qtdPostos: number;
  referencia: number | null;
};

export type MediaFamilia = {
  preco: number | null; // média ponderada GF (R$/L)
  referencia: number | null; // média ponderada da referência ANP
  deltaPct: number | null; // % do preço GF contra a referência
  postos: number; // maior nº de postos entre os produtos do grupo
};

export type IndicadoresCiclos = {
  gasolina: MediaFamilia;
  etanol: MediaFamilia;
  gnv: MediaFamilia;
  paridadeEtanolGasolina: number | null; // etanol ÷ gasolina, em % (≤ 70% favorece o etanol)
  savingOttoAno: number | null;
  diesel: MediaFamilia;
  dieselS10: MediaFamilia;
  dieselS500: MediaFamilia;
  spreadS10S500: number | null; // R$/L: S-10 − S-500
  premioAditivadoDiesel: number | null; // R$/L: aditivado − comum
  savingDieselAno: number | null;
};

const LITROS_POR_SEMANA_POR_POSTO = 100; // mesma base do card "Saving Potencial/Ano"
const SEMANAS_ANO = 52;

function norm(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function media(itens: ItemPrecoRede[]): MediaFamilia {
  const validos = itens.filter((i) => i.qtdPostos > 0 && Number.isFinite(i.precoMedio) && i.precoMedio > 0);
  const totalPostos = validos.reduce((s, i) => s + i.qtdPostos, 0);
  if (validos.length === 0 || totalPostos === 0) return { preco: null, referencia: null, deltaPct: null, postos: 0 };
  const preco = validos.reduce((s, i) => s + i.precoMedio * i.qtdPostos, 0) / totalPostos;
  const comRef = validos.filter((i) => i.referencia != null && i.referencia > 0);
  const postosRef = comRef.reduce((s, i) => s + i.qtdPostos, 0);
  const referencia = postosRef > 0 ? comRef.reduce((s, i) => s + (i.referencia as number) * i.qtdPostos, 0) / postosRef : null;
  // O delta compara só os produtos que têm referência, para não misturar bases.
  const precoComRef = postosRef > 0 ? comRef.reduce((s, i) => s + i.precoMedio * i.qtdPostos, 0) / postosRef : null;
  const deltaPct = referencia && precoComRef ? ((precoComRef - referencia) / referencia) * 100 : null;
  return { preco, referencia, deltaPct, postos: Math.max(...validos.map((i) => i.qtdPostos)) };
}

function saving(m: MediaFamilia): number | null {
  if (m.preco == null || m.referencia == null || m.postos === 0) return null;
  const diff = m.referencia - m.preco;
  return diff > 0 ? diff * LITROS_POR_SEMANA_POR_POSTO * SEMANAS_ANO * m.postos : 0;
}

export function calcularIndicadoresCiclos(itens: ItemPrecoRede[]): IndicadoresCiclos {
  const por = (teste: (nome: string) => boolean) => itens.filter((i) => teste(norm(i.combustivel)));

  const gasolina = media(por((n) => n.startsWith("gasolina")));
  const etanol = media(por((n) => n.startsWith("etanol")));
  const gnv = media(por((n) => n === "gnv"));
  const diesel = media(por((n) => n.startsWith("diesel")));
  const s10 = por((n) => n.startsWith("diesel") && /s-?10/.test(n));
  const s500 = por((n) => n.startsWith("diesel") && /s-?500/.test(n));
  const dieselS10 = media(s10);
  const dieselS500 = media(s500);

  const comum = media(por((n) => n.startsWith("diesel") && n.includes("comum")));
  const aditivado = media(por((n) => n.startsWith("diesel") && n.includes("aditivado")));

  const otto = media(por((n) => n.startsWith("gasolina") || n.startsWith("etanol") || n === "gnv"));
  const savingOtto = [gasolina, etanol, gnv].map(saving).filter((v): v is number => v != null);

  return {
    gasolina,
    etanol,
    gnv,
    paridadeEtanolGasolina: gasolina.preco && etanol.preco ? (etanol.preco / gasolina.preco) * 100 : null,
    savingOttoAno: otto.postos > 0 && savingOtto.length > 0 ? savingOtto.reduce((a, b) => a + b, 0) : null,
    diesel,
    dieselS10,
    dieselS500,
    spreadS10S500: dieselS10.preco != null && dieselS500.preco != null ? dieselS10.preco - dieselS500.preco : null,
    premioAditivadoDiesel: comum.preco != null && aditivado.preco != null ? aditivado.preco - comum.preco : null,
    savingDieselAno: saving(dieselS10) != null || saving(dieselS500) != null ? (saving(dieselS10) ?? 0) + (saving(dieselS500) ?? 0) : null,
  };
}
