import { NextResponse } from "next/server";
import { autenticarRequisicaoApi, marcarUsoChaveApi } from "@/lib/apiAuth";
import { ESCOPO_REBATE_READ } from "@/lib/apiKeys";

// Etapa 2B (06/12/2026) — Saving na veia (preço de bomba x preço pago) por
// mês e produto, para o sistema do cliente. Mesmo escopo "rebate:read" da
// rota /api/integracoes/rebate, e também sempre restrito à empresa da chave.
//
// GET /api/integracoes/saving-veia?inicio=AAAA-MM-DD&fim=AAAA-MM-DD&base_data=transacao|faturamento
// O preço de bomba é o da planilha de preços dos postos carregada pelo
// cliente (válido na data do abastecimento). "litros" - "litros_com_bomba"
// = litros de postos sem preço na planilha, que ficam fora do saving.
export const runtime = "nodejs";

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DIAS = 400;

export async function GET(request: Request) {
  const auth = await autenticarRequisicaoApi(request, ESCOPO_REBATE_READ);
  if (!auth.ok) return NextResponse.json({ erro: auth.erro }, { status: auth.status });
  const { chave, supabase } = auth;

  const url = new URL(request.url);
  const inicio = url.searchParams.get("inicio") ?? "";
  const fim = url.searchParams.get("fim") ?? "";
  const baseData = url.searchParams.get("base_data") ?? "transacao";

  if (!DATA_ISO.test(inicio) || !DATA_ISO.test(fim) || fim < inicio) {
    return NextResponse.json({ erro: 'Informe "inicio" e "fim" no formato AAAA-MM-DD, com fim depois do início.' }, { status: 400 });
  }
  if ((new Date(fim).getTime() - new Date(inicio).getTime()) / 86_400_000 > MAX_DIAS) {
    return NextResponse.json({ erro: `Período máximo de ${MAX_DIAS} dias por consulta.` }, { status: 400 });
  }
  if (baseData !== "transacao" && baseData !== "faturamento") {
    return NextResponse.json({ erro: '"base_data" deve ser "transacao" ou "faturamento".' }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("cliente_saving_veia", {
    p_empresa_id: chave.empresaId,
    p_data_inicio: inicio,
    p_data_fim: fim,
    p_escopo: "empresa",
    p_base_data: baseData,
  });
  if (error) return NextResponse.json({ erro: "Falha ao calcular o saving." }, { status: 500 });

  await marcarUsoChaveApi(supabase, chave.id);

  const linhas = (data ?? []).map((l) => ({
    ...l,
    saving: Number(l.valor_bomba ?? 0) - Number(l.valor_pago_com_bomba ?? 0),
  }));
  return NextResponse.json({ inicio, fim, base_data: baseData, linhas });
}
