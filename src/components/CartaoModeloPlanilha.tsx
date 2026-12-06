import type { ReactNode } from "react";
import { Download, FileSpreadsheet } from "lucide-react";

// 06/12/2026 (pedido do Daniel) — destaque padrão para o download do modelo
// de planilha nas telas de importação. Antes o modelo ficava num botão
// discreto no cabeçalho ou num link no meio do texto, e o usuário não via.
// Fica logo antes do formulário de envio, com a mesma cara em todas as telas.
export function CartaoModeloPlanilha({
  titulo,
  descricao,
  href,
  rotuloBotao = "Baixar modelo (.xlsx)",
}: {
  titulo: string;
  descricao: ReactNode;
  href: string;
  rotuloBotao?: string;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 rounded-xl border-2 border-emerald-300 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-700 dark:bg-emerald-950/40">
      <div className="flex items-start gap-3">
        <FileSpreadsheet className="mt-0.5 h-8 w-8 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden />
        <div>
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{titulo}</p>
          <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">{descricao}</div>
        </div>
      </div>
      <a href={href} download className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-sm">
        <Download className="h-4 w-4" aria-hidden />
        {rotuloBotao}
      </a>
    </div>
  );
}
