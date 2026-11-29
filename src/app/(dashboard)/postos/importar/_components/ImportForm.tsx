"use client";

import { useState, useTransition } from "react";
import type { ResultadoImportacaoPostosGf } from "@/app/api/postos/importar/route";
import type { Divergencia } from "@/lib/divergenciasImportacao";
import { PainelDivergencias } from "@/components/PainelDivergencias";

type EmpresaOpcao = { id: string; nome: string };
type Resultado = Extract<ResultadoImportacaoPostosGf, { sucesso: number }>;

const COLUNAS = [{ chave: "cnpj", rotulo: "CNPJ", placeholder: "somente números", largura: "w-48" }];

export function ImportForm({ empresas }: { empresas: EmpresaOpcao[] }) {
  const [resultado, setResultado] = useState<ResultadoImportacaoPostosGf | undefined>(undefined);
  const [isPending, startTransition] = useTransition();
  const [versao, setVersao] = useState(0); // reinicia a edição dos painéis a cada resposta
  const [reenviando, setReenviando] = useState(false);
  const [empresaId, setEmpresaId] = useState("");

  // Fase corrige-bloqueio-cloudflare-waf — antes chamava a Server Action
  // direto; agora manda um POST comum (fetch + FormData) pra rota de API,
  // porque o protocolo de Server Actions bate na regra do WAF gerenciado da
  // Cloudflare (CVE-2025-55183) mesmo o app já estando corrigido, e o plano
  // gratuito não deixa criar exceção pra liberar só essa rota.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setEmpresaId(String(formData.get("empresa_id") ?? ""));
    startTransition(async () => {
      const resposta = await fetch("/api/postos/importar", { method: "POST", body: formData }).then((r) => r.json());
      setResultado(resposta);
      setVersao((v) => v + 1);
    });
  }

  // Reenvia só as linhas corrigidas na tela (JSON), de um dos dois grupos editáveis:
  // "erros" (CNPJ vazio) ou "conflitos" (CNPJ de outro cliente — pode ser erro de digitação).
  async function reenviar(grupo: "erros" | "conflitos", itens: Divergencia[]) {
    if (!resultado || !("sucesso" in resultado)) return;
    setReenviando(true);
    try {
      const resposta: ResultadoImportacaoPostosGf = await fetch("/api/postos/importar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresa_id: empresaId, itens }),
      }).then((r) => r.json());
      if ("erro" in resposta) {
        alert(resposta.erro);
        return;
      }
      // O reenvio devolve, no MESMO formato, o que ainda falhou dentre as linhas enviadas — que podem
      // voltar como erro (CNPJ vazio) ou como conflito (CNPJ de outro cliente).
      const restoErros = grupo === "erros" ? [] : resultado.divergencias;
      const restoConflitos = grupo === "conflitos" ? [] : resultado.conflitos;
      const divergencias = [...restoErros, ...resposta.divergencias];
      const conflitos = [...restoConflitos, ...resposta.conflitos];
      setResultado({
        ...resultado,
        sucesso: resultado.sucesso + resposta.sucesso,
        erros: divergencias.length + resultado.divergenciasOcultas,
        conflitantes: conflitos.length + resultado.conflitosOcultos,
        divergencias,
        conflitos,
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
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Cliente</label>
          <select name="empresa_id" required defaultValue="" className="input">
            <option value="" disabled>
              Selecione o cliente dono desta rede...
            </option>
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Arquivo postos_gf.xlsx
          </label>
          <input type="file" name="arquivo" accept=".xlsx" required className="input" />
        </div>
        <button type="submit" disabled={isPending} className="btn-primary disabled:opacity-50">
          {isPending ? "Importando..." : "Importar postos"}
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
              {ok.conflitantes > 0 && (
                <span className="text-amber-700">
                  Já pertencem a outro cliente (não importados): <strong>{ok.conflitantes}</strong>
                </span>
              )}
              {ok.duplicadas > 0 && (
                <span className="text-amber-700">
                  CNPJ repetido na planilha (só a última linha valeu): <strong>{ok.duplicadas}</strong>
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              São três coisas diferentes: <strong>erros</strong> (linha sem CNPJ), <strong>conflitos</strong> (o CNPJ já está na rede de outro
              cliente e não pode ser reatribuído por importação) e <strong>repetidas</strong> (mesmo CNPJ duas vezes na planilha — não é
              erro). Erros e conflitos podem ser corrigidos abaixo; se um conflito não for engano de digitação, ajuste o dono do posto
              manualmente.
            </p>
          </div>

          <PainelDivergencias
            key={`erros-${versao}`}
            titulo="Linhas com erro"
            colunas={COLUNAS}
            divergencias={ok.divergencias}
            repetidas={ok.repetidas}
            ocultas={ok.divergenciasOcultas}
            reenviando={reenviando}
            onReenviar={(itens) => reenviar("erros", itens)}
          />

          <PainelDivergencias
            key={`conflitos-${versao}`}
            titulo="CNPJ que já pertence a outro cliente"
            descricao="Se o CNPJ foi digitado errado, corrija e reenvie. Se está certo, o posto já está na rede de outro cliente e não será importado."
            colunas={COLUNAS}
            divergencias={ok.conflitos}
            ocultas={ok.conflitosOcultos}
            reenviando={reenviando}
            onReenviar={(itens) => reenviar("conflitos", itens)}
            corBloco="amber"
          />
        </>
      )}
    </div>
  );
}
