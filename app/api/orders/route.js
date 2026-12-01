import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("ordens")
    .select("*")
    .order("numero", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function POST(req) {
  const body = await req.json();

  if (!body.cliente?.trim() || !body.aparelho?.trim()) {
    return NextResponse.json(
      { error: "Informe cliente e aparelho." },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("ordens")
    .insert({
      cliente: body.cliente,
      telefone: body.telefone || "",
      cpf: body.cpf || "",
      cnpj: body.cnpj || "",
      aparelho: body.aparelho,
      canal: body.canal || "balcao",
      lote_id: body.lote_id || null,
      imei: body.imei || "",
      numero_serie: body.numero_serie || "",
      imei_conferencia_data: body.imei_conferencia_data || null,
      imei_conferido_por: body.imei_conferido_por || "",
      imei_resultado: body.imei_resultado || "",
      imei_documento_apresentado: body.imei_documento_apresentado || false,
      imei_obs: body.imei_obs || "",
      imei_consulta_resultado: body.imei_consulta_resultado || "",
      imei_consulta_fotos: body.imei_consulta_fotos || [],
      docs_assinados: body.docs_assinados || [],
      defeito: body.defeito || "",
      contato_liquido: body.contato_liquido || false,
      limpeza_valor: body.limpeza_valor || "",
      formatacao: body.formatacao || false,
      formatacao_backup: body.formatacao_backup || "",
      formatacao_backup_valor: body.formatacao_backup_valor || "",
      formatacao_obs: body.formatacao_obs || "",
      saida_tipo: body.saida_tipo || "",
      saida_servicos: body.saida_servicos || "",
      saida_valor_devido: body.saida_valor_devido || "",
      senha: body.senha || "",
      orcamento: body.orcamento || "",
      servico: body.servico || "",
      itens_servico: body.itens_servico || [],
      orcamento_aprovado: body.orcamento_aprovado || false,
      tecnico: body.tecnico || "",
      status: body.status || "avaliacao",
      obs: body.obs || "",
      checklist: body.checklist || [],
      entry_photos: body.entry_photos || [],
      exit_photos: body.exit_photos || [],
      status_history: body.status_history || [],
      forma_pagamento: body.forma_pagamento || "",
      valor_pago: body.valor_pago || "",
      garantia_dias: body.garantia_dias || "90",
      data_pagamento: body.data_pagamento || null,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}
