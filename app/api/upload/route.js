import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { proxyUrl } from "@/lib/fotos";

const MAX_BYTES = 6 * 1024 * 1024;
const TIPOS = { "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export async function POST(req) {
  let dataUrl;
  try {
    ({ dataUrl } = await req.json());
  } catch (e) {
    return NextResponse.json({ error: "Imagem inválida." }, { status: 400 });
  }

  const matches = typeof dataUrl === "string" && dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i);
  if (!matches) {
    return NextResponse.json({ error: "Imagem inválida." }, { status: 400 });
  }
  const contentType = matches[1].toLowerCase();
  const ext = TIPOS[contentType];
  if (!ext) {
    return NextResponse.json({ error: "Formato de imagem não aceito." }, { status: 415 });
  }
  const buffer = Buffer.from(matches[2], "base64");
  if (buffer.length > MAX_BYTES) {
    return NextResponse.json({ error: "Foto grande demais (máximo 6 MB)." }, { status: 413 });
  }
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const { error } = await supabaseAdmin.storage.from("fotos").upload(fileName, buffer, { contentType });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ url: proxyUrl(fileName) });
}
