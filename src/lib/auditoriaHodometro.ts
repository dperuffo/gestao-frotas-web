// Etapa 3 (06/12/2026) — auditoria de hodômetro por foto.
// O app do motorista fotografa o painel no início do abastecimento PDV; o OCR
// sugere um valor e o motorista confirma ou corrige. A foto e a leitura ficam
// guardadas, e o banco (cliente_auditoria_hodometro) classifica cada
// abastecimento. Aqui ficam só os rótulos e as contas da tela, para testar
// sem banco.

export type ClassificacaoHodometro = "divergente" | "sem_foto" | "ilegivel" | "confere";
export type RevisaoHodometro = "valor_correto" | "suspeito";

export type LinhaAuditoriaHodometro = {
  id: number;
  data_abastecimento: string;
  placa: string | null;
  motorista_nome: string | null;
  posto_nome: string | null;
  litros: number | null;
  hodometro_digitado: number;
  hodometro_ocr: number | null;
  ocr_confianca: number | null;
  diferenca_km: number | null;
  hodometro_anterior: number | null;
  km_rodados: number | null;
  km_por_litro: number | null;
  classificacao: string;
  foto_path: string | null;
  revisao: string | null;
  revisao_obs: string | null;
  revisado_por: string | null;
  revisado_em: string | null;
  tolerancia_km: number;
};

export const ROTULO_CLASSIFICACAO: Record<ClassificacaoHodometro, string> = {
  divergente: "Foto diferente do digitado",
  sem_foto: "Sem foto",
  ilegivel: "Foto ilegível",
  confere: "Confere",
};

export const EXPLICACAO_CLASSIFICACAO: Record<ClassificacaoHodometro, string> = {
  divergente: "A leitura da foto e o valor digitado pelo motorista diferem além da tolerância.",
  sem_foto: "O motorista digitou o hodômetro sem fotografar o painel.",
  ilegivel: "Há foto, mas a leitura automática não encontrou o número. Confira a foto.",
  confere: "A leitura da foto bate com o valor digitado.",
};

export const ROTULO_REVISAO: Record<RevisaoHodometro, string> = {
  valor_correto: "Valor correto",
  suspeito: "Suspeito",
};

export const ORDEM_CLASSIFICACAO: ClassificacaoHodometro[] = ["divergente", "sem_foto", "ilegivel", "confere"];

export function ehClassificacao(v: string | null | undefined): v is ClassificacaoHodometro {
  return v === "divergente" || v === "sem_foto" || v === "ilegivel" || v === "confere";
}

// Sinais extras que não dependem da foto: hodômetro que voltou em relação ao
// abastecimento anterior da placa, ou km/l muito fora do razoável.
export type SinalKm = "km_negativo" | "km_por_litro_alto" | null;

export function sinalKm(l: Pick<LinhaAuditoriaHodometro, "km_rodados" | "km_por_litro">, kmPorLitroMaximo = 30): SinalKm {
  if (l.km_rodados !== null && l.km_rodados < 0) return "km_negativo";
  if (l.km_por_litro !== null && l.km_por_litro > kmPorLitroMaximo) return "km_por_litro_alto";
  return null;
}

export const ROTULO_SINAL_KM: Record<Exclude<SinalKm, null>, string> = {
  km_negativo: "Hodômetro menor que o do abastecimento anterior",
  km_por_litro_alto: "Km por litro acima do razoável",
};

export type ResumoAuditoria = {
  total: number;
  porClassificacao: Record<ClassificacaoHodometro, number>;
  pctComFoto: number | null;
  pctConfere: number | null; // entre os que têm leitura da foto
  pendentesRevisao: number; // divergentes, ilegíveis e com sinal de km ainda sem revisão
};

export function precisaRevisao(l: LinhaAuditoriaHodometro): boolean {
  if (l.revisao) return false;
  return l.classificacao === "divergente" || l.classificacao === "ilegivel" || sinalKm(l) !== null;
}

export function resumirAuditoria(linhas: LinhaAuditoriaHodometro[]): ResumoAuditoria {
  const porClassificacao: Record<ClassificacaoHodometro, number> = { divergente: 0, sem_foto: 0, ilegivel: 0, confere: 0 };
  let pendentesRevisao = 0;
  for (const l of linhas) {
    if (ehClassificacao(l.classificacao)) porClassificacao[l.classificacao] += 1;
    if (precisaRevisao(l)) pendentesRevisao += 1;
  }
  const total = linhas.length;
  const comFoto = total - porClassificacao.sem_foto;
  const comLeitura = porClassificacao.confere + porClassificacao.divergente;
  return {
    total,
    porClassificacao,
    pctComFoto: total > 0 ? (comFoto / total) * 100 : null,
    pctConfere: comLeitura > 0 ? (porClassificacao.confere / comLeitura) * 100 : null,
    pendentesRevisao,
  };
}

// Lista na ordem de atenção: o que precisa de revisão primeiro, depois por data.
export function ordenarParaRevisao(linhas: LinhaAuditoriaHodometro[]): LinhaAuditoriaHodometro[] {
  const peso = (l: LinhaAuditoriaHodometro) => {
    if (!precisaRevisao(l)) return 9;
    const i = ehClassificacao(l.classificacao) ? ORDEM_CLASSIFICACAO.indexOf(l.classificacao) : 8;
    return sinalKm(l) !== null ? Math.min(i, 1) : i;
  };
  return [...linhas].sort((a, b) => peso(a) - peso(b) || b.data_abastecimento.localeCompare(a.data_abastecimento));
}

export function formatarKm(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} km`;
}
