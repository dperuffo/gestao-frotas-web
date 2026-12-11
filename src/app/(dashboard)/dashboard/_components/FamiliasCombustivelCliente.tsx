import { Droplet, Flame, Fuel, Scale, Truck, Wallet, Sparkles, TrendingUp } from "lucide-react";
import { IndicadorColorido } from "@/components/IndicadorColorido";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { rpcCacheado } from "@/lib/rpcCacheado";
import { calcularFamilias, type LinhaFamilia, type ResumoFamilia } from "@/lib/familiasCombustivel";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const moeda3 = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 3, maximumFractionDigits: 3 });
const num0 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
const sinal = (v: number | null, suf = "%") => (v == null ? null : `${v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}${suf}`);

function rotuloMes(iso: string) {
  const [a, m] = iso.split("-");
  const nomes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${nomes[Number(m) - 1]}/${a}`;
}

function subAnp(d: number | null) {
  const s = sinal(d);
  return s ? `${s} vs ANP` : "sem referência ANP";
}
function corDelta(d: number | null): "green" | "amber" | "sky" {
  return d == null ? "sky" : d <= 0 ? "green" : "amber";
}
function subMes(f: ResumoFamilia) {
  const s = sinal(f.litrosMesAnteriorPct);
  return s ? `${s} litros vs mês anterior` : "sem mês anterior";
}

// Painel do CLIENTE: famílias Otto e Diesel do mês selecionado, escopo da empresa/grupo escolhido.
export function FamiliasCombustivelCliente({ linhas, mesSel, mesAnt, semCard = false }: { linhas: LinhaFamilia[]; mesSel: string; mesAnt: string; semCard?: boolean }) {
  const k = calcularFamilias(linhas, mesSel, mesAnt);
  const { otto, diesel } = k;
  if (otto.litros === 0 && diesel.litros === 0) return null;
  const par = k.paridadeEtanolGasolina;

  return (
    <div className={semCard ? "mt-4 space-y-5 border-t border-slate-200 pt-4 dark:border-slate-700" : "card space-y-5 p-4"}>
      <div>
        <h2 className="text-base font-semibold">Famílias de combustível</h2>
        <p className="text-xs text-slate-500">Seus abastecimentos em {rotuloMes(mesSel)} · preços médios ponderados por litro.</p>
      </div>

      {otto.litros > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Ciclo Otto · gasolina, etanol e GNV</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <IndicadorColorido cor="sky" icon={Fuel} label="Litros Otto" valor={`${num0(otto.litros)} L`} sub={`${moeda(otto.gasto)} · ${subMes(otto)}`} />
            <IndicadorColorido cor={corDelta(otto.deltaAnpPct)} icon={TrendingUp} label="Preço médio pago" valor={otto.precoMedio != null ? moeda3(otto.precoMedio) : "—"} sub={subAnp(otto.deltaAnpPct)} />
            <IndicadorColorido cor={par == null ? "violet" : par <= 70 ? "green" : "amber"} icon={Scale} label="Paridade etanol/gasolina" valor={par != null ? `${par.toFixed(1).replace(".", ",")}%` : "—"} sub={par == null ? "Sem dados" : par <= 70 ? "Etanol compensa (≤ 70%)" : "Gasolina compensa (> 70%)"} />
            <IndicadorColorido cor="green" icon={Wallet} label="Economia vs ANP" valor={otto.savingVsAnp >= 0 ? moeda(otto.savingVsAnp) : `-${moeda(-otto.savingVsAnp)}`} sub={`${otto.veiculos} veículos`} />
            {otto.subs.gasolina && <IndicadorColorido cor="sky" icon={Fuel} label="Gasolina" valor={otto.subs.gasolina.precoMedio != null ? moeda3(otto.subs.gasolina.precoMedio) : "—"} sub={`${num0(otto.subs.gasolina.litros)} L · ${subAnp(otto.subs.gasolina.deltaAnpPct)}`} />}
            {otto.subs.etanol && <IndicadorColorido cor="green" icon={Droplet} label="Etanol" valor={otto.subs.etanol.precoMedio != null ? moeda3(otto.subs.etanol.precoMedio) : "—"} sub={`${num0(otto.subs.etanol.litros)} L · ${subAnp(otto.subs.etanol.deltaAnpPct)}`} />}
            {otto.subs.gnv && <IndicadorColorido cor="violet" icon={Flame} label="GNV" valor={otto.subs.gnv.precoMedio != null ? moeda3(otto.subs.gnv.precoMedio) : "—"} sub={`${num0(otto.subs.gnv.litros)} m³ · ${subAnp(otto.subs.gnv.deltaAnpPct)}`} />}
            <IndicadorColorido cor="sky" icon={Sparkles} label="Aditivado / premium" valor={otto.aditivadoPct != null ? `${otto.aditivadoPct.toFixed(0)}% dos litros` : "—"} sub={otto.shareLitrosPct != null ? `Otto = ${otto.shareLitrosPct.toFixed(0)}% do volume` : ""} />
          </div>
        </div>
      )}

      {diesel.litros > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Família Diesel · S-10 e S-500</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <IndicadorColorido cor="amber" icon={Truck} label="Litros Diesel" valor={`${num0(diesel.litros)} L`} sub={`${moeda(diesel.gasto)} · ${subMes(diesel)}`} />
            <IndicadorColorido cor={corDelta(diesel.deltaAnpPct)} icon={TrendingUp} label="Preço médio pago" valor={diesel.precoMedio != null ? moeda3(diesel.precoMedio) : "—"} sub={subAnp(diesel.deltaAnpPct)} />
            <IndicadorColorido cor="violet" icon={Scale} label="Spread S-10 vs S-500" valor={k.spreadS10S500 != null ? moeda3(k.spreadS10S500) : "—"} sub="R$/L a mais pelo S-10" />
            <IndicadorColorido cor="green" icon={Wallet} label="Economia vs ANP" valor={diesel.savingVsAnp >= 0 ? moeda(diesel.savingVsAnp) : `-${moeda(-diesel.savingVsAnp)}`} sub={`${diesel.veiculos} veículos`} />
            {diesel.subs.diesel_s10 && <IndicadorColorido cor="amber" icon={Truck} label="Diesel S-10" valor={diesel.subs.diesel_s10.precoMedio != null ? moeda3(diesel.subs.diesel_s10.precoMedio) : "—"} sub={`${num0(diesel.subs.diesel_s10.litros)} L · ${subAnp(diesel.subs.diesel_s10.deltaAnpPct)}`} />}
            {diesel.subs.diesel_s500 && <IndicadorColorido cor="amber" icon={Truck} label="Diesel S-500" valor={diesel.subs.diesel_s500.precoMedio != null ? moeda3(diesel.subs.diesel_s500.precoMedio) : "—"} sub={`${num0(diesel.subs.diesel_s500.litros)} L · ${subAnp(diesel.subs.diesel_s500.deltaAnpPct)}`} />}
            <IndicadorColorido cor="sky" icon={Sparkles} label="Aditivado" valor={diesel.aditivadoPct != null ? `${diesel.aditivadoPct.toFixed(0)}% dos litros` : "—"} sub={diesel.shareLitrosPct != null ? `Diesel = ${diesel.shareLitrosPct.toFixed(0)}% do volume` : ""} />
          </div>
        </div>
      )}
    </div>
  );
}

// Server component: busca os dados (mês selecionado + anterior) e renderiza.

export async function FamiliasCombustivelClienteServidor({
  supabase, usuarioId, empresaId, escopo = "empresa", indAno, indMes, semCard = false,
}: {
  supabase: SupabaseClient<Database>; usuarioId: string; empresaId: string; escopo?: "empresa" | "grupo";
  // Sem indAno/indMes: usa o mês MAIS RECENTE com abastecimento (últimos 3 meses).
  indAno?: number; indMes?: number; semCard?: boolean;
}) {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hoje = new Date();
  const auto = indAno == null || indMes == null;
  const ano = auto ? hoje.getFullYear() : indAno!;
  const mes = auto ? hoje.getMonth() + 1 : indMes!; // 1-based
  const ini = new Date(ano, mes - (auto ? 3 : 2), 1);
  const fim = new Date(ano, mes, 0);
  const { data } = await rpcCacheado(supabase, usuarioId, "cliente_familias_combustivel", {
    p_empresa_id: empresaId, p_escopo: escopo, p_data_inicio: iso(ini), p_data_fim: iso(fim),
  });
  const linhas = (data ?? []) as unknown as LinhaFamilia[];
  let mesSel = iso(new Date(ano, mes - 1, 1));
  if (auto) {
    const meses = Array.from(new Set(linhas.map((l) => l.mes))).sort();
    if (meses.length === 0) return null;
    mesSel = meses[meses.length - 1];
  }
  const [a, m] = mesSel.split("-").map(Number);
  return <FamiliasCombustivelCliente linhas={linhas} mesSel={mesSel} mesAnt={iso(new Date(a, m - 2, 1))} semCard={semCard} />;
}
