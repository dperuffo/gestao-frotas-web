import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";
import { BotaoVoltar } from "../../../_components/BotaoVoltar";
import { AcessoRestrito } from "../_components/AcessoRestrito";
import { ContratoForm } from "../_components/ContratoForm";

export default async function NovoContratoRebatePage() {
  const supabase = await createClient();
  const perfil = await perfilDoUsuarioAtual(supabase);
  if (perfil !== "admin") return <AcessoRestrito />;

  const { data: empresas } = await supabase.from("empresas").select("id, nome").eq("ativo", true).order("nome");

  return (
    <div>
      <BotaoVoltar href="/administracao/rebate" />
      <CabecalhoPagina titulo="Novo contrato de rebate" descricao="Depois de salvar, você cadastra as metas e acompanha as apurações." />
      <ContratoForm empresas={empresas ?? []} />
    </div>
  );
}
