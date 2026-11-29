import type { Divergencia } from "@/lib/divergenciasImportacao";

// Correção de linhas com erro nas importações por planilha (Veículos, Motoristas, Centros de custo,
// Usuários, Abastecimentos). O usuário edita os valores na tela e o reenvio monta uma MINI-PLANILHA
// só com essas linhas e passa pela MESMA importação de antes — então todas as validações e regras
// continuam valendo, sem duplicar lógica no servidor.

export type LinhaBase = {
  linha: number;
  status: "ok" | "erro";
  mensagem: string;
  campos?: Record<string, string>;
  identificacao?: string;
  email?: string;
};

// Mensagens de violação de unicidade / registro repetido viram "duplicidade" (grupo separado de erros).
const PADRAO_DUPLICIDADE = /duplicate key|duplicad|já existe|ja existe|already exists|violates unique|já cadastrad/i;

export function classeDaMensagem(mensagem: string): "duplicada" | "erro" {
  return PADRAO_DUPLICIDADE.test(mensagem) ? "duplicada" : "erro";
}

function paraDivergencia(l: LinhaBase): Divergencia {
  return { linha: l.linha, motivo: l.mensagem, contexto: l.identificacao ?? l.email, campos: l.campos ?? {} };
}

// Só entram na correção as linhas com erro que têm os valores originais (campos).
export function dividirErros(linhas: LinhaBase[]): { erros: Divergencia[]; duplicadas: Divergencia[] } {
  const comErro = linhas.filter((l) => l.status === "erro" && l.campos);
  return {
    erros: comErro.filter((l) => classeDaMensagem(l.mensagem) === "erro").map(paraDivergencia),
    duplicadas: comErro.filter((l) => classeDaMensagem(l.mensagem) === "duplicada").map(paraDivergencia),
  };
}

// A linha n da mini-planilha (cabeçalho = 1) corresponde a enviadas[n - 2].
export function mesclarReenvio<T extends LinhaBase>(originais: T[], enviadas: Divergencia[], novas: T[]): T[] {
  const porLinhaOriginal = new Map<number, T>();
  for (const nova of novas) {
    const enviada = enviadas[nova.linha - 2];
    if (enviada) porLinhaOriginal.set(enviada.linha, nova);
  }
  return originais.map((orig) => {
    const nova = porLinhaOriginal.get(orig.linha);
    if (!nova) return orig;
    return {
      ...orig,
      status: nova.status,
      mensagem: nova.mensagem,
      campos: nova.status === "erro" ? nova.campos : undefined,
    };
  });
}

export function recontar(linhas: LinhaBase[]) {
  return {
    total: linhas.length,
    sucesso: linhas.filter((l) => l.status === "ok").length,
    erros: linhas.filter((l) => l.status === "erro").length,
  };
}

export async function planilhaDeDivergencias(itens: Divergencia[]): Promise<File> {
  const XLSX = await import("xlsx");
  const cabecalho: string[] = [];
  for (const item of itens) for (const k of Object.keys(item.campos)) if (!cabecalho.includes(k)) cabecalho.push(k);
  const aoa = [cabecalho, ...itens.map((item) => cabecalho.map((k) => item.campos[k] ?? ""))];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Corrigidas");
  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new File([bytes], "corrigidas.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
