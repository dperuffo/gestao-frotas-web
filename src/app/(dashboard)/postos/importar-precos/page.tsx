import Link from "next/link";
import { Download, FileSpreadsheet } from "lucide-react";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { ImportForm } from "./_components/ImportForm";

export default function ImportarPrecosPage() {
  return (
    <div>
      <CabecalhoPagina
        titulo="Importar Preços (preco_posto.xlsx)"
        descricao='Atualiza o histórico de preços por posto e combustível a partir da planilha recorrente da integração Pró-Frotas (aba "Preços") — pensado para reenvio periódico.'
      />

      <div className="mb-6 card p-4 text-sm text-slate-600 dark:text-slate-300">
        <p className="font-medium text-slate-700 dark:text-slate-300">Sobre esta importação:</p>
        <p className="mt-1">
          Envie o arquivo como exportado (aba &quot;Preços&quot;). O CNPJ do posto é casado
          automaticamente com o cliente dono dele, quando já existir em Postos Revendedores. A
          data de referência usa a &quot;Data de Vigência&quot; e, se estiver vazia (&quot;-&quot;),
          cai para a &quot;Data de Atualização&quot;.
        </p>
        <p className="mt-2">
          Usuário de cliente: só são atualizados preços de postos que já fazem parte da sua rede
          negociada — CNPJs fora dela são ignorados (não criam posto novo nem alteram preço de
          outra empresa).
        </p>
      </div>

      {/* 06/12/2026 (pedido do Daniel): o modelo padrão ficava escondido num
          link no meio do texto. Agora tem um quadro próprio com botão de
          download, antes do formulário de envio. */}
      <div className="mb-6 flex flex-col gap-4 rounded-xl border-2 border-emerald-300 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-700 dark:bg-emerald-950/40">
        <div className="flex items-start gap-3">
          <FileSpreadsheet className="mt-0.5 h-8 w-8 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden />
          <div>
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Não usa a integração Pró-Frotas? Use o modelo padrão de planilha
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Baixe o modelo, preencha com os preços do seu sistema e envie no formulário abaixo. As colunas
              são lidas pelo nome do cabeçalho; <b>CNPJ</b>, <b>Combustível</b>, <b>Preço</b> e <b>Data de
              Vigência</b> são obrigatórias.
            </p>
          </div>
        </div>
        <a
          href="/postos/importar-precos/modelo-padrao"
          download
          className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap text-sm"
        >
          <Download className="h-4 w-4" aria-hidden />
          Baixar modelo padrão (.xlsx)
        </a>
      </div>

      <ImportForm />

      <div className="mt-6">
        <Link href="/postos" className="text-sm text-frota-600 hover:underline">
          ← Voltar para a lista de postos
        </Link>
      </div>
    </div>
  );
}
