import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { photosIn } from "@/lib/fotos";

// Colunas aceitas de uma OS do backup (o resto é ignorado).
const COLUNAS = [
  "id", "numero", "created_at", "cliente", "telefone", "cpf", "cnpj", "aparelho", "canal", "lote_id",
  "imei", "numero_serie", "imei_conferencia_data", "imei_conferido_por", "imei_resultado",
  "imei_documento_apresentado", "imei_obs", "imei_consulta_resultado", "defeito", "contato_liquido",
  "limpeza_valor", "formatacao", "formatacao_backup", "formatacao_backup_valor", "formatacao_obs",
  "saida_tipo", "saida_servicos", "saida_valor_devido", "senha", "orcamento", "servico", "itens_servico",
  "orcamento_aprovado", "tecnico", "status", "obs", "checklist", "status_history", "forma_pagamento",
  "valor_pago", "garantia_dias", "data_pagamento",
  "entry_photos", "exit_photos", "imei_consulta_fotos", "docs_assinados",
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch (e) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const ordens = Array.isArray(body.ordens) ? body.ordens : [];
  const pagamentos = Array.isArray(body.pagamentos) ? body.pagamentos : [];
  const substituir = body.modo === "substituir";
  if (ordens.length > 50 || ordens.some((o) => !o || !UUID.test(String(o.id)))) {
    return NextResponse.json({ error: "Lote inválido." }, { status: 400 });
  }
  if (!ordens.length) return NextResponse.json({ ordens: 0, pagamentos: 0, numeracaoOk: true });

  const ids = ordens.map((o) => o.id);
  let alvo = ordens;
  if (!substituir) {
    const { data: ja } = await supabaseAdmin.from("ordens").select("id").in("id", ids);
    const existentes = new Set((ja || []).map((r) => r.id));
    alvo = ordens.filter((o) => !existentes.has(o.id));
  }

  const linhas = alvo.map((o) => {
    const base = { ...o, ...photosIn(o) };
    const linha = {};
    for (const c of COLUNAS) if (base[c] !== undefined) linha[c] = base[c];
    return linha;
  });
  if (linhas.length) {
    const { error } = await supabaseAdmin.from("ordens").upsert(linhas, { onConflict: "id" });
    if (error) return NextResponse.json({ error: `Não consegui restaurar as ordens: ${error.message}` }, { status: 500 });
  }

  let pagOk = 0;
  let pagamentosIndisponiveis = false;
  const idsAlvo = new Set(alvo.map((o) => o.id));
  const pags = pagamentos
    .filter((p) => p && idsAlvo.has(p.ordem_id) && UUID.test(String(p.id)))
    .map((p) => ({
      id: p.id,
      ordem_id: p.ordem_id,
      valor: p.valor,
      forma: p.forma || "",
      pago_em: p.pago_em,
      tipo: ["pagamento", "sinal", "estorno"].includes(p.tipo) ? p.tipo : "pagamento",
      principal: !!p.principal,
      obs: p.obs || "",
      ...(p.created_at ? { created_at: p.created_at } : {}),
    }));
  if (idsAlvo.size) {
    const del = await supabaseAdmin.from("pagamentos").delete().in("ordem_id", [...idsAlvo]);
    if (del.error) pagamentosIndisponiveis = true;
    else if (pags.length) {
      const { error } = await supabaseAdmin.from("pagamentos").insert(pags);
      if (error) pagamentosIndisponiveis = true;
      else pagOk = pags.length;
    }
  }

  let numeracaoOk = true;
  if (body.ultimo) {
    try {
      const { error } = await supabaseAdmin.rpc("ajustar_numeracao");
      if (error) numeracaoOk = false;
    } catch (e) {
      numeracaoOk = false;
    }
  }
  return NextResponse.json({ ordens: linhas.length, pagamentos: pagOk, numeracaoOk, pagamentosIndisponiveis });
}
