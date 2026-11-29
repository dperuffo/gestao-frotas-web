"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// Abas por assunto do Dashboard. Todos os painéis continuam renderizados no servidor;
// aqui só alternamos a visibilidade (sem recarregar dados ao trocar de aba).
export const ABAS_PAINEIS = [
  { id: "precos", rotulo: "Preços e ANP" },
  { id: "consumo", rotulo: "Consumo e eficiência" },
  { id: "frota", rotulo: "Frota e pessoas" },
  { id: "gasto", rotulo: "Gasto e fiscal" },
] as const;
export type IdAba = (typeof ABAS_PAINEIS)[number]["id"];

const Ctx = createContext<IdAba>("precos");
const CHAVE = "dashboard.aba";

export function AbasPaineis({ children }: { children: ReactNode }) {
  const [ativa, setAtiva] = useState<IdAba>("precos");

  useEffect(() => {
    try {
      const salva = localStorage.getItem(CHAVE) as IdAba | null;
      if (salva && ABAS_PAINEIS.some((a) => a.id === salva)) setAtiva(salva);
    } catch {
      /* sem storage: segue com a aba padrão */
    }
  }, []);

  function escolher(id: IdAba) {
    setAtiva(id);
    try {
      localStorage.setItem(CHAVE, id);
    } catch {
      /* ignora */
    }
  }

  return (
    <Ctx.Provider value={ativa}>
      <div role="tablist" aria-label="Assuntos do dashboard" className="sticky top-0 z-10 -mx-1 flex gap-1 overflow-x-auto bg-slate-50/95 px-1 py-2 backdrop-blur dark:bg-slate-900/95">
        {ABAS_PAINEIS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={ativa === a.id}
            onClick={() => escolher(a.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              ativa === a.id
                ? "bg-frota-600 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
      {children}
    </Ctx.Provider>
  );
}

export function Aba({ id, children }: { id: IdAba; children: ReactNode }) {
  const ativa = useContext(Ctx);
  return (
    <div role="tabpanel" hidden={ativa !== id}>
      {children}
    </div>
  );
}
