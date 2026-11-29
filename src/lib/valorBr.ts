// Converte o texto de um campo de valor em número, aceitando os dois formatos que
// aparecem no app: pt-BR ("4.880,00", "4880,5") e "ponto decimal" vindo de link/input
// numérico ("4880.00"). Antes, todo ponto era tratado como separador de milhar, então
// "4880.00" virava 488000 (100x o valor) — bug visto na solicitação de aprovação.
export function parseValorBr(texto: string): number {
  const t = texto.trim().replace(/\s/g, "").replace(/^R\$/i, "");
  if (!t) return NaN;
  if (t.includes(",")) return Number(t.replace(/\./g, "").replace(",", "."));
  // Sem vírgula: "4880.00" / "4880.5" é decimal; "4.880" / "1.234.567" é milhar.
  if (/^\d+\.\d{1,2}$/.test(t)) return Number(t);
  return Number(t.replace(/\./g, ""));
}
