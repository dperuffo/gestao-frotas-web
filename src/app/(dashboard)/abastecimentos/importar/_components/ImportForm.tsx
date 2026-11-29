"use client";

import { useRef, useState, useTransition } from "react";
import { importarAbastecimentos, type ResultadoImportacao } from "../actions";
import { CorrecaoImportacao } from "@/components/CorrecaoImportacao";
import { recontar } from "@/lib/reenvioPlanilha";

// Colunas da planilha que o usuário pode corrigir na tela (as demais seguem junto no reenvio).
const COLUNAS = [
  { chave: "cnpj_cliente", rotulo: "CNPJ do cliente", largura: "w-40" },
  { chave: "veiculo_placa", rotulo: "Placa", largura: "w-24" },
  { chave: "motorista_nome", rotulo: "Motorista", largura: "w-40" },
  { chave: "motorista_cpf", rotulo: "CPF do motorista", largura: "w-32" },
  { chave: "data_abastecimento", rotulo: "Data", largura: "w-36", placeholder: "AAAA-MM-DD HH:MM" },
  { chave: "produto", rotulo: "Produto", largura: "w-28" },
  { chave: "litros", rotulo: "Litros", largura: "w-20" },
  { chave: "preco_litro", rotulo: "R$/L", largura: "w-20" },
  { chave: "valor_total", rotulo: "Total", largura: "w-24" },
  { chave: "hodometro", rotulo: "Hodômetro", largura: "w-24" },
];

export function ImportForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [resultado, setResultado] = useState<ResultadoImportacao | undefined>(undefined);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const resposta = await importarAbastecimentos(undefined, formData);
      setResultado(resposta);
    });
  }

  return (
    <div className="space-y-6">
      <form ref={formRef} onSubmit={handleSubmit} className="card space-y-4 p-6">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Arquivo Excel (.xlsx)</label>
          <input type="file" name="arquivo" accept=".xlsx" required className="input" />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Baixe o modelo acima, preencha uma linha por abastecimento e envie o arquivo aqui.
          </p>
        </div>
        <button type="submit" disabled={isPending} className="btn-primary disabled:opacity-50">
          {isPending ? "Importando..." : "Importar abastecimentos"}
        </button>
      </form>

      {resultado && "erro" in resultado && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{resultado.erro}</div>
      )}

      {resultado && "linhas" in resultado && (
        <CorrecaoImportacao
          linhas={resultado.linhas}
          colunas={COLUNAS}
          reenviarArquivo={async (arquivo) => {
            const fd = new FormData();
            fd.set("arquivo", arquivo);
            const r = await importarAbastecimentos(undefined, fd);
            return "erro" in r ? r : r.linhas;
          }}
          onAtualizar={(novas) => setResultado({ ...resultado, ...recontar(novas), linhas: novas })}
        />
      )}

      {resultado && "linhas" in resultado && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap gap-4 border-b border-slate-100 dark:border-slate-700 p-4 text-sm">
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
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Linha</th>
                <th className="px-4 py-3">Placa</th>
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
                    <span className={l.status === "ok" ? "badge-ativo" : "badge-inativo"}>
                      {l.status === "ok" ? "OK" : "Erro"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{l.mensagem}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
