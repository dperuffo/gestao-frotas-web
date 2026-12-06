"use client";

import { useState, useTransition } from "react";
import { revisarHodometroAcao } from "../actions";

// Botões "Valor correto" / "Suspeito" com observação opcional.
export function RevisaoHodometro({ id }: { id: number }) {
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const salvar = (revisao: "valor_correto" | "suspeito") => {
    setErro(null);
    iniciar(async () => {
      const r = await revisarHodometroAcao(id, revisao, obs);
      if (!r.ok) setErro(r.erro ?? "Erro ao salvar.");
    });
  };

  return (
    <div className="space-y-1">
      <input
        value={obs}
        onChange={(e) => setObs(e.target.value)}
        placeholder="Observação (opcional)"
        maxLength={500}
        className="input w-full text-xs"
        aria-label="Observação da revisão"
      />
      <div className="flex gap-1">
        <button type="button" disabled={pendente} onClick={() => salvar("valor_correto")} className="btn-secondary px-2 py-1 text-xs">
          Valor correto
        </button>
        <button
          type="button"
          disabled={pendente}
          onClick={() => salvar("suspeito")}
          className="rounded-lg bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
        >
          Suspeito
        </button>
      </div>
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  );
}
