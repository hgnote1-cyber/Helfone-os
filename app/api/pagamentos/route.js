import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseMoney, syncPrincipal } from "@/lib/pagamentos";

const TIPOS = ["sinal", "estorno"];
const FORMAS = ["dinheiro", "pix", "debito", "credito"];

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("pagamentos")
    .select("id, ordem_id, valor, forma, pago_em, tipo, principal, obs")
    .order("pago_em", { ascending: false });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json((data || []).map((p) => ({ ...p, valor: Number(p.valor) })));
}

// Registra sinal/pagamento parcial ou estorno de uma OS.
export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const tipo = TIPOS.includes(body.tipo) ? body.tipo : "sinal";
  const forma = FORMAS.includes(body.forma) ? body.forma : "";
  let valor = Math.abs(parseMoney(body.valor));
  if (!body.ordem_id || valor <= 0) {
    return NextResponse.json({ error: "Informe a OS e um valor maior que zero." }, { status: 400 });
  }
  if (tipo === "estorno") valor = -valor;

  const { data, error } = await supabaseAdmin
    .from("pagamentos")
    .insert({
      ordem_id: body.ordem_id,
      valor,
      forma,
      tipo,
      principal: false,
      obs: String(body.obs || "").slice(0, 300),
      pago_em: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  await syncPrincipal(body.ordem_id);
  return NextResponse.json({ ...data, valor: Number(data.valor) });
}
