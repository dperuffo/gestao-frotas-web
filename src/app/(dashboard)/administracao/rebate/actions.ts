"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  BASES_REBATE,
  CICLOS_REBATE,
  STATUS_APURACAO,
  TIPOS_REBATE,
  numeroBr,
  validarFaixas,
  validarMeta,
  type FaixaRebate,
} from "@/lib/rebate";

// Etapa 2B (06/12/2026) — cadastro de contratos de rebate. Só o time FNI
// (perfil admin) escreve: a checagem abaixo dá a mensagem amigável e a RLS
// (políticas rebate_*_admin com eh_admin_fni(), Etapa 2A) garante no banco.

export type RebateFormState = { erro?: string; ok?: boolean; id?: string } | undefined;

const CAMINHO = "/administracao/rebate";

async function clienteAdmin() {
  const supabase = await createClient();
  const { data: perfil } = await supabase.rpc("perfil_usuario_atual");
  if (perfil !== "admin") return { supabase, erro: "Somente o time FNI (perfil administrador) cadastra rebate." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, email: user?.email ?? null, erro: null as string | null };
}

function lerFaixas(formData: FormData): FaixaRebate[] {
  const bruto = String(formData.get("faixas_json") ?? "[]");
  let lista: unknown;
  try {
    lista = JSON.parse(bruto);
  } catch {
    return [];
  }
  if (!Array.isArray(lista)) return [];
  return lista.map((f) => ({
    de: numeroBr((f as Record<string, unknown>).de) ?? 0,
    ate: numeroBr((f as Record<string, unknown>).ate),
    percentual: numeroBr((f as Record<string, unknown>).percentual),
    valor_por_litro: numeroBr((f as Record<string, unknown>).valor_por_litro),
  }));
}

function camposContrato(formData: FormData) {
  const tipo = String(formData.get("tipo") ?? "");
  const produtos = String(formData.get("produtos") ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    empresa_id: String(formData.get("empresa_id") ?? "").trim(),
    nome: String(formData.get("nome") ?? "").trim(),
    provedor: String(formData.get("provedor") ?? "").trim() || null,
    posto_cnpj: String(formData.get("posto_cnpj") ?? "").replace(/\D/g, "") || null,
    produtos: produtos.length > 0 ? produtos : null,
    tipo,
    base: String(formData.get("base") ?? "volume"),
    percentual: tipo === "percentual" ? numeroBr(formData.get("percentual")) : null,
    valor_por_litro: tipo === "valor_litro" ? numeroBr(formData.get("valor_por_litro")) : null,
    ciclo_tipo: String(formData.get("ciclo_tipo") ?? "mensal"),
    vigencia_inicio: String(formData.get("vigencia_inicio") ?? ""),
    vigencia_fim: String(formData.get("vigencia_fim") ?? "") || null,
    status: formData.get("status") === "inativo" ? "inativo" : "ativo",
    observacoes: String(formData.get("observacoes") ?? "").trim() || null,
  };
}

function validarContrato(c: ReturnType<typeof camposContrato>, faixas: FaixaRebate[]): string | null {
  if (!c.empresa_id) return "Escolha o cliente.";
  if (!c.nome) return "Dê um nome ao contrato.";
  if (!(TIPOS_REBATE as readonly string[]).includes(c.tipo)) return "Escolha o tipo de rebate.";
  if (!(BASES_REBATE as readonly string[]).includes(c.base)) return "Base inválida.";
  if (!(CICLOS_REBATE as readonly string[]).includes(c.ciclo_tipo)) return "Ciclo inválido.";
  if (!c.vigencia_inicio) return "Informe o início da vigência.";
  if (c.vigencia_fim && c.vigencia_fim < c.vigencia_inicio) return "O fim da vigência precisa ser depois do início.";
  if (c.tipo === "percentual" && (c.percentual === null || c.percentual < 0 || c.percentual > 100)) {
    return "Informe o percentual (0 a 100).";
  }
  if (c.tipo === "valor_litro" && (c.valor_por_litro === null || c.valor_por_litro < 0)) {
    return "Informe o valor em R$ por litro.";
  }
  if (c.posto_cnpj && c.posto_cnpj.length !== 14) return "O CNPJ do posto precisa ter 14 dígitos.";
  if (c.tipo === "escalonado") return validarFaixas(faixas);
  return null;
}

async function gravarFaixas(supabase: Awaited<ReturnType<typeof createClient>>, contratoId: string, tipo: string, faixas: FaixaRebate[]) {
  // Faixas são sempre regravadas inteiras: é o jeito mais simples de não deixar faixa "órfã" para trás.
  const { error: erroApagar } = await supabase.from("rebate_faixas").delete().eq("contrato_id", contratoId);
  if (erroApagar) return erroApagar.message;
  if (tipo !== "escalonado") return null;
  const ordenadas = [...faixas].sort((a, b) => a.de - b.de);
  const { error } = await supabase
    .from("rebate_faixas")
    .insert(ordenadas.map((f, i) => ({ contrato_id: contratoId, ordem: i + 1, ...f })));
  return error?.message ?? null;
}

export async function criarContratoAcao(_prev: RebateFormState, formData: FormData): Promise<RebateFormState> {
  const { supabase, email, erro } = await clienteAdmin();
  if (erro) return { erro };
  const campos = camposContrato(formData);
  const faixas = lerFaixas(formData);
  const invalido = validarContrato(campos, faixas);
  if (invalido) return { erro: invalido };

  const { data, error } = await supabase
    .from("rebate_contratos")
    .insert({ ...campos, criado_por: email })
    .select("id")
    .single();
  if (error || !data) return { erro: `Não foi possível cadastrar: ${error?.message ?? "sem retorno"}` };

  const erroFaixas = await gravarFaixas(supabase, data.id, campos.tipo, faixas);
  if (erroFaixas) return { erro: `Contrato salvo, mas as faixas falharam: ${erroFaixas}`, id: data.id };

  revalidatePath(CAMINHO);
  return { ok: true, id: data.id };
}

