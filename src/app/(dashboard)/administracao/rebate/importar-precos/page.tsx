import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";
import { BotaoVoltar } from "../../../_components/BotaoVoltar";
import { AcessoRestrito } from "../_components/AcessoRestrito";
import { ImportacaoForm } from "../_components/ImportacaoForm";
import { importarPrecosAbastecimento } from "./actions";

const COLUNAS = [
  { chave: "provedor", rotulo: "Provedor", largura: "w-32" },
  { chave: "abastecimento", rotulo: "Abastecimento", largura: "w-36" },
  { chave: "preco_bomba", rotulo: "Bomba (R$/L)", largura: "w-28" },
  { chave: "preco_liquido", rotulo: "Líquido (R$/L)", largura: "w-28" },
  { chave: "desconto_origem", rotulo: "Origem do desconto", largura: "w-32" },
];

export default async function ImportarPrecosAbastecimentoPage() {
  const supabase = await createClient();
  if ((await perfilDoUsuarioAtual(supabase)) !== "admin") return <AcessoRestrito />;

  return (
    <div>
      <BotaoVoltar href="/administracao/rebate" />
      <CabecalhoPagina
        titulo="Importar preço de bomba e líquido"
        descricao="Troca o preço estimado pelo preço real de cada abastecimento no Saving na veia."
        acoes={
          <Link href="/administracao/rebate/importar-precos/modelo" className="btn-secondary">
            Baixar modelo (Excel)
          </Link>
        }
      />
      <div className="mb-6 card p-4 text-sm text-slate-600 dark:text-slate-300">
        <p>
          <code>provedor</code> e <code>abastecimento</code> (id ou código de autorização) são obrigatórios. Preencha <code>preco_bomba</code>,{" "}
          <code>preco_liquido</code> ou os dois. Sem preço líquido, vale o preço por litro que já veio no abastecimento. Reenviar o mesmo
          abastecimento substitui o valor anterior.
        </p>
      </div>
      <ImportacaoForm acao={importarPrecosAbastecimento} colunas={COLUNAS} rotuloBotao="Importar preços" rotuloItem="Abastecimento" />
    </div>
  );
}
