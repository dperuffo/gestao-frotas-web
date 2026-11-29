// Divergências de importação de planilhas (Preços de postos, Postos...).
// Em vez de só contar "Erros: 23", as rotas devolvem CADA linha com problema, o motivo e os
// campos editáveis, para o usuário corrigir na tela e reenviar só essas linhas.
// Três grupos distintos (nunca misturados):
//  - divergências (erros de dado): editáveis;
//  - repetidas: mesma chave duas vezes na planilha; vale a última, a outra é descartada (só informativo);
//  - conflitos (postos): CNPJ que já pertence a outro cliente (editável: pode ser erro de digitação).

export type Divergencia = {
  linha: number; // número da linha na planilha (cabeçalho = 1)
  motivo: string;
  contexto?: string; // texto de apoio (ex.: nome do posto, cidade)
  campos: Record<string, string>; // campos editáveis, sempre como texto
  extras?: Record<string, unknown>; // dados da linha que o usuário não edita (voltam no reenvio)
  origem?: string; // identifica o layout (ex.: "preco_posto.xlsx")
};

export type Repetida = {
  linha: number; // linha descartada
  mantidaLinha: number; // linha que valeu (a última com a mesma chave)
  chave: string; // texto legível da chave repetida
  contexto?: string;
};

// Máximo de linhas devolvidas por grupo (resposta e tela leves); o resto vira só contagem.
export const LIMITE_LISTA = 500;

export function limitarLista<T>(itens: T[], limite = LIMITE_LISTA): { itens: T[]; ocultas: number } {
  return itens.length <= limite ? { itens, ocultas: 0 } : { itens: itens.slice(0, limite), ocultas: itens.length - limite };
}

export type ComLinha<T> = { linha: number; registro: T };

// Mantém a ÚLTIMA ocorrência de cada chave (mesmo critério de dedupePorChave) e informa
// quais linhas foram descartadas e qual linha as substituiu.
export function dedupeComRepetidas<T>(
  itens: ComLinha<T>[],
  chaveDe: (r: T) => string,
  rotuloChave: (r: T) => string = chaveDe,
  contextoDe?: (r: T) => string | undefined
): { unicos: ComLinha<T>[]; repetidas: Repetida[] } {
  const ultimaPorChave = new Map<string, ComLinha<T>>();
  for (const item of itens) ultimaPorChave.set(chaveDe(item.registro), item);
  const unicos: ComLinha<T>[] = [];
  const repetidas: Repetida[] = [];
  for (const item of itens) {
    const chave = chaveDe(item.registro);
    const vencedora = ultimaPorChave.get(chave)!;
    if (vencedora === item) {
      unicos.push(item);
    } else {
      repetidas.push({
        linha: item.linha,
        mantidaLinha: vencedora.linha,
        chave: rotuloChave(item.registro),
        contexto: contextoDe?.(item.registro),
      });
    }
  }
  return { unicos, repetidas };
}

// Aceita do cliente só chaves conhecidas e valores simples (texto, número, booleano, nulo).
// Nunca confiar em dado que volta do navegador: quem decide empresa, fonte etc. é o servidor.
export function somenteChaves(entrada: unknown, permitidas: readonly string[]): Record<string, unknown> {
  const saida: Record<string, unknown> = {};
  if (!entrada || typeof entrada !== "object") return saida;
  for (const chave of permitidas) {
    const v = (entrada as Record<string, unknown>)[chave];
    if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") saida[chave] = v;
  }
  return saida;
}

// Campos editáveis chegam como texto; qualquer outro tipo vira "".
export function camposComoTexto(entrada: unknown, chaves: readonly string[]): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const chave of chaves) {
    const v = entrada && typeof entrada === "object" ? (entrada as Record<string, unknown>)[chave] : undefined;
    saida[chave] = typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
  }
  return saida;
}

// Valores de uma linha da planilha, por nome de coluna (cabeçalho em minúsculas) — é o que o usuário
// edita na tela e o que volta no reenvio para virar uma mini-planilha corrigida.
export function camposDaLinha(cabecalho: string[], colunas: string[]): Record<string, string> {
  const saida: Record<string, string> = {};
  cabecalho.forEach((nome, i) => {
    if (nome) saida[nome] = (colunas[i] ?? "").trim();
  });
  return saida;
}
