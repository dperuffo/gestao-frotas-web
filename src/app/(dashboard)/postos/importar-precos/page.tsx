import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { CartaoModeloPlanilha } from "@/components/CartaoModeloPlanilha";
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

      <CartaoModeloPlanilha
        titulo="Não usa a integração Pró-Frotas? Use o modelo padrão de planilha"
        href="/postos/importar-precos/modelo-padrao"
        rotuloBotao="Baixar modelo padrão (.xlsx)"
        descricao={
          <>
            Baixe o modelo, preencha com os preços do seu sistema e envie no formulário abaixo. As colunas são lidas pelo nome do
            cabeçalho; <b>CNPJ</b>, <b>Combustível</b>, <b>Preço</b> e <b>Data de Vigência</b> são obrigatórias.
          </>
        }
      />

      <ImportForm />

      <div className="mt-6">
        <Link href="/postos" className="text-sm text-frota-600 hover:underline">
          ← Voltar para a lista de postos
        </Link>
      </div>
    </div>
  );
}
