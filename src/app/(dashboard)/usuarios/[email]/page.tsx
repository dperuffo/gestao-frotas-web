import { notFound } from "next/navigation";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { UsuarioForm } from "../_components/UsuarioForm";
import { BotaoVoltar } from "../../_components/BotaoVoltar";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";

export default async function EditarUsuarioPage({
  params,
}: {
  params: Promise<{ email: string }>;
}) {
  const { email: emailCodificado } = await params;
  const email = decodeURIComponent(emailCodificado);
  const supabase = await createClient();

  // Achado real (26/07/2026) — este era o 404 reportado pelo Daniel: um
  // perfil não-admin/analista conseguia CRIAR outro usuário (Server Action
  // usava cliente admin, sem checar quem chamava — já corrigido em
  // ../actions.ts), mas a RLS de SELECT em usuarios_app só deixa
  // admin/analista verem outros usuários — então o redirect pós-criação
  // caía aqui, a query abaixo voltava vazia, e `notFound()` virava uma
  // página 404 sem explicação nenhuma. Guarda explícita aqui pra mostrar o
  // motivo de verdade em vez de um 404 misterioso.
  const perfilAtual = await perfilDoUsuarioAtual(supabase);
  if (perfilAtual !== "admin") {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Acesso restrito</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Esta tela é exclusiva do time interno (perfil administrador).
        </p>
      </div>
    );
  }

  const { data: usuario } = await supabase.from("usuarios_app").select("*").eq("email", email).single();
  if (!usuario) notFound();

  const { data: vinculo } = await supabase
    .from("usuarios_empresas")
    .select("empresa_id, escopo")
    .eq("user_email", email)
    .limit(1)
    .maybeSingle();

  return (
    <div>
      <BotaoVoltar href="/usuarios" />
      <CabecalhoPagina titulo={`Editar Usuário — ${usuario.nome}`} />
      <UsuarioForm usuario={usuario} empresas={[]} empresaAtualId={vinculo?.empresa_id} escopoAtual={vinculo?.escopo} />
    </div>
  );
}
