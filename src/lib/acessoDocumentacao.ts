import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Documentação técnica (Arquitetura FNI e Documentação funcional/APIs) servida
// em /documentacao/*. Mesmas exigências do dashboard, mais uma:
//  1) senha: o middleware já manda visitante anônimo para /login; aqui
//     conferimos de novo (defesa em profundidade, a rota não depende só dele);
//  2) MFA: fator TOTP verificado e sessão em aal2 (regra idêntica ao layout do
//     dashboard) — senão vai para /mfa-setup;
//  3) perfil: a Arquitetura e a Documentação funcional completa descrevem
//     arquitetura interna, RPCs, rotas e achados de segurança, então só o time
//     interno (admin) lê. Desde 06/12/2026 existe a DOCUMENTAÇÃO DE USO
//     (/documentacao/uso), um recorte sem o conteúdo interno gerado por
//     scripts/sincronizar-documentacao.mjs, liberada também para cliente e
//     posto (PERFIS_DOCUMENTACAO_USO). Outro perfil recebe 403.
export const CABECALHOS_DOCUMENTACAO = {
  "Content-Type": "text/html; charset=utf-8",
  // Conteúdo restrito: nunca em cache compartilhado nem em buscadores.
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
} as const;

const PAGINA_ACESSO_RESTRITO = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Acesso restrito — FNI</title>
<style>body{font:16px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:#0f1b33;color:#e6edf7;display:grid;place-items:center;min-height:100vh;margin:0}
.c{background:#17274a;border-radius:12px;padding:28px 32px;max-width:440px}h1{margin:0 0 8px;font-size:20px}a{color:#7fc3ff}</style></head>
<body><div class="c"><h1>Acesso restrito</h1><p>Esta documentação é exclusiva do time interno da FNI (perfil administrador).</p><p><a href="/dashboard">Voltar ao painel</a></p></div></body></html>`;

const PAGINA_ACESSO_RESTRITO_USO = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Acesso restrito — FNI</title>
<style>body{font:16px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;background:#0f1b33;color:#e6edf7;display:grid;place-items:center;min-height:100vh;margin:0}
.c{background:#17274a;border-radius:12px;padding:28px 32px;max-width:440px}h1{margin:0 0 8px;font-size:20px}a{color:#7fc3ff}</style></head>
<body><div class="c"><h1>Acesso restrito</h1><p>A documentação de uso é para clientes e postos da FNI. O seu perfil não tem acesso a ela.</p><p><a href="/dashboard">Voltar ao painel</a></p></div></body></html>`;

export const PERFIS_DOCUMENTACAO_USO = ["admin", "gestor_frota", "analista", "posto", "colaborador", "caixa"] as const;

// Perfil do usuário logado, depois de exigir login e MFA (lança o redirect
// para /login ou /mfa-setup quando falta algum dos dois).
export async function perfilComLoginEMfa(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: aal }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);
  const temFatorVerificado = factors?.totp?.some((f) => f.status === "verified") ?? false;
  const precisaSubirNivel = aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";
  if (!temFatorVerificado || precisaSubirNivel) redirect("/mfa-setup");

  const { data: perfil } = await supabase.rpc("perfil_usuario_atual");
  return (perfil as string | null) ?? null;
}

// Devolve null quando o usuário pode ver o conteúdo; senão, a Response de
// bloqueio (ou lança o redirect para login/MFA, tratado pelo Next).
// Padrão: só admin (Arquitetura e Documentação funcional completa).
export async function bloquearSeNaoAutorizado(perfisPermitidos: readonly string[] = ["admin"]): Promise<Response | null> {
  const perfil = await perfilComLoginEMfa();
  if (!perfil || !perfisPermitidos.includes(perfil)) {
    const pagina = perfisPermitidos.length > 1 ? PAGINA_ACESSO_RESTRITO_USO : PAGINA_ACESSO_RESTRITO;
    return new Response(pagina, { status: 403, headers: CABECALHOS_DOCUMENTACAO });
  }
  return null;
}
