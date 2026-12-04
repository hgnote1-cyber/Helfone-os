// Fotos ficam num bucket PRIVADO. O sistema mostra cada foto por /api/foto?p=<arquivo>,
// que só responde para quem está logado. No banco guardamos a URL "canônica" do Supabase.
export const PHOTO_FIELDS = ["entry_photos", "exit_photos", "imei_consulta_fotos", "docs_assinados"];

export function pathFromAny(url) {
  if (typeof url !== "string") return null;
  const q = url.indexOf("/api/foto?p=");
  if (q >= 0) {
    try {
      return decodeURIComponent(url.slice(q + "/api/foto?p=".length).split("&")[0]);
    } catch (e) {
      return null;
    }
  }
  for (const mark of ["/object/public/fotos/", "/object/sign/fotos/"]) {
    const i = url.indexOf(mark);
    if (i >= 0) {
      try {
        return decodeURIComponent(url.slice(i + mark.length).split("?")[0]);
      } catch (e) {
        return null;
      }
    }
  }
  return null;
}

export function proxyUrl(path) {
  return `/api/foto?p=${encodeURIComponent(path)}`;
}

export function canonicalUrl(url) {
  const p = pathFromAny(url);
  if (!p) return url;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/fotos/${p}`;
}

// Entrada: troca o endereço de exibição pelo endereço guardado no banco.
export function photosIn(body) {
  const out = {};
  for (const f of PHOTO_FIELDS) {
    const arr = Array.isArray(body[f]) ? body[f] : [];
    out[f] = arr.map((u) => (typeof u === "string" ? canonicalUrl(u) : u));
  }
  return out;
}

// Saída: troca o endereço do banco pelo endereço protegido.
export function photosOut(order) {
  if (!order) return order;
  const copy = { ...order };
  for (const f of PHOTO_FIELDS) {
    if (Array.isArray(copy[f])) {
      copy[f] = copy[f].map((u) => {
        const p = pathFromAny(u);
        return p ? proxyUrl(p) : u;
      });
    }
  }
  return copy;
}
