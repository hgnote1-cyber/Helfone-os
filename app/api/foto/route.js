import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

// Entrega a foto só para quem está logado (o middleware já barra os demais).
export async function GET(req) {
  const p = new URL(req.url).searchParams.get("p") || "";
  if (!p || p.includes("..") || !/^[\w.\-/]+$/.test(p)) {
    return NextResponse.json({ error: "Foto inválida." }, { status: 400 });
  }
  // raw=1: devolve os próprios bytes da foto (usado pelo backup, sem depender de redirecionamento)
  if (new URL(req.url).searchParams.get("raw") === "1") {
    const { data: blob, error: dlError } = await supabaseAdmin.storage.from("fotos").download(p);
    if (dlError || !blob) {
      return NextResponse.json({ error: "Foto não encontrada." }, { status: 404 });
    }
    return new Response(await blob.arrayBuffer(), {
      headers: { "Content-Type": blob.type || "application/octet-stream", "Cache-Control": "private, no-store" },
    });
  }
  const { data, error } = await supabaseAdmin.storage.from("fotos").createSignedUrl(p, 3600);
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Foto não encontrada." }, { status: 404 });
  }
  const res = NextResponse.redirect(data.signedUrl, 302);
  res.headers.set("Cache-Control", "private, max-age=600");
  return res;
}
