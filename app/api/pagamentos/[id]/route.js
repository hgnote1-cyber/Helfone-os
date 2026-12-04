import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { syncPrincipal } from "@/lib/pagamentos";

// Só remove lançamentos extras (sinal/estorno). O pagamento principal segue a própria OS.
export async function DELETE(req, { params }) {
  const { data: pag } = await supabaseAdmin
    .from("pagamentos")
    .select("id, ordem_id, principal")
    .eq("id", params.id)
    .single();
  if (!pag) return NextResponse.json({ error: "Lançamento não encontrado." }, { status: 404 });
  if (pag.principal) {
    return NextResponse.json({ error: "O pagamento principal é alterado na própria OS." }, { status: 400 });
  }
  const { error } = await supabaseAdmin.from("pagamentos").delete().eq("id", params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await syncPrincipal(pag.ordem_id);
  return NextResponse.json({ ok: true });
}
