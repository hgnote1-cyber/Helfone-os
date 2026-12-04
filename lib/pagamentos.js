import { supabaseAdmin } from "@/lib/supabaseAdmin";

// "1.200,50" -> 1200.5 | "150" -> 150 | "" -> 0
export function parseMoney(v) {
  let t = String(v ?? "").replace(/[^\d,.-]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return parseFloat(t) || 0;
}

// Mantém o pagamento "principal" da OS (feito na retirada) em dia com os campos da OS.
// valor principal = valor total da OS − sinais já recebidos. Nunca derruba a gravação da OS.
export async function syncPrincipal(ordemId) {
  try {
    const { data: ordem } = await supabaseAdmin
      .from("ordens")
      .select("id, valor_pago, forma_pagamento, data_pagamento")
      .eq("id", ordemId)
      .single();
    if (!ordem) return;

    const { data: extras } = await supabaseAdmin
      .from("pagamentos")
      .select("valor, tipo")
      .eq("ordem_id", ordemId)
      .eq("principal", false);
    const sinais = (extras || []).filter((p) => p.tipo === "sinal").reduce((s, p) => s + Number(p.valor), 0);

    const { data: atual } = await supabaseAdmin
      .from("pagamentos")
      .select("id")
      .eq("ordem_id", ordemId)
      .eq("principal", true)
      .maybeSingle();

    const total = parseMoney(ordem.valor_pago);
    if (!ordem.data_pagamento || total <= 0) {
      if (atual) await supabaseAdmin.from("pagamentos").delete().eq("id", atual.id);
      return;
    }

    const linha = {
      ordem_id: ordemId,
      valor: Math.max(0, Math.round((total - sinais) * 100) / 100),
      forma: ordem.forma_pagamento || "",
      pago_em: ordem.data_pagamento,
      tipo: "pagamento",
      principal: true,
    };
    if (atual) await supabaseAdmin.from("pagamentos").update(linha).eq("id", atual.id);
    else await supabaseAdmin.from("pagamentos").insert(linha);
  } catch (e) {
    // tabela ainda não criada ou falha momentânea: a OS continua salva
  }
}
