"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { atualizarContratoAcao, criarContratoAcao } from "../actions";
import {
  CICLOS_REBATE,
  ROTULO_BASE_REBATE,
  ROTULO_CICLO_REBATE,
  ROTULO_TIPO_REBATE,
  TIPOS_REBATE,
  BASES_REBATE,
} from "@/lib/rebate";

export type ContratoEdicao = {
  id: string;
  empresa_id: string;
  nome: string;
  provedor: string | null;
  posto_cnpj: string | null;
  produtos: string[] | null;
  tipo: string;
  base: string;
  percentual: number | null;
  valor_por_litro: number | null;
  ciclo_tipo: string;
  vigencia_inicio: string;
  vigencia_fim: string | null;
  status: string;
  observacoes: string | null;
};

type FaixaTela = { de: string; ate: string; percentual: string; valor_por_litro: string };

const rotulo = "mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300";

export function ContratoForm({
  empresas,
  contrato,
  faixasIniciais = [],
}: {
  empresas: { id: string; nome: string }[];
  contrato?: ContratoEdicao;
  faixasIniciais?: { de: number; ate: number | null; percentual: number | null; valor_por_litro: number | null }[];
}) {
  const router = useRouter();
  const [erro, setErro] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();
  const [tipo, setTipo] = useState(contrato?.tipo ?? "valor_litro");
  const [faixas, setFaixas] = useState<FaixaTela[]>(
    faixasIniciais.length > 0
      ? faixasIniciais.map((f) => ({
          de: String(f.de),
          ate: f.ate === null ? "" : String(f.ate),
          percentual: f.percentual === null ? "" : String(f.percentual),
          valor_por_litro: f.valor_por_litro === null ? "" : String(f.valor_por_litro),
        }))
      : [{ de: "0", ate: "", percentual: "", valor_por_litro: "" }]
  );

  function mudarFaixa(i: number, campo: keyof FaixaTela, valor: string) {
    setFaixas((atual) => atual.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)));
  }

  function adicionarFaixa() {
    // A nova faixa já começa onde a última termina (o que o banco espera).
    setFaixas((atual) => [...atual, { de: atual[atual.length - 1]?.ate ?? "", ate: "", percentual: "", valor_por_litro: "" }]);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(undefined);
    const formData = new FormData(e.currentTarget);
    formData.set("faixas_json", JSON.stringify(faixas));
    startTransition(async () => {
      const resultado = contrato
        ? await atualizarContratoAcao(contrato.id, undefined, formData)
        : await criarContratoAcao(undefined, formData);
      if (resultado?.erro) {
        setErro(resultado.erro);
        return;
      }
      router.push(resultado?.id ? `/administracao/rebate/${resultado.id}` : "/administracao/rebate");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card space-y-6 p-6">
      {erro && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={rotulo}>
            Cliente <span className="text-red-500">*</span>
          </label>
          <select name="empresa_id" required defaultValue={contrato?.empresa_id ?? ""} className="input">
            <option value="" disabled>
              Escolha o cliente
            </option>
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo}>
            Nome do contrato <span className="text-red-500">*</span>
          </label>
          <input name="nome" required defaultValue={contrato?.nome} placeholder="Ex.: Rebate Diesel 2027" className="input" />
        </div>
        <div>
          <label className={rotulo}>
            Tipo de rebate <span className="text-red-500">*</span>
          </label>
          <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className="input">
            {TIPOS_REBATE.map((t) => (
              <option key={t} value={t}>
                {ROTULO_TIPO_REBATE[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo}>Base de cálculo</label>
          <select name="base" defaultValue={contrato?.base ?? "volume"} className="input">
            {BASES_REBATE.map((b) => (
              <option key={b} value={b}>
                {ROTULO_BASE_REBATE[b]}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">No escalonado, define se as faixas são em litros ou em R$.</p>
        </div>
        {tipo === "percentual" && (
          <div>
            <label className={rotulo}>
              Percentual (%) <span className="text-red-500">*</span>
            </label>
            <input name="percentual" inputMode="decimal" defaultValue={contrato?.percentual ?? ""} placeholder="Ex.: 1,5" className="input" />
          </div>
        )}
        {tipo === "valor_litro" && (
          <div>
            <label className={rotulo}>
              R$ por litro <span className="text-red-500">*</span>
            </label>
            <input name="valor_por_litro" inputMode="decimal" defaultValue={contrato?.valor_por_litro ?? ""} placeholder="Ex.: 0,03" className="input" />
          </div>
        )}
        <div>
          <label className={rotulo}>Ciclo de apuração</label>
          <select name="ciclo_tipo" defaultValue={contrato?.ciclo_tipo ?? "mensal"} className="input">
            {CICLOS_REBATE.map((c) => (
              <option key={c} value={c}>
                {ROTULO_CICLO_REBATE[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo}>
            Início da vigência <span className="text-red-500">*</span>
          </label>
          <input type="date" name="vigencia_inicio" required defaultValue={contrato?.vigencia_inicio} className="input" />
        </div>
        <div>
          <label className={rotulo}>Fim da vigência</label>
          <input type="date" name="vigencia_fim" defaultValue={contrato?.vigencia_fim ?? ""} className="input" />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Deixe vazio para contrato sem data de término.</p>
        </div>
        <div>
          <label className={rotulo}>Status</label>
          <select name="status" defaultValue={contrato?.status ?? "ativo"} className="input">
            <option value="ativo">Ativo</option>
            <option value="inativo">Inativo</option>
          </select>
        </div>
      </div>

      <fieldset className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
        <legend className="px-1 text-sm font-semibold text-slate-700 dark:text-slate-300">Escopo (opcional)</legend>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Vazio = vale para o cliente inteiro. Preencha para limitar o rebate a um provedor, a um posto e/ou a produtos.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className={rotulo}>Provedor</label>
            <input name="provedor" defaultValue={contrato?.provedor ?? ""} placeholder="Ex.: profrotas" className="input" />
          </div>
          <div>
            <label className={rotulo}>CNPJ do posto</label>
            <input name="posto_cnpj" defaultValue={contrato?.posto_cnpj ?? ""} placeholder="Só números" className="input" />
          </div>
          <div>
            <label className={rotulo}>Produtos</label>
            <input name="produtos" defaultValue={(contrato?.produtos ?? []).join(", ")} placeholder="Ex.: DIESEL S10, ARLA" className="input" />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Separe por vírgula, com o nome igual ao do abastecimento.</p>
          </div>
        </div>
      </fieldset>

      {tipo === "escalonado" && (
        <fieldset className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
          <legend className="px-1 text-sm font-semibold text-slate-700 dark:text-slate-300">Faixas do escalonado</legend>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Começa em 0, cada faixa começa onde a anterior termina, e a última pode ficar sem fim. Em cada faixa, informe % ou R$/litro.
          </p>
          <div className="space-y-2">
            {faixas.map((f, i) => (
              <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-5">
                <div>
                  <label className="text-xs text-slate-500">De</label>
                  <input value={f.de} onChange={(e) => mudarFaixa(i, "de", e.target.value)} inputMode="decimal" className="input" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">Até (vazio = sem fim)</label>
                  <input value={f.ate} onChange={(e) => mudarFaixa(i, "ate", e.target.value)} inputMode="decimal" className="input" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">%</label>
                  <input value={f.percentual} onChange={(e) => mudarFaixa(i, "percentual", e.target.value)} inputMode="decimal" className="input" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">R$/litro</label>
                  <input value={f.valor_por_litro} onChange={(e) => mudarFaixa(i, "valor_por_litro", e.target.value)} inputMode="decimal" className="input" />
                </div>
                <button
                  type="button"
                  onClick={() => setFaixas((atual) => atual.filter((_, j) => j !== i))}
                  disabled={faixas.length === 1}
                  className="pb-2 text-left text-xs font-medium text-red-600 hover:underline disabled:opacity-40"
                >
                  Remover
                </button>
              </div>
            ))}
          </div>
          <button type="button" onClick={adicionarFaixa} className="btn-secondary mt-3 text-sm">
            + Adicionar faixa
          </button>
        </fieldset>
      )}

      <div>
        <label className={rotulo}>Observações</label>
        <textarea name="observacoes" rows={3} defaultValue={contrato?.observacoes ?? ""} className="input" />
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={isPending} className="btn-primary">
          {isPending ? "Salvando..." : contrato ? "Salvar alterações" : "Cadastrar contrato"}
        </button>
      </div>
    </form>
  );
}
