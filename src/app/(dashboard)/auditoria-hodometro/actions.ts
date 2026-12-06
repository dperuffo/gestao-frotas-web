"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// Etapa 3 (06/12/2026) — revisão do gestor na auditoria de hodômetro. A regra
// (só admin e gestor da frota, só abastecimentos da própria empresa) fica no
// banco, em revisar_auditoria_hodometro; aqui é só a casca.
const MENSAGENS: Record<string, string> = {
  revisao_invalida: "Escolha se o valor está correto ou é suspeito.",
  sem_permissao: "Só o gestor da frota pode revisar a auditoria de hodômetro.",
  nao_encontrado: "Abastecimento não encontrado.",
};

export async function revisarHodometroAcao(
  id: number,
  revisao: "valor_correto" | "suspeito",
  obs: string
): Promise<{ ok: boolean; erro?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revisar_auditoria_hodometro", {
    p_abastecimento_pdv_id: id,
    p_revisao: revisao,
    p_obs: obs.slice(0, 500),
  });
  if (error) return { ok: false, erro: "Não foi possível salvar a revisão agora. Tente de novo." };
  const status = (data as { status?: string } | null)?.status;
  if (status !== "ok") return { ok: false, erro: MENSAGENS[status ?? ""] ?? "Não foi possível salvar a revisão." };
  revalidatePath("/auditoria-hodometro");
  return { ok: true };
}
