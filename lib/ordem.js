export const STATUS = [
  { id: "avaliacao", label: "Aguardando avaliação", dot: "bg-zinc-400", border: "border-l-zinc-400", text: "text-zinc-300" },
  { id: "peca", label: "Aguardando peça", dot: "bg-sky-500", border: "border-l-sky-500", text: "text-sky-400" },
  { id: "conserto", label: "Em conserto", dot: "bg-amber-500", border: "border-l-amber-500", text: "text-amber-400" },
  { id: "pronto", label: "Pronto", dot: "bg-emerald-500", border: "border-l-emerald-500", text: "text-emerald-400" },
  { id: "entregue", label: "Entregue", dot: "bg-zinc-600", border: "border-l-zinc-700", text: "text-zinc-500" },
  { id: "cancelado", label: "Cancelado", dot: "bg-red-500", border: "border-l-red-500", text: "text-red-400" },
];

export const CHECKLIST_AVARIAS = [
  "Tela quebrada",
  "Tela trincada",
  "Tela com riscos",
  "Manchas / linhas na tela",
  "Carcaça riscada",
  "Carcaça amassada",
  "Traseira quebrada",
  "Sem tampa traseira",
  "Câmera quebrada",
  "Bateria inchada",
  "Não liga",
  "Entrou desligado (não testado)",
  "Molhado / oxidado",
  "Botão com defeito",
  "Bloqueado (senha / iCloud / conta Google)",
  "Já foi aberto antes",
];

export const CHECKLIST_ACESSORIOS = ["Capa", "Carregador", "Chip", "Cartão de memória", "Caixa"];

export const DEFAULT_CHECKLIST = [
  ...CHECKLIST_AVARIAS.map((label) => ({ label, grupo: "avaria" })),
  ...CHECKLIST_ACESSORIOS.map((label) => ({ label, grupo: "acessorio" })),
].map((c, i) => ({ id: `d${i}`, label: c.label, grupo: c.grupo, checked: false }));

export function checklistTemGrupos(order) {
  return (order.checklist || []).some((c) => c.grupo);
}

export function checklistMarcados(order, grupo) {
  return (order.checklist || []).filter((c) => c.checked && (c.grupo || "avaria") === grupo).map((c) => c.label);
}

export const MAX_PHOTOS = 6;

export const IMEI_RESULTADO = [
  { id: "registrado_entrada", label: "Registrado na entrada", dot: "bg-zinc-400" },
  { id: "sem_restricao", label: "Sem restrição", dot: "bg-emerald-500" },
  { id: "suspeito", label: "Suspeito", dot: "bg-red-500" },
];

export function imeiResultadoInfo(id) {
  return IMEI_RESULTADO.find((r) => r.id === id) || null;
}

export function statusInfo(id) {
  return STATUS.find((s) => s.id === id) || STATUS[0];
}

export function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function emptyOrder() {
  return {
    id: "",
    numero: 0,
    cliente: "",
    telefone: "",
    cpf: "",
    cnpj: "",
    aparelho: "",
    imei: "",
    numero_serie: "",
    imei_conferencia_data: "",
    imei_conferido_por: "",
    imei_resultado: "",
    imei_documento_apresentado: false,
    imei_obs: "",
    imei_consulta_resultado: "",
    imei_consulta_fotos: [],
    docs_assinados: [],
    defeito: "",
    contato_liquido: false,
    limpeza_valor: "",
    formatacao: false,
    formatacao_backup: "",
    formatacao_backup_valor: "",
    formatacao_obs: "",
    saida_tipo: "",
    saida_servicos: "",
    saida_valor_devido: "",
    senha: "",
    orcamento: "",
    servico: "",
    itens_servico: [],
    orcamento_aprovado: false,
    forma_pagamento: "",
    valor_pago: "",
    garantia_dias: "90",
    data_pagamento: "",
    tecnico: "",
    status: "avaliacao",
    obs: "",
    checklist: DEFAULT_CHECKLIST.map((c) => ({ ...c, id: uid() })),
    entry_photos: [],
    exit_photos: [],
    status_history: [],
  };
}

export function compressImage(file, maxDim = 900, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function formatCpf(value) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const p1 = digits.slice(0, 3);
  const p2 = digits.slice(3, 6);
  const p3 = digits.slice(6, 9);
  const p4 = digits.slice(9, 11);
  let out = p1;
  if (p2) out += "." + p2;
  if (p3) out += "." + p3;
  if (p4) out += "-" + p4;
  return out;
}

export function formatCnpj(value) {
  const digits = value.replace(/\D/g, "").slice(0, 14);
  const p1 = digits.slice(0, 2);
  const p2 = digits.slice(2, 5);
  const p3 = digits.slice(5, 8);
  const p4 = digits.slice(8, 12);
  const p5 = digits.slice(12, 14);
  let out = p1;
  if (p2) out += "." + p2;
  if (p3) out += "." + p3;
  if (p4) out += "/" + p4;
  if (p5) out += "-" + p5;
  return out;
}

