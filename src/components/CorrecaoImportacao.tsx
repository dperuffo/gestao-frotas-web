"use client";

import { useMemo, useState } from "react";
import { PainelDivergencias, type ColunaEditavel } from "@/components/PainelDivergencias";
import type { Divergencia } from "@/lib/divergenciasImportacao";
import { dividirErros, mesclarReenvio, planilhaDeDivergencias, type LinhaBase } from "@/lib/reenvioPlanilha";

// Bloco único usado pelas telas de importação por planilha: mostra as linhas com erro e as de
// duplicidade em grupos separados, deixa editar e reenvia só essas linhas pela MESMA importação.
export function CorrecaoImportacao<T extends LinhaBase>({
  linhas,
  colunas,
  reenviarArquivo,
  onAtualizar,
}: {
  linhas: T[];
  colunas: ColunaEditavel[];
  // Roda a importação normal sobre a mini-planilha e devolve as linhas de resultado.
  reenviarArquivo: (arquivo: File) => Promise<T[] | { erro: string }>;
  onAtualizar: (linhas: T[]) => void;
}) {
  const [reenviando, setReenviando] = useState(false);
  const [versao, setVersao] = useState(0);
  const { erros, duplicadas } = useMemo(() => dividirErros(linhas), [linhas]);

  async function reenviar(itens: Divergencia[]) {
    if (itens.length === 0) return;
    setReenviando(true);
    try {
      const arquivo = await planilhaDeDivergencias(itens);
      const resposta = await reenviarArquivo(arquivo);
      if ("erro" in resposta) {
        alert(resposta.erro);
        return;
      }
      onAtualizar(mesclarReenvio(linhas, itens, resposta));
      setVersao((v) => v + 1);
    } finally {
      setReenviando(false);
    }
  }

  if (erros.length === 0 && duplicadas.length === 0) return null;

  return (
    <div className="space-y-4">
      <PainelDivergencias
        key={`erros-${versao}`}
        titulo="Linhas com erro — corrija e reenvie"
        colunas={colunas}
        divergencias={erros}
        reenviando={reenviando}
        onReenviar={reenviar}
      />
      <PainelDivergencias
        key={`dup-${versao}`}
        titulo="Duplicidade (registro já existente)"
        descricao="Estas linhas esbarraram em um registro que já existe. Se for engano de digitação, corrija e reenvie; se o registro realmente já existe, descarte."
        colunas={colunas}
        divergencias={duplicadas}
        reenviando={reenviando}
        onReenviar={reenviar}
        corBloco="amber"
      />
    </div>
  );
}
