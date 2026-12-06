import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { CartaoModeloPlanilha } from "@/components/CartaoModeloPlanilha";
import { createClient } from "@/lib/supabase/server";
import { ImportForm } from "./_components/ImportForm";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";

export default async function ImportarUsuariosPage() {
  const supabase = await createClient();

  // Achado real de segurança (26/07/2026) — mesma guarda de ../page.tsx e
  // ../novo/page.tsx (a Server Action importarUsuarios já rejeita a
  // escrita; isto aqui só evita mostrar o formulário de importação em
  // lote pra quem nem deveria estar nesta tela).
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

  return (
    <div>
      <CabecalhoPagina
        titulo="Importar Usuários em Lote"
        descricao="Envie uma planilha Excel (.xlsx) para cadastrar vários usuários de uma vez. Cada linha vira um convite por e-mail, igual ao cadastro individual."
      />

      <div className="mb-6 card p-4 text-sm text-slate-600 dark:text-slate-300">
        <p className="font-medium text-slate-700 dark:text-slate-300">Colunas do arquivo:</p>
        <p className="mt-1">
          <code>nome</code>, <code>email</code> e <code>perfil</code> ({" "}
          admin, gestor_frota, analista ou posto) e <code>cnpj_cliente</code> (CNPJ do
          cliente já cadastrado) são obrigatórias. <code>cpf</code>, <code>telefone</code> e{" "}
          <code>segmento</code> (Frota ou Revenda) são opcionais.
        </p>
      </div>

      <CartaoModeloPlanilha
        titulo="Comece pelo modelo de planilha de usuários"
        href="/usuarios/importar/modelo"
        descricao={
          <>
            Baixe o modelo, preencha uma linha por usuário e envie no formulário abaixo. Obrigatórias: <b>nome</b>, <b>e-mail</b>, <b>perfil</b> e <b>CNPJ do cliente</b>.
          </>
        }
      />

      <ImportForm />

      <div className="mt-6">
        <Link href="/usuarios" className="text-sm text-frota-600 hover:underline">
          ← Voltar para a lista de usuários
        </Link>
      </div>
    </div>
  );
}
