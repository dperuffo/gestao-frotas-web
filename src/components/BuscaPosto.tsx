"use client";

// Campo de busca incremental (nome ou CNPJ) usado nos relatórios de postos.
export function BuscaPosto({
  valor,
  onChange,
  total,
  encontrados,
}: {
  valor: string;
  onChange: (v: string) => void;
  total?: number;
  encontrados?: number;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Buscar posto (nome ou CNPJ)</label>
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Digite o nome ou o CNPJ…"
          className="input w-72 text-sm"
          autoComplete="off"
        />
        {valor && typeof total === "number" && typeof encontrados === "number" && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {encontrados} de {total}
          </span>
        )}
      </div>
    </div>
  );
}
