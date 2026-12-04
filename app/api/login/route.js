import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { SESSION_COOKIE, SESSION_MAX_AGE, createSession, passwordMatches } from "@/lib/auth";

const MAX_TENTATIVAS = 5;
const JANELA_MS = 15 * 60 * 1000;

// Reserva em memória, caso a tabela login_tentativas ainda não exista.
const memoria = new Map();

function clientIp(req) {
  const xff = req.headers.get("x-forwarded-for");
  return (xff ? xff.split(",")[0].trim() : req.headers.get("x-real-ip")) || "desconhecido";
}

async function lerTentativas(ip) {
  try {
    const { data, error } = await supabaseAdmin
      .from("login_tentativas")
      .select("tentativas, janela_inicio")
      .eq("ip", ip)
      .maybeSingle();
    if (error) throw error;
    if (!data) return { tentativas: 0, inicio: 0 };
    return { tentativas: data.tentativas, inicio: new Date(data.janela_inicio).getTime() };
  } catch (e) {
    return memoria.get(ip) || { tentativas: 0, inicio: 0 };
  }
}

async function gravarTentativas(ip, tentativas, inicio) {
  memoria.set(ip, { tentativas, inicio });
  try {
    await supabaseAdmin
      .from("login_tentativas")
      .upsert({ ip, tentativas, janela_inicio: new Date(inicio).toISOString() }, { onConflict: "ip" });
  } catch (e) {}
}

async function limparTentativas(ip) {
  memoria.delete(ip);
  try {
    await supabaseAdmin.from("login_tentativas").delete().eq("ip", ip);
  } catch (e) {}
}

export async function POST(req) {
  let password = "";
  try {
    ({ password } = await req.json());
  } catch (e) {}

  if (!process.env.APP_PASSWORD) {
    return NextResponse.json(
      { error: "Senha do app não configurada no servidor (APP_PASSWORD)." },
      { status: 500 }
    );
  }

  const ip = clientIp(req);
  const agora = Date.now();
  let { tentativas, inicio } = await lerTentativas(ip);
  if (!inicio || agora - inicio > JANELA_MS) {
    tentativas = 0;
    inicio = agora;
  }

  if (tentativas >= MAX_TENTATIVAS) {
    const minutos = Math.max(1, Math.ceil((inicio + JANELA_MS - agora) / 60000));
    return NextResponse.json(
      { error: `Muitas tentativas erradas. Tente de novo em ${minutos} minuto(s).` },
      { status: 429 }
    );
  }

  if (!(await passwordMatches(password))) {
    await gravarTentativas(ip, tentativas + 1, inicio);
    await new Promise((r) => setTimeout(r, 700)); // atrasa quem tenta adivinhar
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }

  await limparTentativas(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSession(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  res.cookies.set("authed", "", { path: "/", maxAge: 0 }); // apaga o cookie antigo
  return res;
}
