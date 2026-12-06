import Link from "next/link";
import { CabecalhoPagina } from "@/components/CabecalhoPagina";
import { CartaoModeloPlanilha } from "@/components/CartaoModeloPlanilha";
import { createClient } from "@/lib/supabase/server";
import { ImportForm } from "./_components/ImportForm";
import { BotaoExcluirPiso } from "./_components/BotaoExcluirPiso";
import { TabelaPisoAntt } from "../../_components/TabelaPisoAntt";
import { perfilDoUsuarioAtual } from "@/lib/dadosUsuarioCache";

// Fase P0.5 (plano FNI_Plano_Implementacao_P0.md) — piso mínimo de frete
// (Res. ANTT 5.867/2020). Tabela NACIONAL (não é por tenant, ver migração
// fase_p0_5_pisos_antt) — tela exclusiva do time interno (perfil admin),
// mesmo padrão de /administracao/central-conteudo. O simulador de /cotacoes
// usa esses valores pra alertar quando o frete proposto fica abaixo do piso.
export default async function PisosAnttPage() {
  const supabase = await createClient();
  const perfil = await perfilDoUsuarioAtual(supabase);

  if (perfil !== "admin") {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Acesso restrito</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Esta tela é exclusiva do time interno (perfil administrador).
        </p>
      </div>
    );
  }

  const { data: pisos } = await supabase
    .from("pisos_antt")
    .select("id, tipo_carga, numero_eixos, coeficiente_deslocamento, coeficiente_carga_descarga, vigencia_inicio")
    .order("tipo_carga", { ascending: true })
    .order("numero_eixos", { ascending: true });

  return (
    <div>
      <CabecalhoPagina
        titulo="Piso Mínimo ANTT"
        descricao="Res. ANTT 5.867/2020 — piso = distância (km) × coeficiente de deslocamento + coeficiente de carga/descarga, por tipo de carga e nº de eixos."
      />

      <CartaoModeloPlanilha
        titulo="Comece pelo modelo de planilha do piso ANTT"
        href="/administracao/pisos-antt/modelo"
        descricao={
          <>
            Baixe o modelo, preencha uma linha por tipo de carga e número de eixos e envie no formulário abaixo.
          </>
        }
      />

      <div className="mb-6">
        <ImportForm />
      </div>

      <TabelaPisoAntt pisos={pisos ?? []} acoes={(p) => <BotaoExcluirPiso id={p.id} />} />

      <div className="mt-2">
        <Link href="/cotacoes" className="text-sm text-frota-600 hover:underline">
          ← Ir para Cotações
        </Link>
      </div>
    </div>
  );
}
