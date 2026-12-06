import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { createClient } from "@/lib/supabase/server";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";
import { ROTULO_CICLO_REBATE, resumoRegra } from "@/lib/rebate";
import { formatarDataBr } from "@/lib/utils";
import { AcessoRestrito } from "./_components/AcessoRestrito";
import { AcoesContrato } from "./_components/AcoesContrato";

// Etapa 2B (06/12/2026) — contratos de rebate por cliente. Só o time FNI
// cadastra; o gestor do cliente vê o resultado no termômetro (Etapa 2C).
export default async function RebatePage() {
  const supabase = await createClient();
  const perfil = await perfilDoUsuarioAtual(supabase);
  if (perfil !== "admin") return <AcessoRestrito />;

  const { data: contratos } = await supabase
    .from("rebate_contratos")
    .select("id, nome, tipo, percentual, valor_por_litro, ciclo_tipo, vigencia_inicio, vigencia_fim, status, provedor, posto_cnpj, produtos, empresas(nome)")
    .order("status")
    .order("nome");

  const lista = contratos ?? [];

  return (
    <div>
      <CabecalhoPagina
        titulo="Contratos de Rebate"
        descricao="Regras de rebate por cliente, metas e apuração por ciclo. Exclusivo do time FNI."
        acoes={
          <div className="flex flex-wrap gap-2">
            <Link href="/administracao/rebate/importar-metas" className="btn-secondary text-sm">
              Importar metas
            </Link>
            <Link href="/administracao/rebate/importar-precos" className="btn-secondary text-sm">
              Importar preço bomba/líquido
            </Link>
            <Link href="/administracao/rebate/novo" className="btn-primary text-sm">
              + Novo contrato
            </Link>
          </div>
        }
      />

      <div className="card overflow-x-auto p-6">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Contrato</th>
              <th className="px-4 py-3">Regra</th>
              <th className="px-4 py-3">Ciclo</th>
              <th className="px-4 py-3">Escopo</th>
              <th className="px-4 py-3">Vigência</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
            {lista.map((c) => {
              const empresa = Array.isArray(c.empresas) ? c.empresas[0] : c.empresas;
              const escopo = [c.provedor, c.posto_cnpj ? `posto ${c.posto_cnpj}` : null, (c.produtos ?? []).join(", ") || null]
                .filter(Boolean)
                .join(" · ");
              return (
                <tr key={c.id}>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{empresa?.nome ?? "—"}</td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{c.nome}</td>
                  <td className="px-4 py-3">{resumoRegra(c)}</td>
                  <td className="px-4 py-3 text-slate-500">{ROTULO_CICLO_REBATE[c.ciclo_tipo as keyof typeof ROTULO_CICLO_REBATE] ?? c.ciclo_tipo}</td>
                  <td className="px-4 py-3 text-slate-500">{escopo || "Cliente inteiro"}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                    {formatarDataBr(c.vigencia_inicio)} a {c.vigencia_fim ? formatarDataBr(c.vigencia_fim) : "sem fim"}
                  </td>
                  <td className="px-4 py-3">
                    <span className={c.status === "ativo" ? "badge-ativo" : "badge-inativo"}>{c.status === "ativo" ? "Ativo" : "Inativo"}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Link href={`/administracao/rebate/${c.id}`} className="text-xs font-medium text-frota-600 hover:underline">
                        Abrir
                      </Link>
                      <AcoesContrato id={c.id} ativo={c.status === "ativo"} />
                    </div>
                  </td>
                </tr>
              );
            })}
            {lista.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Nenhum contrato de rebate cadastrado ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
