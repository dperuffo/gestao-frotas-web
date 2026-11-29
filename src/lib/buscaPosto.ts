// Busca incremental de postos por nome (razão social) ou CNPJ.
// Ignora acentos/maiúsculas; para CNPJ compara só os dígitos (aceita com ou sem máscara).
function semAcento(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function formatarCnpj(cnpj: string | null | undefined): string {
  const d = (cnpj ?? "").replace(/\D/g, "");
  if (d.length !== 14) return cnpj ?? "";
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function postoCombinaBusca(termo: string, nome: string | null | undefined, cnpj: string | null | undefined): boolean {
  const t = termo.trim();
  if (!t) return true;
  const digitosTermo = t.replace(/\D/g, "");
  const digitosCnpj = (cnpj ?? "").replace(/\D/g, "");
  if (digitosTermo && digitosCnpj.includes(digitosTermo)) return true;
  // Termo com letras: busca no nome (todas as palavras digitadas precisam aparecer).
  const nomeNorm = semAcento(nome ?? "");
  return semAcento(t).split(/\s+/).filter(Boolean).every((p) => nomeNorm.includes(p));
}
