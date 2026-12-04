// Backup completo no computador: um arquivo .zip com as OS, os pagamentos e todas as fotos.
// O .zip é montado aqui mesmo no navegador (sem biblioteca externa).

const enc = new TextEncoder();

let CRC_TABLE = null;
function crc32(bytes) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

// files: [{ name, data: Uint8Array }]  ->  Blob (.zip, sem compressão)
export function makeZip(files, when = new Date()) {
  const { time, date } = dosDateTime(when);
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = f.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // sem compressão
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, time, true);
    cd.setUint16(14, date, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}

function csvDasOrdens(orders) {
  const cols = ["numero", "cliente", "telefone", "cpf", "cnpj", "aparelho", "imei", "numero_serie", "defeito", "status", "orcamento", "servico", "valor_pago", "forma_pagamento", "data_pagamento", "tecnico", "garantia_dias", "created_at"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return "﻿" + [cols.join(","), ...orders.map((o) => cols.map((c) => esc(o[c])).join(","))].join("\n");
}

function pathDaFoto(url) {
  const i = String(url).indexOf("/api/foto?p=");
  return i >= 0 ? decodeURIComponent(String(url).slice(i + "/api/foto?p=".length).split("&")[0]) : null;
}

export const BACKUP_KEY = "helfone_ultimo_backup";

export function diasDesdeUltimoBackup() {
  try {
    const t = Number(localStorage.getItem(BACKUP_KEY));
    if (!t) return null;
    return Math.floor((Date.now() - t) / 86400000);
  } catch (e) {
    return null;
  }
}

// onProgress(texto) recebe o andamento. Retorna { blob, nome, totalFotos, falhas }.
export async function montarBackup(onProgress = () => {}) {
  onProgress("Buscando as ordens de serviço…");
  const resOrdens = await fetch("/api/orders");
  if (!resOrdens.ok) throw new Error("Não consegui ler as ordens. Entre de novo e tente outra vez.");
  const ordens = await resOrdens.json();

  let pagamentos = [];
  try {
    const r = await fetch("/api/pagamentos");
    if (r.ok) pagamentos = await r.json();
  } catch (e) {}

  const caminhos = new Set();
  for (const o of ordens) {
    for (const campo of ["entry_photos", "exit_photos", "imei_consulta_fotos", "docs_assinados"]) {
      for (const u of o[campo] || []) {
        const p = pathDaFoto(u);
        if (p) caminhos.add(p);
      }
    }
  }
  const lista = [...caminhos];

  const arquivos = [];
  const falhas = [];
  let feitas = 0;
  let proximo = 0;
  async function trabalhador() {
    while (proximo < lista.length) {
      const p = lista[proximo++];
      try {
        const r = await fetch(`/api/foto?raw=1&p=${encodeURIComponent(p)}`);
        if (!r.ok) throw new Error(String(r.status));
        arquivos.push({ name: `fotos/${p}`, data: new Uint8Array(await r.arrayBuffer()) });
      } catch (e) {
        falhas.push(p);
      }
      feitas++;
      onProgress(`Baixando fotos… ${feitas} de ${lista.length}`);
    }
  }
  await Promise.all([trabalhador(), trabalhador(), trabalhador(), trabalhador()]);

  const hoje = new Date();
  const dia = hoje.toISOString().slice(0, 10);
  const leia = [
    "BACKUP DO SISTEMA DE ORDENS DE SERVIÇO - HELFONE",
    `Gerado em ${hoje.toLocaleString("pt-BR")}`,
    "",
    `Ordens de serviço: ${ordens.length}`,
    `Lançamentos de pagamento: ${pagamentos.length}`,
    `Fotos: ${arquivos.length} salvas${falhas.length ? `, ${falhas.length} NÃO baixadas (veja fotos-com-erro.txt)` : ""}`,
    "",
    "Arquivos:",
    "- ordens.csv: abre no Excel/Planilhas (principais campos).",
    "- ordens.json: todos os dados de cada OS, completos.",
    "- pagamentos.json: todos os recebimentos, sinais e estornos.",
    "- fotos/: todas as fotos. Nas ordens.json, a foto aparece como /api/foto?p=NOME e o arquivo é fotos/NOME.",
    "",
    "Para restaurar: no sistema, toque em \"Restaurar\" e escolha este arquivo .zip. Nada é apagado.",
    "",
    "Guarde este arquivo em um pen drive ou HD externo, além do computador.",
  ].join("\r\n");

  const arquivosFinais = [
    { name: "LEIA-ME.txt", data: enc.encode(leia) },
    { name: "ordens.csv", data: enc.encode(csvDasOrdens(ordens)) },
    { name: "ordens.json", data: enc.encode(JSON.stringify(ordens, null, 2)) },
    { name: "pagamentos.json", data: enc.encode(JSON.stringify(pagamentos, null, 2)) },
    ...(falhas.length ? [{ name: "fotos-com-erro.txt", data: enc.encode(falhas.join("\r\n")) }] : []),
    ...arquivos,
  ];
  onProgress("Montando o arquivo…");
  return { blob: makeZip(arquivosFinais, hoje), nome: `backup-helfone-${dia}.zip`, totalFotos: arquivos.length, falhas: falhas.length, ordens: ordens.length };
}

export async function baixarBackup(onProgress) {
  const r = await montarBackup(onProgress);
  const url = URL.createObjectURL(r.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = r.nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  if (r.falhas === 0) {
    try {
      localStorage.setItem(BACKUP_KEY, String(Date.now()));
    } catch (e) {}
  }
  return r;
}
