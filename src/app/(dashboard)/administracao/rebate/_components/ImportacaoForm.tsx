"use client";

import { useRef, useState, useTransition } from "react";
import { CorrecaoImportacao } from "@/components/CorrecaoImportacao";
import type { ColunaEditavel } from "@/components/PainelDivergencias";
import { recontar } from "@/lib/reenvioPlanilha";
import type { ResultadoImportacaoRebate } from "../importacaoTipos";

// Formulário único das importações de rebate (metas e preço bomba/líquido).
// Mesmo fluxo das outras importações: envia a planilha, mostra o resultado
// linha a linha e deixa corrigir e reenviar só as linhas com erro.
export function ImportacaoForm({
  acao,
  colunas,
  rotuloBotao,
  rotuloItem,
}: {
  acao: (prev: ResultadoImportacaoRebate | undefined, formData: FormData) => Promise<ResultadoImportacaoRebate>;
  colunas: ColunaEditavel[];
  rotuloBotao: string;
  rotuloItem: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [resultado, setResultado] = useState<ResultadoImportacaoRebate | undefined>(undefined);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      setResultado(await acao(undefined, formData));
    });
  }

  return (
    <div className="space-y-6">
      <form ref={formRef} onSubmit={handleSubmit} className="card space-y-4 p-6">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Arquivo Excel (.xlsx)</label>
          <input type="file" name="arquivo" accept=".xlsx" required className="input" />
        </div>
        <button type="submit" disabled={isPending} className="btn-primary disabled:opacity-50">
          {isPending ? "Importando..." : rotuloBotao}
        </button>
      </form>

      {resultado && "erro" in resultado && <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{resultado.erro}</div>}

      {resultado && "linhas" in resultado && (
        <CorrecaoImportacao
          linhas={resultado.linhas}
          colunas={colunas}
          reenviarArquivo={async (arquivo) => {
            const fd = new FormData();
            fd.set("arquivo", arquivo);
            const r = await acao(undefined, fd);
            return "erro" in r ? r : r.linhas;
          }}
          onAtualizar={(novas) => setResultado({ ...resultado, ...recontar(novas), linhas: novas })}
        />
      )}

      {resultado && "linhas" in resultado && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap gap-4 border-b border-slate-100 p-4 text-sm dark:border-slate-700">
            <span>
              Total processado: <strong>{resultado.total}</strong>
            </span>
            <span className="text-status-ativo">
              Sucesso: <strong>{resultado.sucesso}</strong>
            </span>
            <span className="text-red-600">
              Erros: <strong>{resultado.erros}</strong>
            </span>
          </div>
          <div className="max-h-[480px] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Linha</th>
                  <th className="px-4 py-3">{rotuloItem}</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Detalhe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {resultado.linhas.map((l) => (
                  <tr key={l.linha}>
                    <td className="px-4 py-3">{l.linha}</td>
                    <td className="px-4 py-3">{l.identificacao}</td>
                    <td className="px-4 py-3">
                      <span className={l.status === "ok" ? "badge-ativo" : "badge-inativo"}>{l.status === "ok" ? "OK" : "Erro"}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{l.mensagem}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
