import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { CartaoModeloPlanilha } from "@/components/CartaoModeloPlanilha";
import { ImportForm } from "./_components/ImportForm";

export default function ImportarAbastecimentosPage() {
  return (
    <div>
      <CabecalhoPagina
        titulo="Importar Abastecimentos em Lote"
        descricao="Para clientes que ainda não têm integração automática com o meio de pagamento (ex: PróFrotas). Outras integrações estão previstas para o futuro."
      />

      <div className="mb-6 card p-4 text-sm text-slate-600 dark:text-slate-300">
        <p className="font-medium text-slate-700 dark:text-slate-300">Colunas do arquivo:</p>
        <p className="mt-1">
          <code>cnpj_cliente</code> (CNPJ do cliente já cadastrado), <code>motorista_nome</code>{" "}
          (nome completo) e <code>motorista_cpf</code> (11 dígitos, com ou sem pontuação) são
          obrigatórias em toda linha. Todas as demais (<code>data_abastecimento</code> — formato
          AAAA-MM-DD HH:MM, <code>veiculo_placa</code>, <code>hodometro</code>,{" "}
          <code>produto</code>, <code>litros</code>, <code>preco_litro</code>,{" "}
          <code>valor_total</code>, <code>posto_nome</code>, <code>posto_municipio</code> e{" "}
          <code>posto_uf</code>) são opcionais.
        </p>
      </div>

      <CartaoModeloPlanilha
        titulo="Comece pelo modelo de planilha de abastecimentos"
        href="/abastecimentos/importar/modelo"
        descricao={
          <>
            Baixe o modelo, preencha uma linha por abastecimento e envie no formulário abaixo. Obrigatórias: <b>CNPJ do cliente</b>, <b>nome</b> e <b>CPF do motorista</b>.
          </>
        }
      />

      <ImportForm />

      <div className="mt-6">
        <Link href="/abastecimentos" className="text-sm text-frota-600 hover:underline">
          ← Voltar para a lista de abastecimentos
        </Link>
      </div>
    </div>
  );
}