export function normalizePhoneBR(raw) {
  const text = (raw || "").trim();
  let digits = text.replace(/\D/g, "");
  if (!digits) return "";
  // Número internacional: com "+" na frente (ou prefixo 00) vale o código de país digitado.
  if (text.startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.replace(/^0+/, "");
  if (digits.startsWith("0")) {
    digits = digits.replace(/^0+/, "");
  }
  if (digits.startsWith("55") && digits.length > 11) {
    return digits;
  }
  // Número brasileiro tem no máximo 11 dígitos (DDD + 9 dígitos); mais que isso já traz código de país.
  if (digits.length >= 12) return digits;
  return `55${digits}`;
}

export function whatsappLink(order, origin) {
  const s = statusInfo(order.status);
  const withCountry = normalizePhoneBR(order.telefone);
  if (!withCountry) return null;
  const trackUrl = origin && order.id ? `${origin}/acompanhar/${order.id}` : "";
  const pendingApproval =
    order.orcamento && !order.orcamento_aprovado && order.status !== "cancelado";

  if (order.status === "pronto") {
    const nome = String(order.cliente || "").trim().split(/\s+/)[0];
    const msg = `Olá${nome ? " " + nome : ""}! Seu ${order.aparelho || "aparelho"} (OS #${order.numero}) está pronto para retirada. 😊`;
    return `https://wa.me/${withCountry}?text=${encodeURIComponent(msg)}`;
  }

  let msg = `Olá ${order.cliente || ""}! Sobre o seu ${order.aparelho || "aparelho"} (OS #${order.numero}): status atual é "${s.label}".`;

  if (pendingApproval && trackUrl) {
    msg += ` O orçamento ficou em R$ ${order.orcamento}. Pra aprovar ou recusar o serviço, é só tocar aqui: ${trackUrl}`;
  } else if (trackUrl) {
    msg += ` Acompanhe por aqui: ${trackUrl}`;
  }

  return `https://wa.me/${withCountry}?text=${encodeURIComponent(msg)}`;
}

export function exportCsv(orders) {
  const headers = ["numero", "cliente", "telefone", "cpf", "cnpj", "aparelho", "imei", "numero_serie", "imei_resultado", "defeito", "status", "orcamento", "tecnico", "criado_em"];
  const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = orders.map((o) =>
    [
      o.numero,
      o.cliente,
      o.telefone,
      o.cpf,
      o.cnpj,
      o.aparelho,
      o.imei,
      o.numero_serie,
      imeiResultadoInfo(o.imei_resultado)?.label || "",
      o.defeito,
      statusInfo(o.status).label,
      o.orcamento,
      o.tecnico,
      o.created_at,
    ]
      .map(escape)
      .join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ordens-helfone-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export const STORE = {
  nome: "HELFONE ASSISTENCIA",
  cnpj: "27.474.624/0001-05",
  endereco: "Rua Dona Antonia de Queiroz, 439 - Consolação",
  cidade: "São Paulo",
  telefone: "(11) 92735-3944",
  site: "helfone.com.br",
  instagram: "@helfone1",
};

export const LOGO_BASE64 =
  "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";

export function wrapText(text, width) {
  const words = String(text)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/\s+/);
  const lines = [];
  let cur = "";
  words.forEach((w) => {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= width) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  });
  if (cur) lines.push(cur);
  return lines;
}

export function limpezaValorTexto(order) {
  const v = String(order.limpeza_valor || "").trim();
  return v ? `R$ ${v}` : "a ser informado pela loja antes do serviço";
}

export function termoLiquidoParagrafos(order) {
  return [
    "O cliente declara que o aparelho teve contato com água ou outro líquido.",
    "Nesse caso é obrigatório, antes de qualquer diagnóstico, fazer a limpeza, secagem e desoxidação da placa, pois não é possível testar um aparelho molhado.",
    `Esse serviço de limpeza é cobrado à parte, ${
      String(order.limpeza_valor || "").trim()
        ? `no valor de R$ ${String(order.limpeza_valor).trim()}`
        : "em valor a ser informado pela loja antes do serviço"
    }, e é devido mesmo que o cliente não aprove o orçamento do conserto depois.`,
    "Após a limpeza a loja informa o diagnóstico e o orçamento do reparo. Líquido pode causar danos progressivos ou irreversíveis, e a loja não garante a recuperação do aparelho.",
  ];
}

export function formatacaoBackupValorTexto(order) {
  const v = String(order.formatacao_backup_valor || "").trim();
  return v ? `R$ ${v}` : "valor a combinar com a loja";
}

export function termoFormatacaoParagrafos(order) {
  return [
    "O cliente solicitou a formatação do equipamento. FORMATAR É APAGAR TUDO: arquivos, documentos, fotos, programas, senhas salvas, configurações e licenças, inclusive certificado digital, e-mails e contas instalados no computador.",
    `O backup (cópia dos dados) NÃO está incluso na formatação. É um serviço opcional, cobrado à parte (${formatacaoBackupValorTexto(order)}). Sem backup, os dados apagados podem não ser recuperáveis.`,
    "Após a formatação, programas, licenças e certificados do cliente devem ser reinstalados ou emitidos novamente pelo próprio cliente, salvo se combinado com a loja.",
  ];
}

export function termoFormatacaoOpcoes(order) {
  const b = order.formatacao_backup;
  return [
    { marcado: b === "com_backup", texto: `QUERO o backup antes de formatar (${formatacaoBackupValorTexto(order)})` },
    { marcado: b === "sem_backup", texto: "NÃO quero o backup. Estou ciente de que todos os dados serão apagados." },
  ];
}

export function parseMoney(v) {
  let t = String(v ?? "").replace(/[^\d,.-]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return parseFloat(t) || 0;
}

export function fmtMoney(n) {
  return (Number(n) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const PAGAMENTO_LABELS = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  debito: "Cartão débito",
  credito: "Cartão crédito",
};

export function formatDateBR(date) {
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = date.getFullYear();
  const h = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return { data: `${d}/${m}/${y}`, hora: `${h}:${min}` };
}

export function itensComTotal(order) {
  const itens = (order.itens_servico || []).filter((it) => it.descricao || it.preco);
  if (itens.length > 0) {
    const total = itens.reduce((sum, it) => sum + (parseFloat(String(it.preco).replace(",", ".")) || 0), 0);
    return { itens, total: total.toFixed(2).replace(".", ",") };
  }
  return {
    itens: [{ descricao: order.servico || order.aparelho || "Serviço", preco: order.valor_pago || "0" }],
    total: order.valor_pago || "-",
  };
}

export function entregaInfo(order) {
  const semReparo = order.saida_tipo === "sem_reparo";
  const rs = (v) => {
    const t = String(v || "").trim();
    return t ? `R$ ${t}` : "";
  };
  if (semReparo) {
    const desc =
      (order.saida_servicos || "").trim() ||
      (order.contato_liquido
        ? "Limpeza, secagem e desoxidação (aparelho com líquido)"
        : "Diagnóstico / serviço executado");
    const valor = rs(order.saida_valor_devido) || rs(order.limpeza_valor);
    return {
      semReparo,
      linhas: [{ desc, valor: valor || "a informar" }],
      total: valor || "a informar",
      orcamento: rs(order.orcamento),
    };
  }
  const { itens, total } = itensComTotal(order);
  return {
    semReparo,
    linhas: itens.map((it) => ({ desc: it.descricao || "Serviço", valor: it.preco ? `R$ ${it.preco}` : "" })),
    total: total && total !== "-" ? `R$ ${total}` : "-",
    orcamento: "",
  };
}

export function entregaParagrafos(order) {
  if (order.saida_tipo === "sem_reparo") {
    const p = ["Recebi de volta o aparelho acima descrito, sem reparo, nas condições em que se encontra."];
    if (order.contato_liquido) {
      p.push(
        "O aparelho deu entrada com contato com água/líquido. Para o diagnóstico foi necessário realizar a limpeza, secagem e desoxidação da placa, serviço já executado e indicado acima. O reparo orçado não foi aprovado e, por isso, não foi realizado."
      );
      p.push(
        "A loja não se responsabiliza por falhas, perda de dados ou funções do aparelho decorrentes do dano por líquido anterior à entrada."
      );
    } else {
      p.push("O reparo orçado não foi aprovado e, por isso, não foi realizado. Os serviços já executados estão indicados acima.");
    }
    return p;
  }
  return [
    "Recebi o aparelho acima descrito com o reparo concluído, tendo conferido o funcionamento no ato da entrega.",
    `Garantia de ${order.garantia_dias || "90"} dias contra defeitos de fabricação do serviço/peça. Não cobre mau uso, quedas, umidade ou violação do produto.`,
  ];
}

// Protege o HTML das impressões: texto digitado (nome, defeito, obs...) nunca vira código.
export function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escDeep(v) {
  if (typeof v === "string") return esc(v);
  if (Array.isArray(v)) return v.map(escDeep);
  if (v && typeof v === "object") {
    const out = {};
    for (const k of Object.keys(v)) out[k] = escDeep(v[k]);
    return out;
  }
  return v;
}

// Aviso rápido na tela (substitui o alert do navegador). A tela principal escuta este evento.
export function avisar(msg) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("helfone-toast", { detail: msg }));
}
