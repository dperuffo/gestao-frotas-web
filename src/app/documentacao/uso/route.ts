import { HTML } from "@/app/_docs/uso";
import { bloquearSeNaoAutorizado, CABECALHOS_DOCUMENTACAO, PERFIS_DOCUMENTACAO_USO } from "@/lib/acessoDocumentacao";

// Documentação de uso (06/12/2026): recorte da Documentação funcional SEM o
// conteúdo interno (rotas internas, RPCs, rotinas, segurança, pendências),
// gerado por scripts/sincronizar-documentacao.mjs. Login + MFA (aal2) e
// perfil de cliente ou posto (ou admin) — ver src/lib/acessoDocumentacao.ts.
export const dynamic = "force-dynamic";

export async function GET() {
  const bloqueio = await bloquearSeNaoAutorizado(PERFIS_DOCUMENTACAO_USO);
  if (bloqueio) return bloqueio;
  return new Response(HTML, { headers: CABECALHOS_DOCUMENTACAO });
}
