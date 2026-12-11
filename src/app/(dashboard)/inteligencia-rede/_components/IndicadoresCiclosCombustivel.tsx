import { Droplet, Flame, Scale, Wallet, Truck, ArrowLeftRight, Sparkles, Fuel } from "lucide-react";
import { IndicadorColorido } from "@/components/IndicadorColorido";
import { calcularIndicadoresCiclos, type ItemPrecoRede, type MediaFamilia } from "@/lib/indicadoresCiclos";

function moeda3(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function milhoes(v: number) {
  return `R$ ${(v / 1e6).toFixed(1)}M`.replace(".", ",");
}

function subVsAnp(m: MediaFamilia): string {
  if (m.preco == null) return "Sem dados de preço";
  if (m.deltaPct == null) return `${m.postos.toLocaleString("pt-BR")} postos · sem referência ANP`;
  return `${m.deltaPct > 0 ? "+" : ""}${m.deltaPct.toFixed(1)}% vs ANP · ${m.postos.toLocaleString("pt-BR")} postos`;
}

// Indicadores por família de combustível, para a "Visão Geral da Rede":
// Ciclo Otto (gasolina, etanol, GNV) e família Diesel (S-10, S-500).
export function IndicadoresCiclosCombustivel({ itens }: { itens: ItemPrecoRede[] }) {
  const k = calcularIndicadoresCiclos(itens);
  const paridade = k.paridadeEtanolGasolina;

  return (
    <div className="mt-4 space-y-4">
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Ciclo Otto · gasolina, etanol e GNV
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <IndicadorColorido cor="sky" icon={Fuel} label="Gasolina média GF" valor={k.gasolina.preco != null ? moeda3(k.gasolina.preco) : "—"} sub={subVsAnp(k.gasolina)} />
          <IndicadorColorido cor="green" icon={Droplet} label="Etanol médio GF" valor={k.etanol.preco != null ? moeda3(k.etanol.preco) : "—"} sub={subVsAnp(k.etanol)} />
          <IndicadorColorido
            cor={paridade == null ? "violet" : paridade <= 70 ? "green" : "amber"}
            icon={Scale}
            label="Paridade etanol/gasolina"
            valor={paridade != null ? `${paridade.toFixed(1).replace(".", ",")}%` : "—"}
            sub={paridade == null ? "Sem dados" : paridade <= 70 ? "Etanol compensa (≤ 70%)" : "Gasolina compensa (> 70%)"}
          />
          <IndicadorColorido cor="violet" icon={Flame} label="GNV médio GF" valor={k.gnv.preco != null ? moeda3(k.gnv.preco) : "—"} sub={subVsAnp(k.gnv)} />
          <IndicadorColorido
            cor="green"
            icon={Wallet}
            label="Saving potencial Otto/ano"
            valor={k.savingOttoAno != null ? milhoes(k.savingOttoAno) : "—"}
            sub="base: 100 L/sem × postos"
          />
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Família Diesel · S-10 e S-500
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <IndicadorColorido cor="amber" icon={Truck} label="Diesel S-10 médio GF" valor={k.dieselS10.preco != null ? moeda3(k.dieselS10.preco) : "—"} sub={subVsAnp(k.dieselS10)} />
          <IndicadorColorido cor="amber" icon={Truck} label="Diesel S-500 médio GF" valor={k.dieselS500.preco != null ? moeda3(k.dieselS500.preco) : "—"} sub={subVsAnp(k.dieselS500)} />
          <IndicadorColorido
            cor="violet"
            icon={ArrowLeftRight}
            label="Spread S-10 vs S-500"
            valor={k.spreadS10S500 != null ? moeda3(k.spreadS10S500) : "—"}
            sub="R$/L a mais pelo S-10"
          />
          <IndicadorColorido
            cor="sky"
            icon={Sparkles}
            label="Prêmio do aditivado"
            valor={k.premioAditivadoDiesel != null ? moeda3(k.premioAditivadoDiesel) : "—"}
            sub="R$/L aditivado vs comum"
          />
          <IndicadorColorido
            cor="green"
            icon={Wallet}
            label="Saving potencial Diesel/ano"
            valor={k.savingDieselAno != null ? milhoes(k.savingDieselAno) : "—"}
            sub="base: 100 L/sem × postos"
          />
        </div>
      </div>
    </div>
  );
}
