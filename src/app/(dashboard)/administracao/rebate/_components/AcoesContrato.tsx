"use client";

import { useTransition } from "react";
import { alternarStatusContratoAcao, excluirContratoAcao } from "../actions";

export function AcoesContrato({ id, ativo }: { id: string; ativo: boolean }) {
  const [isPending, startTransition] = useTransition();

  function alternar() {
    startTransition(async () => {
      const r = await alternarStatusContratoAcao(id, !ativo);
      if (r?.erro) alert(r.erro);
    });
  }

  function excluir() {
    if (!confirm("Excluir este contrato, com faixas, metas e apurações? Não pode ser desfeito.")) return;
    startTransition(async () => {
      const r = await excluirContratoAcao(id);
      if (r?.erro) alert(r.erro);
    });
  }

  return (
    <div className="flex items-center gap-3">
      <button type="button" onClick={alternar} disabled={isPending} className="text-xs font-medium text-slate-600 hover:underline disabled:opacity-50 dark:text-slate-300">
        {ativo ? "Inativar" : "Ativar"}
      </button>
      <button type="button" onClick={excluir} disabled={isPending} className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50">
        Excluir
      </button>
    </div>
  );
}
