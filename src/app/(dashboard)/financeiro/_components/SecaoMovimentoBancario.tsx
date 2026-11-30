import Link from "next/link";
import { ArrowDownCircle, ArrowUpCircle, Landmark, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatarMoeda } from "@/lib/financeiro";
import { IndicadorColorido } from "@/components/IndicadorColorido";

const LOTE = 1000;

// Movimento bancário do mês no Painel Financeiro do cliente: resume o extrato
// importado em Conciliação Bancária (entradas, saídas, saldo do período e o
// quanto ainda falta conciliar). Lançamentos "ignorados" (transferências entre
// contas próprias, tarifas já cobertas etc.) ficam fora das somas.
export async function SecaoMovimentoBancario({
  empresaId,
  inicioISO,
  fimISO,
}: {
  empresaId: string;
  inicioISO: string;
  fimISO: string;
}) {
  const supabase = await createClient();

  const linhas: { valor: number; status: string }[] = [];
  for (let offset = 0; ; offset += LOTE) {
    const { data } = await supabase
      .from("extrato_bancario_lancamentos")
      .select("valor, status")
      .eq("empresa_id", empresaId)
      .gte("data", inicioISO)
      .lte("data", fimISO)
      .order("data", { ascending: true })
      .range(offset, offset + LOTE - 1);
    const lote = (data ?? []).map((l) => ({ valor: Number(l.valor), status: String(l.status) }));
    linhas.push(...lote);
    if (lote.length < LOTE) break;
  }

  const validas = linhas.filter((l) => l.status !== "ignorado");
  const entradas = validas.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidas = validas.filter((l) => l.valor < 0).reduce((s, l) => s + Math.abs(l.valor), 0);
  const saldo = entradas - saidas;
  const pendentes = validas.filter((l) => l.status === "pendente");
  const valorPendente = pendentes.reduce((s, l) => s + Math.abs(l.valor), 0);
  const conciliados = validas.filter((l) => l.status === "conciliado").length;
  const pctConciliado = validas.length > 0 ? Math.round((conciliados / validas.length) * 100) : 0;

  return (
    <div className="mb-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Movimento bancário do mês</h2>
        <Link href={`/conciliacao-bancaria?empresa=${empresaId}`} className="text-xs text-frota-600 hover:underline">
          Abrir Conciliação Bancária →
        </Link>
      </div>

      {validas.length === 0 ? (
        <p className="card p-4 text-sm text-slate-500 dark:text-slate-400">
          Nenhum lançamento de extrato neste mês{linhas.length > 0 ? " (os importados foram marcados como ignorados)" : ""}.
          Importe o extrato em Conciliação Bancária para acompanhar entradas e saídas aqui.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <IndicadorColorido cor="green" icon={ArrowDownCircle} label="Entradas no extrato" valor={formatarMoeda(entradas)} />
          <IndicadorColorido cor="red" icon={ArrowUpCircle} label="Saídas no extrato" valor={formatarMoeda(saidas)} />
          <IndicadorColorido
            cor={saldo >= 0 ? "sky" : "red"}
            icon={Landmark}
            label={`Saldo do período · ${pctConciliado}% conciliado`}
            valor={formatarMoeda(saldo)}
          />
          <IndicadorColorido
            cor={pendentes.length > 0 ? "amber" : "green"}
            icon={Clock}
            label={`A conciliar (${pendentes.length})`}
            valor={formatarMoeda(valorPendente)}
          />
        </div>
      )}
    </div>
  );
}
