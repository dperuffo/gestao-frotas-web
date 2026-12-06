// Tipos compartilhados das importações de rebate. Ficam fora dos arquivos
// "use server" porque esses arquivos só podem exportar funções assíncronas.
export type LinhaResultadoRebate = {
  linha: number;
  identificacao: string;
  status: "ok" | "erro";
  mensagem: string;
  campos?: Record<string, string>;
};

export type ResultadoImportacaoRebate =
  | { erro: string }
  | { total: number; sucesso: number; erros: number; linhas: LinhaResultadoRebate[] };
