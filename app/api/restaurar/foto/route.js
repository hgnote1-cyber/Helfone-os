import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const TIPOS = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" };

// Devolve uma foto do backup ao armazenamento, com o mesmo nome de antes.
export async function POST(req) {
  const p = new URL(req.url).searchParams.get("p") || "";
  const ext = p.split(".").pop().toLowerCase();
  if (!p || p.includes("..") || !/^[\w.\-]+$/.test(p) || !TIPOS[ext]) {
    return NextResponse.json({ error: "Foto inválida." }, { status: 400 });
  }
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > 12 * 1024 * 1024) {
    return NextResponse.json({ error: "Foto vazia ou grande demais." }, { status: 413 });
  }
  const { error } = await supabaseAdmin.storage.from("fotos").upload(p, buf, { contentType: TIPOS[ext], upsert: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
