import { notFound } from "next/navigation";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";
import { BotaoVoltar } from "../../../_components/BotaoVoltar";
import { AcessoRestrito } from "../_components/AcessoRestrito";
import { ContratoForm } from "../_components/ContratoForm";
import { MetasContrato } from "../_components/MetasContrato";
import { ApuracoesContrato } from "../_components/ApuracoesContrato";

export default async function ContratoRebatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const perfil = await perfilDoUsuarioAtual(supabase);
  if (perfil !== "admin") return <AcessoRestrito />;

  const [{ data: contrato }, { data: empresas }, { data: faixas }, { data: metas }, { data: apuracoes }] = await Promise.all([
    supabase.from("rebate_contratos").select("*").eq("id", id).maybeSingle(),
    supabase.from("empresas").select("id, nome").eq("ativo", true).order("nome"),
    supabase.from("rebate_faixas").select("de, ate, percentual, valor_por_litro").eq("contrato_id", id).order("ordem"),
    supabase
      .from("rebate_metas")
      .select("id, periodicidade, ano, periodo, meta_volume, meta_valor")
      .eq("contrato_id", id)
      .order("ano", { ascending: false })
      .order("periodicidade")
      .order("periodo", { ascending: false }),
    supabase
      .from("rebate_apuracoes")
      .select("id, ciclo_inicio, ciclo_fim, volume, valor_base, rebate_calculado, rebate_oficial, status, fatura_ref, origem")
      .eq("contrato_id", id)
      .order("ciclo_inicio", { ascending: false })
      .limit(36),
  ]);

  if (!contrato) notFound();

  // Um cliente inativo não aparece na lista de empresas ativas; garante que o atual continue selecionável.
  const listaEmpresas = empresas ?? [];
  if (!listaEmpresas.some((e) => e.id === contrato.empresa_id)) {
    const { data: atual } = await supabase.from("empresas").select("id, nome").eq("id", contrato.empresa_id).maybeSingle();
    if (atual) listaEmpresas.unshift(atual);
  }

  return (
    <div className="space-y-6">
      <BotaoVoltar href="/administracao/rebate" />
      <CabecalhoPagina titulo={contrato.nome} descricao="Regra do contrato, metas do termômetro e apurações por ciclo." />
      <ContratoForm empresas={listaEmpresas} contrato={contrato} faixasIniciais={faixas ?? []} />
      <MetasContrato contratoId={id} metas={metas ?? []} />
      <ApuracoesContrato contratoId={id} apuracoes={apuracoes ?? []} />
    </div>
  );
}
