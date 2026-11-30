import type { createClient } from "@/lib/supabase/server";
import { visaoDoAssistente, type VisaoAssistente } from "@/lib/assistentePosto";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Descobre se o Assistente deve falar com um posto revendedor ou com um gestor de frota:
// perfil "posto" ou empresa selecionada de segmento "Revenda". Devolve também nome e CNPJ da
// empresa (o prompt do posto filtra os dados pelo CNPJ). RLS aplica: o usuário só lê as suas.
export async function resolverVisaoAssistente(
  supabase: Pick<Supabase, "from">,
  empresaId: string | null | undefined,
  perfil: string | null | undefined
): Promise<{ visao: VisaoAssistente; empresaNome: string | null; empresaCnpj: string | null }> {
  if (!empresaId) return { visao: visaoDoAssistente(perfil, null), empresaNome: null, empresaCnpj: null };
  const { data } = await supabase.from("empresas").select("nome, cnpj, segmento").eq("id", empresaId).maybeSingle();
  return {
    visao: visaoDoAssistente(perfil, data?.segmento ?? null),
    empresaNome: data?.nome ?? null,
    empresaCnpj: data?.cnpj ?? null,
  };
}
