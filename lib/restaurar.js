// Restaurar um backup (.zip gerado pelo botão Backup). Lê o zip no próprio navegador.

const dec = new TextDecoder();

async function inflarRaw(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Lê um .zip e devolve [{ name, data: Uint8Array }]. Aceita sem compressão e deflate.
export async function lerZip(buffer) {
  const u8 = new Uint8Array(buffer);
  const dv = new DataView(buffer);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Esse arquivo não é um backup válido (.zip).");
  const total = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let n = 0; n < total; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Arquivo de backup danificado.");
    const metodo = dv.getUint16(p + 10, true);
    const tamComp = dv.getUint32(p + 20, true);
    const nomeLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const comLen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nomeLen));
    p += 46 + nomeLen + extraLen + comLen;
    if (name.endsWith("/")) continue;
    const lNome = dv.getUint16(off + 26, true);
    const lExtra = dv.getUint16(off + 28, true);
    const ini = off + 30 + lNome + lExtra;
    const comp = u8.subarray(ini, ini + tamComp);
    let data;
    if (metodo === 0) data = comp;
    else if (metodo === 8) data = await inflarRaw(comp);
    else throw new Error("Esse backup usa um formato de compressão não suportado.");
    out.push({ name, data });
  }
  return out;
}

const CAMPOS_FOTO = ["entry_photos", "exit_photos", "imei_consulta_fotos", "docs_assinados"];

function caminhoFoto(url) {
  const i = String(url).indexOf("/api/foto?p=");
  if (i < 0) return null;
  try {
    return decodeURIComponent(String(url).slice(i + "/api/foto?p=".length).split("&")[0]);
  } catch (e) {
    return null;
  }
}

export function fotosDaOrdem(o) {
  const s = [];
  for (const c of CAMPOS_FOTO) for (const u of o[c] || []) {
    const p = caminhoFoto(u);
    if (p) s.push(p);
  }
  return s;
}

// Lê o arquivo e diz o que tem dentro e o que seria restaurado.
export async function analisarBackup(file, ordensAtuais) {
  const arquivos = await lerZip(await file.arrayBuffer());
  const achar = (n) => arquivos.find((a) => a.name === n);
  const fOrd = achar("ordens.json");
  if (!fOrd) throw new Error("Esse arquivo não parece ser um backup do sistema (falta ordens.json).");
  let ordens;
  let pagamentos = [];
  try {
    ordens = JSON.parse(dec.decode(fOrd.data));
    const fPag = achar("pagamentos.json");
    if (fPag) pagamentos = JSON.parse(dec.decode(fPag.data));
  } catch (e) {
    throw new Error("Os dados do backup estão danificados.");
  }
  if (!Array.isArray(ordens) || ordens.some((o) => !o || !o.id)) throw new Error("Backup inválido: ordens sem identificação.");
  if (!Array.isArray(pagamentos)) pagamentos = [];
  const fotos = new Map();
  for (const a of arquivos) if (a.name.startsWith("fotos/")) fotos.set(a.name.slice(6), a.data);
  const ja = new Set((ordensAtuais || []).map((o) => o.id));
  const novas = ordens.filter((o) => !ja.has(o.id));
  return { arquivos, ordens, pagamentos, fotos, novas: novas.length, existentes: ordens.length - novas.length, ja };
}

async function postJson(url, corpo) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
  return j;
}

// modo: "faltantes" (não mexe no que já existe) ou "substituir" (o backup vence)
export async function restaurar(an, modo, onProgress = () => {}) {
  const alvo = modo === "substituir" ? an.ordens : an.ordens.filter((o) => !an.ja.has(o.id));
  const fotosNecessarias = new Set();
  for (const o of alvo) for (const p of fotosDaOrdem(o)) fotosNecessarias.add(p);
  const lista = [...fotosNecessarias].filter((p) => an.fotos.has(p));
  const semArquivo = [...fotosNecessarias].filter((p) => !an.fotos.has(p)).length;

  const falhasFoto = [];
  let feitas = 0;
  let prox = 0;
  async function trab() {
    while (prox < lista.length) {
      const p = lista[prox++];
      try {
        const r = await fetch(`/api/restaurar/foto?p=${encodeURIComponent(p)}`, {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: an.fotos.get(p),
        });
        if (!r.ok) throw new Error(String(r.status));
      } catch (e) {
        falhasFoto.push(p);
      }
      feitas++;
      onProgress(`Devolvendo as fotos… ${feitas} de ${lista.length}`);
    }
  }
  await Promise.all([trab(), trab(), trab()]);

  const porOrdem = new Map();
  for (const pg of an.pagamentos) {
    if (!porOrdem.has(pg.ordem_id)) porOrdem.set(pg.ordem_id, []);
    porOrdem.get(pg.ordem_id).push(pg);
  }
  let ordensOk = 0;
  let pagOk = 0;
  let numeracaoOk = true;
  let pagIndisponivel = false;
  for (let i = 0; i < alvo.length; i += 25) {
    const lote = alvo.slice(i, i + 25);
    onProgress(`Restaurando as ordens… ${Math.min(i + 25, alvo.length)} de ${alvo.length}`);
    const j = await postJson("/api/restaurar", {
      modo,
      ordens: lote,
      pagamentos: lote.flatMap((o) => porOrdem.get(o.id) || []),
      ultimo: i + 25 >= alvo.length,
    });
    ordensOk += j.ordens || 0;
    pagOk += j.pagamentos || 0;
    if (j.numeracaoOk === false) numeracaoOk = false;
    if (j.pagamentosIndisponiveis) pagIndisponivel = true;
  }
  return { ordensOk, pagOk, fotosOk: lista.length - falhasFoto.length, falhasFoto: falhasFoto.length, semArquivo, numeracaoOk, pagIndisponivel };
}
