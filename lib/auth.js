// Sessão assinada (HMAC-SHA256). Funciona no middleware (Edge) e nas rotas (Node).
// A chave vem de AUTH_SECRET (se existir) ou da própria APP_PASSWORD.
export const SESSION_COOKIE = "helfone_session";
const SESSION_DAYS = 30;

const enc = new TextEncoder();

function secret() {
  return process.env.AUTH_SECRET || process.env.APP_PASSWORD || "";
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hmac(message) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

export function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Compara senhas sem vazar o tamanho nem o ponto onde diferem.
export async function passwordMatches(given) {
  if (!secret() || !process.env.APP_PASSWORD) return false;
  const [a, b] = await Promise.all([hmac("pw." + String(given ?? "")), hmac("pw." + process.env.APP_PASSWORD)]);
  return safeEqual(a, b);
}

export async function createSession() {
  const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  return `${exp}.${await hmac("v1." + exp)}`;
}

export async function verifySession(token) {
  if (!token || !secret()) return false;
  const [exp, sig] = String(token).split(".");
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac("v1." + exp));
}

export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;
