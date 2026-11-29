"use client";

import { useState, useTransition } from "react";
import type { ResultadoImportacaoPrecos } from "@/app/api/postos/importar-precos/route";
import type { Divergencia } from "@/lib/divergenciasImportacao";
import { PainelDivergencias } from "@/components/PainelDivergencias";

type Resultado = Extract<ResultadoImportacaoPrecos, { sucesso: number }>;

const COLUNAS = [
  { chave: "cnpj", rotulo: "CNPJ", placeholder: "somente números", largura: "w-44" },
  { chave: "combustivel", rotulo: "Combustível", largura: "w-36" },
  { chave: "preco", rotulo: "Preço (R$)", placeholder: "ex.: 5,89", largura: "w-24" },
  { chave: "dataVigencia", rotulo: "Data de vigência", placeholder: "dd/mm/aaaa", largura: "w-32" },
];

export function ImportForm() {
  const [resultado, setResultado] = useState<ResultadoImportacaoPrecos | undefined>(undefined);
  const [versao, setVersao] = useState(0); // reinicia a edição do painel a cada resposta
  const [isPending, startTransition] = useTransition();
  const [reenviando, setReenviando] = useState(false);

  // Fase corrige-bloqueio-cloudflare-waf — antes chamava a Server Action
  // direto; agora manda um POST comum (fetch + FormData) pra rota de API,
  // porque o protocolo de Server Actions bate na regra do WAF gerenciado da
  // Cloudflare (CVE-2025-55183) mesmo o app já estando corrigido, e o plano
  // gratuito não deixa criar exceção pra liberar só essa rota.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const resposta = await fetch("/api/postos/importar-precos", { method: "POST", body: formData }).then((r) => r.json());
      setResultado(resposta);
      setVersao((v) => v + 1);
    });
  }

  // Reenvia só as linhas corrigidas na tela (JSON). A resposta traz o que ainda não passou.
  async function reenviar(itens: Divergencia[]) {
    if (!resultado || !("sucesso" in resultado)) return;
    setReenviando(true);
    try {
      const resposta: ResultadoImportacaoPrecos = await fetch("/api/postos/importar-precos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itens }),
      }).then((r) => r.json());
      if ("erro" in resposta) {
        setResultado({ ...resultado, divergencias: itens }); // mantém a edição
        alert(resposta.erro);
        return;
      }
      setResultado({
        ...resultado,
        sucesso: resultado.sucesso + resposta.sucesso,
        // erros = o que ainda falha nas reenviadas + os que nem couberam na lista
        erros: resposta.erros + resultado.divergenciasOcultas,
        divergencias: resposta.divergencias,
        repetidas: [...resultado.repetidas, ...resposta.repetidas],
        duplicadas: resultado.duplicadas + resposta.duplicadas,
      });
      setVersao((v) => v + 1);
    } finally {
      setReenviando(false);
    }
  }

  const ok: Resultado | null = resultado && "sucesso" in resultado ? resultado : null;

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="card space-y-4 p-6">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Arquivo preco_posto.xlsx
          </label>
          <input type="file" name="arquivo" accept=".xlsx" required className="input" />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Planilha grande (~14 mil linhas) — a importação pode levar alguns instantes.
          </p>
        </div>
        <button type="submit" disabled={isPending} className="btn-primary disabled:opacity-50">
          {isPending ? "Importando..." : "Importar preços"}
        </button>
      </form>

      {resultado && "erro" in resultado && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{resultado.erro}</div>
      )}

      {ok && (
        <>
          <div className="card p-4 text-sm">
            <div className="flex flex-wrap gap-4">
              <span>
                Total processado: <strong>{ok.total}</strong>
              </span>
              <span className="text-status-ativo">
                Sucesso: <strong>{ok.sucesso}</strong>
              </span>
              <span className="text-red-600">
                Erros: <strong>{ok.erros}</strong>
              </span>
              {ok.duplicadas > 0 && (
                <span className="text-amber-700">
                  Repetidas na planilha (só a última valeu): <strong>{ok.duplicadas}</strong>
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Erros são linhas que não puderam ser importadas (dado ausente ou inválido) e podem ser corrigidas abaixo. Repetidas não são
              erro: a mesma posto + combustível + data apareceu mais de uma vez e só a última linha foi usada.
            </p>
          </div>

          <PainelDivergencias
            key={versao}
            titulo="Linhas com erro"
            colunas={COLUNAS}
            divergencias={ok.divergencias}
            repetidas={ok.repetidas}
            ocultas={ok.divergenciasOcultas}
            reenviando={reenviando}
            onReenviar={reenviar}
          />
        </>
      )}
    </div>
  );
}
