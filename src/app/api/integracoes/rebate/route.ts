import { NextResponse } from "next/server";
import { autenticarRequisicaoApi, marcarUsoChaveApi } from "@/lib/apiAuth";
import { ESCOPO_REBATE_READ } from "@/lib/apiKeys";
import { resumoRegra } from "@/lib/rebate";

// Etapa 2B (06/12/2026) — API de leitura do rebate para o sistema do cliente
// (ERP, BI). Autenticação por chave própria (Authorization: Bearer <chave>,
// escopo "rebate:read"). A chave pertence a UMA empresa: a resposta é sempre
// dessa empresa, nunca do grupo, e o cliente não escolhe outra.
//
// GET /api/integracoes/rebate?data_ref=AAAA-MM-DD
//   contratos   — regra de cada contrato ativo
//   termometro  — ciclo, mês, trimestre e ano com meta, quanto falta e projeção
//   apuracoes   — últimos 12 ciclos apurados (calculado x oficial)
export const runtime = "nodejs";

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const auth = await autenticarRequisicaoApi(request, ESCOPO_REBATE_READ);
  if (!auth.ok) return NextResponse.json({ erro: auth.erro }, { status: auth.status });
  const { chave, supabase } = auth;

  const url = new URL(request.url);
  const dataRef = url.searchParams.get("data_ref") ?? new Date().toISOString().slice(0, 10);
  if (!DATA_ISO.test(dataRef) || Number.isNaN(new Date(dataRef).getTime())) {
    return NextResponse.json({ erro: '"data_ref" precisa estar no formato AAAA-MM-DD.' }, { status: 400 });
  }

  const { data: contratos, error: erroContratos } = await supabase
    .from("rebate_contratos")
    .select("id, nome, tipo, base, percentual, valor_por_litro, ciclo_tipo, vigencia_inicio, vigencia_fim, provedor, posto_cnpj, produtos")
    .eq("empresa_id", chave.empresaId)
    .eq("status", "ativo")
    .order("nome");
  if (erroContratos) return NextResponse.json({ erro: "Falha ao consultar os contratos." }, { status: 500 });

  const ids = (contratos ?? []).map((c) => c.id);

  const [termometro, apuracoes] = await Promise.all([
    supabase.rpc("cliente_rebate_termometro", { p_empresa_id: chave.empresaId, p_data_ref: dataRef, p_escopo: "empresa" }),
    ids.length > 0
      ? supabase
          .from("rebate_apuracoes")
          .select("contrato_id, ciclo_inicio, ciclo_fim, volume, valor_base, rebate_calculado, rebate_oficial, status, fatura_ref")
          .in("contrato_id", ids)
          .order("ciclo_inicio", { ascending: false })
          .limit(12 * ids.length)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (termometro.error || apuracoes.error) {
    return NextResponse.json({ erro: "Falha ao calcular o rebate." }, { status: 500 });
  }

  await marcarUsoChaveApi(supabase, chave.id);

  return NextResponse.json({
    data_ref: dataRef,
    contratos: (contratos ?? []).map((c) => ({ ...c, regra: resumoRegra(c) })),
    termometro: termometro.data ?? [],
    apuracoes: apuracoes.data ?? [],
  });
}
