"use client";

import { useState, type ReactNode } from "react";

// Padrão único dos botões de exportação do app (PDF / Excel / CSV): mesmo visual
// (.btn-exportar), mesmos rótulos e sempre agrupados lado a lado (.grupo-exportar).
// Telas novas com impressão/planilha devem usar estes componentes.

export function GrupoExportar({ children }: { children: ReactNode }) {
  return <div className="grupo-exportar">{children}</div>;
}

export const ROTULO_EXPORTAR = {
  pdf: "📄 Exportar PDF",
  excel: "📊 Exportar Excel",
  csv: "⬇️ Exportar CSV",
} as const;

export function baixarBlobArquivo(blob: Blob, nomeArquivo: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  a.click();
  URL.revokeObjectURL(url);
}

export function baixarCsvArquivo(nomeArquivo: string, cabecalho: string[], linhas: (string | number)[][]) {
  const escapar = (v: string | number) => {
    const s = String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [cabecalho.map(escapar).join(","), ...linhas.map((l) => l.map(escapar).join(","))].join("\n");
  baixarBlobArquivo(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8;" }), nomeArquivo);
}

export async function baixarXlsxArquivo(nomeArquivo: string, cabecalho: string[], linhas: (string | number)[][], nomeAba = "Dados") {
  const { gerarXlsxModelo } = await import("@/lib/xlsx");
  const buffer = gerarXlsxModelo(cabecalho, linhas, nomeAba.slice(0, 31) || "Dados");
  baixarBlobArquivo(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    nomeArquivo
  );
}

/** Botões Excel + CSV de uma tabela já formatada em texto (nomeBase sem extensão). */
export function BotoesTabelaExportar({
  nomeBase,
  cabecalho,
  linhas,
  nomeAba,
}: {
  nomeBase: string;
  cabecalho: string[];
  linhas: (string | number)[][];
  nomeAba?: string;
}) {
  const [gerando, setGerando] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn-exportar"
        disabled={gerando}
        onClick={async () => {
          setGerando(true);
          try {
            await baixarXlsxArquivo(`${nomeBase}.xlsx`, cabecalho, linhas, nomeAba);
          } finally {
            setGerando(false);
          }
        }}
      >
        {gerando ? "Gerando Excel..." : ROTULO_EXPORTAR.excel}
      </button>
      <button type="button" className="btn-exportar" onClick={() => baixarCsvArquivo(`${nomeBase}.csv`, cabecalho, linhas)}>
        {ROTULO_EXPORTAR.csv}
      </button>
    </>
  );
}