export async function atualizarContratoAcao(id: string, _prev: RebateFormState, formData: FormData): Promise<RebateFormState> {
  const { supabase, email, erro } = await clienteAdmin();
  if (erro) return { erro };
  const campos = camposContrato(formData);
  const faixas = lerFaixas(formData);
  const invalido = validarContrato(campos, faixas);
  if (invalido) return { erro: invalido };

  const { error } = await supabase
    .from("rebate_contratos")
    .update({ ...campos, atualizado_por: email, atualizado_em: new Date().toISOString() })
    .eq("id", id);
  if (error) return { erro: `Não foi possível salvar: ${error.message}` };

  const erroFaixas = await gravarFaixas(supabase, id, campos.tipo, faixas);
  if (erroFaixas) return { erro: `Contrato salvo, mas as faixas falharam: ${erroFaixas}` };

  revalidatePath(CAMINHO);
  revalidatePath(`${CAMINHO}/${id}`);
  return { ok: true, id };
}

export async function alternarStatusContratoAcao(id: string, ativo: boolean) {
  const { supabase, email, erro } = await clienteAdmin();
  if (erro) return { erro };
  const { error } = await supabase
    .from("rebate_contratos")
    .update({ status: ativo ? "ativo" : "inativo", atualizado_por: email, atualizado_em: new Date().toISOString() })
    .eq("id", id);
  if (error) return { erro: error.message };
  revalidatePath(CAMINHO);
}

export async function excluirContratoAcao(id: string) {
  const { supabase, erro } = await clienteAdmin();
  if (erro) return { erro };
  // Contrato com apuração já aplicada em boleto não pode sumir: vira histórico. Nesse caso, inative.
  const { count } = await supabase
    .from("rebate_apuracoes")
    .select("id", { count: "exact", head: true })
    .eq("contrato_id", id)
    .eq("status", "aplicado_boleto");
  if ((count ?? 0) > 0) return { erro: "Este contrato já tem rebate aplicado em boleto. Inative em vez de excluir." };
  const { error } = await supabase.from("rebate_contratos").delete().eq("id", id);
  if (error) return { erro: error.message };
  revalidatePath(CAMINHO);
}

// ---------- Metas ----------

export async function salvarMetaAcao(contratoId: string, _prev: RebateFormState, formData: FormData): Promise<RebateFormState> {
  const { supabase, erro } = await clienteAdmin();
  if (erro) return { erro };
  const meta = {
    periodicidade: String(formData.get("periodicidade") ?? ""),
    ano: Number(formData.get("ano")),
    periodo: formData.get("periodicidade") === "anual" ? 1 : Number(formData.get("periodo")),
    meta_volume: numeroBr(formData.get("meta_volume")),
    meta_valor: numeroBr(formData.get("meta_valor")),
  };
  const invalido = validarMeta(meta);
  if (invalido) return { erro: invalido };

  // Mesma chave única do banco (contrato + periodicidade + ano + período): reenviar atualiza.
  const { error } = await supabase
    .from("rebate_metas")
    .upsert({ contrato_id: contratoId, ...meta }, { onConflict: "contrato_id,periodicidade,ano,periodo" });
  if (error) return { erro: `Não foi possível salvar a meta: ${error.message}` };
  revalidatePath(`${CAMINHO}/${contratoId}`);
  return { ok: true };
}

export async function excluirMetaAcao(contratoId: string, metaId: string) {
  const { supabase, erro } = await clienteAdmin();
  if (erro) return { erro };
  const { error } = await supabase.from("rebate_metas").delete().eq("id", metaId).eq("contrato_id", contratoId);
  if (error) return { erro: error.message };
  revalidatePath(`${CAMINHO}/${contratoId}`);
}

// ---------- Apurações ----------

// Recalcula um período na hora (a rotina diária já faz isso todo dia às 02:10).
export async function apurarAgoraAcao(contratoId: string, inicio: string, fim: string) {
  const { supabase, erro } = await clienteAdmin();
  if (erro) return { erro };
  if (!inicio || !fim || fim < inicio) return { erro: "Período inválido." };
  const { error } = await supabase.rpc("apurar_rebate", { p_contrato_id: contratoId, p_inicio: inicio, p_fim: fim });
  if (error) return { erro: error.message };
  revalidatePath(`${CAMINHO}/${contratoId}`);
}

// Registra o valor oficial do rebate (o que de fato abateu no boleto) e o status.
export async function registrarOficialAcao(contratoId: string, apuracaoId: string, formData: FormData) {
  const { supabase, erro } = await clienteAdmin();
  if (erro) return { erro };
  const status = String(formData.get("status") ?? "apurado");
  if (!(STATUS_APURACAO as readonly string[]).includes(status)) return { erro: "Status inválido." };
  const oficialTexto = String(formData.get("rebate_oficial") ?? "").trim();
  const oficial = oficialTexto ? numeroBr(oficialTexto) : null;
  if (oficialTexto && (oficial === null || oficial < 0)) return { erro: "Valor oficial inválido." };
  if (status === "aplicado_boleto" && oficial === null) return { erro: "Para marcar como aplicado no boleto, informe o valor oficial." };

  const { error } = await supabase
    .from("rebate_apuracoes")
    .update({
      rebate_oficial: oficial,
      status,
      fatura_ref: String(formData.get("fatura_ref") ?? "").trim() || null,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", apuracaoId)
    .eq("contrato_id", contratoId);
  if (error) return { erro: error.message };
  revalidatePath(`${CAMINHO}/${contratoId}`);
}
