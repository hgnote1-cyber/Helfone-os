import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function PUT(req, { params }) {
  const body = await req.json();

  const { data, error } = await supabaseAdmin
    .from("ordens")
    .update({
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
      status: body.status,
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
    .eq("id", params.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function DELETE(req, { params }) {
  const { data: order } = await supabaseAdmin
    .from("ordens")
    .select("entry_photos, exit_photos, imei_consulta_fotos, docs_assinados")
    .eq("id", params.id)
    .single();

  const allUrls = [
    ...(order?.entry_photos || []),
    ...(order?.exit_photos || []),
    ...(order?.imei_consulta_fotos || []),
    ...(order?.docs_assinados || []),
  ];
  const marker = "/fotos/";
  const paths = allUrls
    .map((url) => {
      const idx = url.indexOf(marker);
      return idx >= 0 ? url.slice(idx + marker.length) : null;
    })
    .filter(Boolean);

  if (paths.length > 0) {
    try {
      await supabaseAdmin.storage.from("fotos").remove(paths);
    } catch (e) {
      // segue mesmo se a limpeza de fotos falhar, pra não travar a exclusão da OS
    }
  }

  const { error } = await supabaseAdmin.from("ordens").delete().eq("id", params.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
