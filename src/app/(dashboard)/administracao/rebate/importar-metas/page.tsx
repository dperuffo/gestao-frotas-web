import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { CartaoModeloPlanilha } from "@/components/CartaoModeloPlanilha";
import { createClient } from "@/lib/supabase/server";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";
import { BotaoVoltar } from "../../../_components/BotaoVoltar";
import { AcessoRestrito } from "../_components/AcessoRestrito";
import { ImportacaoForm } from "../_components/ImportacaoForm";
import { importarMetasRebate } from "./actions";

const COLUNAS = [
  { chave: "cnpj_cliente", rotulo: "CNPJ do cliente", largura: "w-40" },
  { chave: "contrato", rotulo: "Contrato", largura: "w-44" },
  { chave: "periodicidade", rotulo: "Periodicidade", largura: "w-28" },
  { chave: "ano", rotulo: "Ano", largura: "w-20" },
  { chave: "periodo", rotulo: "Período", largura: "w-20" },
  { chave: "meta_litros", rotulo: "Meta (L)", largura: "w-28" },
  { chave: "meta_reais", rotulo: "Meta (R$)", largura: "w-28" },
];

export default async function ImportarMetasRebatePage() {
  const supabase = await createClient();
  if ((await perfilDoUsuarioAtual(supabase)) !== "admin") return <AcessoRestrito />;

  return (
    <div>
      <BotaoVoltar href="/administracao/rebate" />
      <CabecalhoPagina
        titulo="Importar metas de rebate"
        descricao="Cadastre ou atualize várias metas de uma vez. Reenviar a mesma meta substitui o valor."
      />
      <div className="mb-6 card p-4 text-sm text-slate-600 dark:text-slate-300">
        <p>
          <code>cnpj_cliente</code> e <code>contrato</code> (nome igual ao cadastrado) identificam o contrato. <code>periodicidade</code> é
          mensal, trimestral ou anual. <code>periodo</code> é o mês (1 a 12) ou o trimestre (1 a 4), e fica vazio na anual. Preencha{" "}
          <code>meta_litros</code>, <code>meta_reais</code> ou as duas.
        </p>
      </div>
      <CartaoModeloPlanilha
        titulo="Comece pelo modelo de planilha de metas"
        href="/administracao/rebate/importar-metas/modelo"
        descricao={
          <>
            Baixe o modelo, preencha uma linha por meta e envie no formulário abaixo. Obrigatórias: <b>CNPJ do cliente</b>, <b>contrato</b>, <b>periodicidade</b> e <b>ano</b>, mais a meta em litros e/ou em R$.
          </>
        }
      />

      <ImportacaoForm acao={importarMetasRebate} colunas={COLUNAS} rotuloBotao="Importar metas" rotuloItem="Meta" />
    </div>
  );
}
