import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { CartaoModeloPlanilha } from "@/components/CartaoModeloPlanilha";
import { ImportForm } from "./_components/ImportForm";

export default function ImportarCentrosCustoPage() {
  return (
    <div>
      <CabecalhoPagina
        titulo="Importar Centros de Custo em Lote"
        descricao="Envie uma planilha Excel (.xlsx) para cadastrar vários centros de custo de uma vez."
      />

      <div className="mb-6 card p-4 text-sm text-slate-600 dark:text-slate-300">
        <p className="font-medium text-slate-700 dark:text-slate-300">Colunas do arquivo:</p>
        <p className="mt-1">
          <code>nome</code> e <code>cnpj_cliente</code> (CNPJ do cliente já cadastrado) são
          obrigatórias. <code>codigo</code>, <code>responsavel</code> e <code>descricao</code> são
          opcionais.
        </p>
      </div>

      <CartaoModeloPlanilha
        titulo="Comece pelo modelo de planilha de centros de custo"
        href="/centros-custo/importar/modelo"
        descricao={
          <>
            Baixe o modelo, preencha uma linha por centro de custo e envie no formulário abaixo. Obrigatórias: <b>nome</b> e <b>CNPJ do cliente</b>.
          </>
        }
      />

      <ImportForm />

      <div className="mt-6">
        <Link href="/centros-custo" className="text-sm text-frota-600 hover:underline">
          ← Voltar para a lista de centros de custo
        </Link>
      </div>
    </div>
  );
}
