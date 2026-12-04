import { avisar, esc, escDeep, checklistTemGrupos, checklistMarcados, imeiResultadoInfo, statusInfo, STORE, LOGO_BASE64, wrapText, limpezaValorTexto, termoLiquidoParagrafos, formatacaoBackupValorTexto, termoFormatacaoParagrafos, termoFormatacaoOpcoes, parseMoney, fmtMoney, PAGAMENTO_LABELS, formatDateBR, itensComTotal, entregaInfo, entregaParagrafos } from "@/lib/ordem";
import { servicosDaOS, fechamentoTitulo, tipoPagamentoLabel } from "@/lib/fechamento";

export function checklistPrintHtml(order, oldLabel) {
  const list = order.checklist || [];
  if (!checklistTemGrupos(order)) {
    const html = list.map((c) => `<div class="item">[${c.checked ? "x" : " "}] ${c.label}</div>`).join("");
    return `<div class="section"><div class="label">${oldLabel}</div>${html || "-"}</div>`;
  }
  const av = checklistMarcados(order, "avaria");
  const ac = checklistMarcados(order, "acessorio");
  return (
    (av.length
      ? `<div class="section"><div class="label">Avarias / estado na entrada</div><div>${av.join("; ")}</div></div>`
      : "") +
    (ac.length
      ? `<div class="section"><div class="label">Acessórios deixados</div><div>${ac.join("; ")}</div></div>`
      : "")
  );
}

export function storeHeaderLines() {
  const eq = "================================";
  return [
    eq,
    STORE.nome,
    `CNPJ: ${STORE.cnpj}`,
    STORE.endereco,
    STORE.cidade,
    `Tel/Whats: ${STORE.telefone}`,
    `Insta: ${STORE.instagram}`,
    eq,
  ];
}

export function storeHeaderHtml() {
  return `
    <div style="text-align:center; margin-bottom:8px; line-height:1.35;">
      <img src="data:image/png;base64,${LOGO_BASE64}" style="max-width:150px; height:auto; margin:0 auto 6px; display:block; image-rendering:pixelated; image-rendering:crisp-edges;" />
      <div style="font-weight:bold; font-size:15px;">${STORE.nome}</div>
      <div style="font-size:12px;">CNPJ ${STORE.cnpj}</div>
      <div style="font-size:12px;">${STORE.endereco}, ${STORE.cidade}</div>
      <div style="font-size:12px;">WhatsApp ${STORE.telefone} · ${STORE.instagram}</div>
    </div>
    <div style="border-top:1px dashed #999; margin-bottom:10px;"></div>
  `;
}

export function storeFooterHtml() {
  return `
    <div style="border-top:1px dashed #999; margin-top:14px; padding-top:6px; text-align:center; font-size:11px; color:#444;">
      ${STORE.site} · Seg a sex 9h–19h · Sáb 9h–16h
    </div>
  `;
}

export function buildFechamentoText(fech) {
  const eq = "================================";
  const W = 32;
  const col = (l, r) => {
    const left = String(l);
    const right = String(r);
    const gap = Math.max(1, W - left.length - right.length);
    return left + " ".repeat(gap) + right;
  };
  const a = fech.atual;
  const lines = [];
  lines.push(...storeHeaderLines());
  lines.push(fechamentoTitulo(fech.tipo).normalize("NFD").replace(/[̀-ͯ]/g, ""));
  lines.push(...wrapText(fech.titulo, W));
  const { data: d, hora: h } = formatDateBR(new Date());
  lines.push(`Emitido: ${d} ${h}`);
  if (fech.emAndamento) lines.push("(periodo em andamento)");
  lines.push(eq);
  lines.push(col("RECEBIDO", `R$ ${fmtMoney(a.total)}`));
  lines.push(col("Consertos pagos", String(a.qtd)));
  lines.push(col("Ticket medio", `R$ ${fmtMoney(a.ticket)}`));
  lines.push(col("OS abertas", String(a.abertas.length)));
  lines.push(col("Periodo anterior", `R$ ${fmtMoney(fech.anterior.total)}`));
  lines.push(eq);
  const formas = Object.entries(a.porForma);
  if (formas.length) {
    lines.push("POR FORMA DE PAGAMENTO");
    formas.forEach(([k, v]) => lines.push(col(`${PAGAMENTO_LABELS[k] || "Outro"} (${v.qtd})`, `R$ ${fmtMoney(v.total)}`)));
    lines.push(eq);
  }
  if (a.servicos.length) {
    lines.push("SERVICOS FEITOS");
    a.servicos.forEach((sv) => {
      const nome = wrapText(`${sv.qtd}x ${sv.nome}`, W - 11);
      lines.push(col(nome[0], `R$ ${fmtMoney(sv.valor)}`));
      nome.slice(1).forEach((l) => lines.push(`   ${l}`));
    });
    lines.push(eq);
  }
  if (a.pagas.length) {
    lines.push("DETALHE");
    a.pagas.forEach((p) => {
      const o = p.ordem;
      const dt = new Date(p.pago_em);
      const quando =
        fech.tipo === "dia"
          ? dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
          : dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      const tag = tipoPagamentoLabel(p);
      lines.push(col(`OS ${o.numero} ${quando}${tag ? " " + tag.split("/")[0] : ""}`, `R$ ${fmtMoney(p.valor)}`));
      lines.push(...wrapText(`${o.cliente || "Cliente"} - ${servicosDaOS(o).map((sv) => sv.nome).join(" + ")}`, W - 2).map((l) => `  ${l}`));
    });
    lines.push(eq);
  } else {
    lines.push("Nenhum pagamento no periodo.");
    lines.push(eq);
  }
  return lines.join("\n");
}

export function printFechamentoThermalDirect(fech) {
  const b64 = btoa(unescape(encodeURIComponent(buildFechamentoText(fech))));
  window.location.href = `rawbt:base64,${b64}`;
}

export function printFechamento(fech, size = "a4") {
  const win = window.open("", "_blank");
  if (!win) {
    avisar("O navegador bloqueou a janela de impressão. Permita pop-ups pra este site e tente de novo.");
    return;
  }
  const a = fech.atual;
  const { data: dataStr, hora: horaStr } = formatDateBR(new Date());
  const linha = (l, r, bold) =>
    `<div class="row${bold ? " total" : ""}"><span>${l}</span><span>${r}</span></div>`;
  const formasHtml = Object.entries(a.porForma)
    .map(([k, v]) => linha(`${PAGAMENTO_LABELS[k] || "Outro"} (${v.qtd})`, `R$ ${fmtMoney(v.total)}`))
    .join("");
  const servHtml = a.servicos
    .map((sv) => linha(`${sv.qtd}x ${esc(sv.nome)}`, `R$ ${fmtMoney(sv.valor)}`))
    .join("");
  const detHtml = a.pagas
    .map((p) => {
      const o = p.ordem;
      const dt = new Date(p.pago_em);
      const quando =
        fech.tipo === "dia"
          ? dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
          : dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      const tag = tipoPagamentoLabel(p);
      return `<div class="det">${linha(`OS #${esc(o.numero)} · ${quando}${tag ? " · " + tag : ""}`, `R$ ${fmtMoney(p.valor)}`)}<div class="muted">${esc(o.cliente || "Cliente")} — ${servicosDaOS(o)
        .map((sv) => esc(sv.nome))
        .join(" + ")} · ${PAGAMENTO_LABELS[p.forma] || "-"}</div></div>`;
    })
    .join("");
  win.document.write(`
    <html>
    <head>
      <title>${fechamentoTitulo(fech.tipo)} - ${fech.titulo}</title>
      <meta charset="utf-8" />
      <style>
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; }
        .titulo { text-align: center; font-weight: bold; font-size: 15px; border-top: 1px dashed #333; border-bottom: 1px dashed #333; padding: 6px 0; margin: 10px 0 4px; }
        .sub { text-align: center; margin-bottom: 10px; font-size: 13px; }
        .section { margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #ddd; }
        .label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 4px; font-weight: 600; }
        .row { display: flex; justify-content: space-between; gap: 8px; font-size: 15px; margin-bottom: 3px; }
        .row span:last-child { white-space: nowrap; }
        .total { font-weight: bold; }
        .det { margin-bottom: 6px; }
        .muted { font-size: 12px; color: #333; }
        ${paperCss(size)}
      </style>
    </head>
    <body>
      ${storeHeaderHtml()}
      <div class="titulo">${fechamentoTitulo(fech.tipo)}</div>
      <div class="sub">${fech.titulo}<br/>Emitido em ${dataStr} ${horaStr}${fech.emAndamento ? " · período em andamento" : ""}</div>

      <div class="section">
        ${linha("Recebido", `R$ ${fmtMoney(a.total)}`, true)}
        ${linha("Consertos pagos", String(a.qtd))}
        ${linha("Ticket médio", `R$ ${fmtMoney(a.ticket)}`)}
        ${linha("OS abertas", String(a.abertas.length))}
        ${linha("Período anterior", `R$ ${fmtMoney(fech.anterior.total)}`)}
      </div>
      ${formasHtml ? `<div class="section"><div class="label">Por forma de pagamento</div>${formasHtml}</div>` : ""}
      ${servHtml ? `<div class="section"><div class="label">Serviços feitos (valor cheio)</div>${servHtml}</div>` : ""}
      <div class="section" style="border-bottom:none;">
        <div class="label">Detalhe</div>
        ${detHtml || "<div>Nenhum pagamento no período.</div>"}
      </div>
      ${storeFooterHtml()}
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function buildReceiptText(order, variant) {
  const sep = "--------------------------------";
  const lines = [];
  lines.push(...storeHeaderLines());
  lines.push(`OS #${order.numero}`);
  if (variant === "interno") {
    lines.push(`Status: ${statusInfo(order.status).label}`);
  }
  lines.push(sep);
  lines.push("CLIENTE");
  lines.push(order.cliente || "");
  if (order.telefone) lines.push(order.telefone);
  if (order.cpf) lines.push(`CPF: ${order.cpf}`);
  if (order.cnpj) lines.push(`CNPJ: ${order.cnpj}`);
  lines.push(sep);
  lines.push("APARELHO");
  lines.push(order.aparelho || "");
  if (order.imei) lines.push(`IMEI: ${order.imei}`);
  if (order.numero_serie) lines.push(`Serie: ${order.numero_serie}`);
  lines.push(order.defeito || "");
  lines.push(sep);
  if (!checklistTemGrupos(order)) {
    lines.push("CHECKLIST");
    (order.checklist || []).forEach((c) => {
      lines.push(`[${c.checked ? "x" : " "}] ${c.label}`);
    });
    lines.push(sep);
  } else {
    const av = checklistMarcados(order, "avaria");
    const ac = checklistMarcados(order, "acessorio");
    if (av.length) {
      lines.push("AVARIAS / ESTADO NA ENTRADA");
      lines.push(...wrapText(av.join("; "), 32));
      lines.push(sep);
    }
    if (ac.length) {
      lines.push("ACESSORIOS DEIXADOS");
      lines.push(...wrapText(ac.join("; "), 32));
      lines.push(sep);
    }
  }
  lines.push(`Orcamento: R$ ${order.orcamento || "-"}`);
  if (order.contato_liquido) {
    lines.push(sep);
    lines.push("APARELHO COM AGUA/LIQUIDO");
    termoLiquidoParagrafos(order).forEach((p) => {
      lines.push(...wrapText(p, 32));
      lines.push("");
    });
    lines.pop();
  }
  if (order.formatacao) {
    lines.push(sep);
    lines.push("FORMATACAO DO EQUIPAMENTO");
    termoFormatacaoParagrafos(order).forEach((p) => {
      lines.push(...wrapText(p, 32));
      lines.push("");
    });
    if (order.formatacao_obs) {
      lines.push(...wrapText(`Itens importantes informados: ${order.formatacao_obs}`, 32));
      lines.push("");
    }
    termoFormatacaoOpcoes(order).forEach((o) => {
      const linhas = wrapText(o.texto, 28);
      lines.push(`[${o.marcado ? "x" : " "}] ${linhas[0]}`);
      linhas.slice(1).forEach((l) => lines.push(`    ${l}`));
    });
  }
  if (variant === "interno") {
    lines.push(`Tecnico: ${order.tecnico || "-"}`);
    lines.push(sep);
    lines.push("OBS:");
    lines.push(order.obs || "-");
  } else {
    lines.push(sep);
    if (order.contato_liquido) {
      lines.push("Ciente e de acordo com a limpeza");
      lines.push("e sua cobranca.");
    }
    if (order.formatacao) {
      lines.push("Ciente e de acordo com a");
      lines.push("formatacao, conforme o termo.");
    }
    lines.push("Declaro estar de acordo com os");
    lines.push("dados e orcamento acima.");
    lines.push("");
    lines.push("Assinatura:");
    lines.push("______________________");
  }
  return lines.join("\n");
}

export function buildPaymentReceiptText(order) {
  const eq = "================================";
  const lines = [];
  lines.push(...storeHeaderLines());
  lines.push("RECIBO DE PRESTACAO DE SERVICO");
  lines.push(eq);
  const now = order.data_pagamento ? new Date(order.data_pagamento) : new Date();
  const { data: dataStr, hora: horaStr } = formatDateBR(now);
  lines.push(`Cupom No: ${order.numero}  Data: ${dataStr} ${horaStr}`);
  lines.push(`Cliente: ${order.cliente || "Cliente Avulso"}`);
  if (order.cpf) lines.push(`CPF: ${order.cpf}`);
  if (order.cnpj) lines.push(`CNPJ: ${order.cnpj}`);
  if (order.tecnico) lines.push(`Operador: ${order.tecnico}`);
  lines.push(eq);
  lines.push("DESCRICAO           QTD  SUBTOT");
  lines.push("--------------------------------");
  const { itens, total } = itensComTotal(order);
  itens.forEach((it) => {
    const desc = (it.descricao || "Servico").slice(0, 18).padEnd(18, " ");
    lines.push(`${desc} 1   R$${it.preco || "-"}`);
  });
  if (order.aparelho) lines.push(`(${order.aparelho})`);
  lines.push("--------------------------------");
  lines.push(`SUBTOTAL: R$ ${total}`);
  lines.push(`TOTAL: R$ ${total}`);
  lines.push(`FORMA PAGTO: ${PAGAMENTO_LABELS[order.forma_pagamento] || "-"}`);
  lines.push(eq);
  lines.push("Obrigado pela preferencia!");
  lines.push(`Garantia de ${order.garantia_dias || "90"} dias contra defeitos de`);
  lines.push("fabricacao. Nao cobre mau uso, quedas,");
  lines.push("umidade ou violacao do produto.");
  lines.push(eq);
  return lines.join("\n");
}

export function buildImeiProofText(order) {
  const eq = "================================";
  const lines = [];
  lines.push(...storeHeaderLines());
  lines.push("COMPROVANTE DE CONFERENCIA DE IMEI");
  lines.push(eq);
  const now = new Date();
  const { data: dataStr, hora: horaStr } = formatDateBR(now);
  lines.push(`Cupom No: ${order.numero}  Data: ${dataStr} ${horaStr}`);
  lines.push(`Cliente: ${order.cliente || "Cliente Avulso"}`);
  lines.push(eq);
  lines.push(`Aparelho: ${order.aparelho || "-"}`);
  if (order.imei) lines.push(`IMEI: ${order.imei}`);
  if (order.numero_serie) lines.push(`Serie: ${order.numero_serie}`);
  lines.push(eq);
  lines.push(`RESULTADO: ${imeiResultadoInfo(order.imei_resultado)?.label || "Nao registrado"}`);
  lines.push(`Conferido por: ${order.imei_conferido_por || "-"}`);
  if (order.imei_conferencia_data) {
    const { data: cd, hora: ch } = formatDateBR(new Date(order.imei_conferencia_data));
    lines.push(`Data/hora: ${cd} ${ch}`);
  }
  lines.push(`Documento apresentado: ${order.imei_documento_apresentado ? "Sim" : "Nao"}`);
  if (order.imei_consulta_resultado) lines.push(`Consulta externa: ${order.imei_consulta_resultado}`);
  if (order.imei_obs) lines.push(`Obs: ${order.imei_obs}`);
  lines.push(eq);
  return lines.join("\n");
}

export function printThermalDirect(order, variant) {
  const text =
    variant === "pagamento"
      ? buildPaymentReceiptText(order)
      : variant === "imei"
      ? buildImeiProofText(order)
      : variant === "entrega"
      ? buildDeliveryTermText(order)
      : buildReceiptText(order, variant);
  const b64 = btoa(unescape(encodeURIComponent(text)));
  window.location.href = `rawbt:base64,${b64}`;
}

export function printPaymentReceipt(order, size = "a4") {
  order = escDeep(order);
  const win = window.open("", "_blank");
  if (!win) {
    avisar("O navegador bloqueou a janela de impressão. Permita pop-ups pra este site e tente de novo.");
    return;
  }
  const now = order.data_pagamento ? new Date(order.data_pagamento) : new Date();
  const { data: dataStr, hora: horaStr } = formatDateBR(now);
  const { itens, total } = itensComTotal(order);
  const itensRows = itens
    .map(
      (it) =>
        `<tr><td class="qtd">1</td><td>${it.descricao || "Serviço"}</td><td class="right">R$ ${it.preco || "-"}</td></tr>`
    )
    .join("");
  win.document.write(`
    <html>
    <head>
      <title>OS #${order.numero} - Recibo</title>
      <meta charset="utf-8" />
      <style>
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body {
          font-family: Arial, Helvetica, sans-serif;
          color: #000;
          margin: 0;
          font-weight: normal;
        }
        .center { text-align: center; }
        .bold { font-weight: bold; }
        .eq { border-top: 1px dashed #333; margin: 8px 0; }
        .titulo {
          text-align: center;
          font-weight: bold;
          font-size: 14px;
          letter-spacing: 0.5px;
          border-top: 1px dashed #333;
          border-bottom: 1px dashed #333;
          padding: 6px 0;
          margin: 10px 0;
        }
        .cliente-info { font-size: 14px; }
        table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 13px; margin: 8px 0; }
        th { text-align: left; font-size: 11px; text-transform: uppercase; border-bottom: 1px solid #000; padding-bottom: 3px; }
        td { padding: 3px 2px 3px 0; word-wrap: break-word; overflow-wrap: break-word; }
        td.qtd, th.qtd { text-align: center; width: 12%; }
        .right { text-align: right; width: 32%; padding-right: 0 !important; }
        .totals { font-size: 14px; margin-top: 6px; width: 100%; }
        .totals .row { display: flex; justify-content: space-between; gap: 8px; }
        .totals .row span:last-child { text-align: right; white-space: nowrap; }
        .totals .total { font-weight: bold; font-size: 16px; border-top: 1px solid #000; margin-top: 4px; padding-top: 4px; }
        .garantia { font-size: 13px; margin-top: 14px; line-height: 1.5; text-align: center; }
        .rodape { text-align: center; font-size: 11px; color: #666; margin-top: 14px; }
        ${paperCss(size)}
      </style>
    </head>
    <body>
      ${storeHeaderHtml()}

      <div class="titulo">RECIBO DE PRESTAÇÃO DE SERVIÇO</div>

      <div class="eq"></div>
      <div class="cliente-info">
        <div>Cupom No: ${order.numero}&nbsp;&nbsp;Data: ${dataStr} ${horaStr}</div>
        <div>Cliente: ${order.cliente || "Cliente Avulso"}</div>
        ${order.cpf ? `<div>CPF: ${order.cpf}</div>` : ""}
        ${order.cnpj ? `<div>CNPJ: ${order.cnpj}</div>` : ""}
        ${order.tecnico ? `<div>Operador: ${order.tecnico}</div>` : ""}
        ${order.aparelho ? `<div>Aparelho: ${order.aparelho}</div>` : ""}
      </div>
      <div class="eq"></div>

      <table>
        <tr><th class="qtd">Qtd</th><th>Descrição</th><th class="right">Valor</th></tr>
        ${itensRows}
      </table>

      <div class="totals">
        <div class="row"><span>Subtotal</span><span>R$ ${total}</span></div>
        <div class="row total"><span>TOTAL</span><span>R$ ${total}</span></div>
        <div class="row" style="margin-top:4px;"><span>Forma de pagamento</span><span>${PAGAMENTO_LABELS[order.forma_pagamento] || "-"}</span></div>
      </div>

      <div class="garantia">
        Garantia de ${order.garantia_dias || "90"} dias contra defeitos de fabricação, contados a partir da data de retirada.
        Não cobre mau uso, quedas, umidade ou violação do produto.
      </div>

      <div class="rodape">Obrigado pela preferência!</div>
      ${storeFooterHtml()}
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function paperCss(size) {
  // Observação: várias impressoras térmicas ignoram a margem do @page e
  // imprimem a largura nominal do rolo "cheia". Por isso a margem de
  // segurança aqui vem do padding do body (que a impressora respeita, por
  // ser conteúdo real), não só do @page margin.
  if (size === "80mm") {
    return `
      @page { size: 80mm auto; margin: 0; }
      * { box-sizing: border-box; }
      body { width: 80mm; padding: 0 3mm; font-size: 14px; }
      h1 { font-size: 16px; }
      .store, .muted { font-size: 12px; }
      .label { font-size: 11px; }
      .row, .item { font-size: 14px; }
      .terms { font-size: 12px; }
      .sign-line { margin-top: 24px !important; font-size: 13px; }
    `;
  }
  if (size === "58mm") {
    return `
      @page { size: 58mm auto; margin: 0; }
      * { box-sizing: border-box; }
      body { width: 58mm; padding: 0 2.5mm; font-size: 12px; }
      h1 { font-size: 14px; }
      .store, .muted { font-size: 11px; }
      .label { font-size: 10px; }
      .row, .item { font-size: 14px; }
      .terms { font-size: 11px; }
      .sign-line { margin-top: 18px !important; font-size: 12px; }
    `;
  }
  return `
    @page { size: A4; margin: 15mm; }
    body { max-width: 480px; padding: 24px; font-size: 15px; }
  `;
}

export function printCustomerReceipt(order, size = "a4") {
  order = escDeep(order);
  const win = window.open("", "_blank");
  if (!win) {
    avisar("O navegador bloqueou a janela de impressão. Permita pop-ups pra este site e tente de novo.");
    return;
  }
  const dataEntrada = order.created_at
    ? new Date(order.created_at).toLocaleDateString("pt-BR")
    : new Date().toLocaleDateString("pt-BR");
  win.document.write(`
    <html>
    <head>
      <title>OS #${order.numero} - Via do cliente</title>
      <meta charset="utf-8" />
      <style>
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body {
          font-family: Arial, Helvetica, sans-serif;
          color: #000;
          margin: 0;
          font-weight: normal;
        }
        h1 { font-size: 21px; margin: 0 0 2px; }
        .store { font-size: 14px; color: #000; margin-bottom: 18px; }
        .section { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #ddd; }
        .label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #000; margin-bottom: 3px; font-weight: 600; }
        .row { display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 3px; }
        .item { font-size: 15px; }
        .terms { font-size: 13px; color: #000; margin: 18px 0; line-height: 1.5; }
        .liquido { border: 2px solid #000; padding: 8px 10px; margin: 14px 0; font-size: 13px; line-height: 1.45; }
        .liquido-title { font-weight: bold; font-size: 14px; margin-bottom: 4px; }
        .liquido p { margin: 0 0 5px; }
        .sign { margin-top: 40px; }
        .sign-line { border-top: 1px solid #111; width: 100%; margin-top: 40px; padding-top: 4px; font-size: 14px; text-align: center; }
        ${paperCss(size)}
      </style>
    </head>
    <body>
      <h1>Helfone - Assistência Técnica e Acessórios</h1>
      <div class="store">Rua Dona Antonia de Queiroz, 439 - Consolação, São Paulo &middot; WhatsApp ${STORE.telefone}<br/>OS #${order.numero} &middot; ${dataEntrada}</div>

      <div class="section">
        <div class="label">Cliente</div>
        <div>${order.cliente || ""}</div>
        <div>${order.telefone || ""}</div>
        ${order.cpf ? `<div>CPF: ${order.cpf}</div>` : ""}
        ${order.cnpj ? `<div>CNPJ: ${order.cnpj}</div>` : ""}
      </div>

      <div class="section">
        <div class="label">Aparelho</div>
        <div>${order.aparelho || ""}</div>
        ${order.imei ? `<div>IMEI: ${order.imei}</div>` : ""}
        ${order.numero_serie ? `<div>Nº de série: ${order.numero_serie}</div>` : ""}
      </div>

      <div class="section">
        <div class="label">Defeito relatado</div>
        <div>${(order.defeito || "-").replace(/\n/g, "<br/>")}</div>
      </div>

      ${checklistPrintHtml(order, "Condição na entrada (checklist)")}

      <div class="section" style="border-bottom:none;">
        <div class="row"><span>Orçamento previsto</span><span>R$ ${order.orcamento || "a definir"}</span></div>
      </div>

      ${
        order.contato_liquido
          ? `<div class="liquido">
        <div class="liquido-title">APARELHO COM CONTATO COM ÁGUA / LÍQUIDO</div>
        ${termoLiquidoParagrafos(order)
          .map((p) => `<p>${p}</p>`)
          .join("")}
      </div>`
          : ""
      }

      ${
        order.formatacao
          ? `<div class="liquido">
        <div class="liquido-title">FORMATAÇÃO DO EQUIPAMENTO</div>
        ${termoFormatacaoParagrafos(order)
          .map((p) => `<p>${p}</p>`)
          .join("")}
        ${order.formatacao_obs ? `<p><b>Itens importantes informados pelo cliente:</b> ${order.formatacao_obs}</p>` : ""}
        ${termoFormatacaoOpcoes(order)
          .map((o) => `<p style="margin-top:6px;"><b>[${o.marcado ? "X" : "&nbsp;&nbsp;"}]</b> ${o.texto}</p>`)
          .join("")}
      </div>`
          : ""
      }

      <div class="terms">
        Declaro estar de acordo com a descrição do aparelho e do defeito relatado acima,
        bem como com o orçamento previsto informado pela loja.${
          order.contato_liquido
            ? " Declaro também estar ciente e de acordo com a limpeza do aparelho e com a sua cobrança, conforme o termo acima."
            : ""
        }${
          order.formatacao
            ? " Declaro também estar ciente e de acordo com a formatação do equipamento, conforme o termo acima, e que a opção sobre o backup foi marcada por mim."
            : ""
        }
      </div>

      <div class="sign">
        <div class="sign-line">Assinatura do cliente</div>
      </div>
      ${storeFooterHtml()}
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function printOrder(order, size = "a4") {
  order = escDeep(order);
  const s = statusInfo(order.status);
  const win = window.open("", "_blank");
  if (!win) {
    avisar("O navegador bloqueou a janela de impressão. Permita pop-ups pra este site e tente de novo.");
    return;
  }
  win.document.write(`
    <html>
    <head>
      <title>OS #${order.numero}</title>
      <meta charset="utf-8" />
      <style>
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body {
          font-family: Arial, Helvetica, sans-serif;
          color: #000;
          margin: 0;
          font-weight: normal;
        }
        h1 { font-size: 21px; margin: 0 0 2px; }
        .muted { color: #000; font-size: 15px; margin-bottom: 18px; }
        .section { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #ddd; }
        .label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #000; margin-bottom: 3px; font-weight: 600; }
        .row { display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 3px; }
        .item { font-size: 15px; }
        ${paperCss(size)}
      </style>
    </head>
    <body>
      <h1>Helfone - Ordem de Serviço #${order.numero}</h1>
      <div class="muted">Status: ${s.label}</div>

      <div class="section">
        <div class="label">Cliente</div>
        <div>${order.cliente || ""}</div>
        <div>${order.telefone || ""}</div>
        ${order.cpf ? `<div>CPF: ${order.cpf}</div>` : ""}
        ${order.cnpj ? `<div>CNPJ: ${order.cnpj}</div>` : ""}
      </div>

      <div class="section">
        <div class="label">Aparelho</div>
        <div>${order.aparelho || ""}</div>
        ${order.imei ? `<div>IMEI: ${order.imei}</div>` : ""}
        ${order.numero_serie ? `<div>Nº de série: ${order.numero_serie}</div>` : ""}
        <div>${(order.defeito || "").replace(/\n/g, "<br/>")}</div>
      </div>

      ${
        order.imei || order.numero_serie
          ? `<div class="section">
        <div class="label">Conferência de IMEI/Série na entrada</div>
        <div>Resultado: ${imeiResultadoInfo(order.imei_resultado)?.label || "Não registrado"}</div>
        ${order.imei_conferido_por ? `<div>Conferido por: ${order.imei_conferido_por}</div>` : ""}
        ${
          order.imei_conferencia_data
            ? `<div>Data/hora: ${new Date(order.imei_conferencia_data).toLocaleString("pt-BR")}</div>`
            : ""
        }
        <div>Documento/nota do aparelho apresentado: ${order.imei_documento_apresentado ? "Sim" : "Não"}</div>
        ${order.imei_consulta_resultado ? `<div>Consulta externa: ${order.imei_consulta_resultado}</div>` : ""}
        ${order.imei_obs ? `<div>Obs.: ${order.imei_obs}</div>` : ""}
      </div>`
          : ""
      }

      ${
        order.contato_liquido
          ? `<div class="section">
        <div class="label">Aparelho com contato com água/líquido</div>
        <div>Limpeza/desoxidação obrigatória antes do diagnóstico. Valor: ${limpezaValorTexto(order)}</div>
      </div>`
          : ""
      }

      ${
        order.formatacao
          ? `<div class="section">
        <div class="label">Formatação do equipamento</div>
        <div>Backup: ${
          order.formatacao_backup === "com_backup"
            ? `SIM (${formatacaoBackupValorTexto(order)})`
            : order.formatacao_backup === "sem_backup"
            ? "NÃO — cliente ciente que perde os dados"
            : "a marcar pelo cliente na assinatura"
        }</div>
        ${order.formatacao_obs ? `<div>Itens importantes: ${order.formatacao_obs}</div>` : ""}
      </div>`
          : ""
      }

      ${checklistPrintHtml(order, "Checklist")}

      <div class="section">
        <div class="row"><span>Orçamento</span><span>R$ ${order.orcamento || "-"}</span></div>
        <div class="row"><span>Técnico</span><span>${order.tecnico || "-"}</span></div>
      </div>

      <div class="section" style="border-bottom:none;">
        <div class="label">Observações</div>
        <div>${(order.obs || "-").replace(/\n/g, "<br/>")}</div>
      </div>
      ${storeFooterHtml()}
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function buildDeliveryTermText(order) {
  const eq = "================================";
  const info = entregaInfo(order);
  const lines = [];
  lines.push(...storeHeaderLines());
  lines.push("TERMO DE ENTREGA DO APARELHO");
  lines.push(eq);
  const { data: d, hora: h } = formatDateBR(new Date());
  lines.push(`OS No: ${order.numero}  Saida: ${d} ${h}`);
  lines.push(`Cliente: ${order.cliente || "Cliente Avulso"}`);
  if (order.telefone) lines.push(order.telefone);
  if (order.cpf) lines.push(`CPF: ${order.cpf}`);
  if (order.cnpj) lines.push(`CNPJ: ${order.cnpj}`);
  lines.push(eq);
  lines.push(`Aparelho: ${order.aparelho || "-"}`);
  if (order.imei) lines.push(`IMEI: ${order.imei}`);
  if (order.numero_serie) lines.push(`Serie: ${order.numero_serie}`);
  lines.push(eq);
  lines.push("SITUACAO NA SAIDA");
  lines.push(`[${info.semReparo ? " " : "x"}] Entregue com reparo concluido`);
  if (info.semReparo) {
    lines.push("[x] Devolvido SEM reparo -");
    lines.push("    orcamento nao aprovado");
  } else {
    lines.push("[ ] Devolvido SEM reparo");
  }
  lines.push(eq);
  lines.push("SERVICOS / VALORES");
  info.linhas.forEach((l) => {
    lines.push(...wrapText(l.desc, 32));
    if (l.valor) lines.push(`   ${l.valor}`);
  });
  if (info.semReparo && info.orcamento) {
    lines.push(`Reparo orcado (nao realizado):`);
    lines.push(`   ${info.orcamento} - nao cobrado`);
  }
  lines.push(`TOTAL A PAGAR: ${info.total}`);
  lines.push(eq);
  entregaParagrafos(order).forEach((p) => {
    lines.push(...wrapText(p, 32));
    lines.push("");
  });
  lines.push("");
  lines.push("______________________");
  lines.push("Assinatura do cliente");
  lines.push("");
  lines.push("[ ] Cliente recusou-se a assinar");
  lines.push("");
  lines.push("______________________");
  lines.push("Assinatura do atendente");
  return lines.join("\n");
}

export function printDeliveryTerm(order, size = "a4") {
  order = escDeep(order);
  const win = window.open("", "_blank");
  if (!win) {
    avisar("O navegador bloqueou a janela de impressão. Permita pop-ups pra este site e tente de novo.");
    return;
  }
  const info = entregaInfo(order);
  const { data: dataStr, hora: horaStr } = formatDateBR(new Date());
  const linhasHtml = info.linhas
    .map((l) => `<div class="row"><span>${l.desc}</span><span>${l.valor}</span></div>`)
    .join("");
  win.document.write(`
    <html>
    <head>
      <title>OS #${order.numero} - Termo de entrega</title>
      <meta charset="utf-8" />
      <style>
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-weight: normal; }
        .titulo { text-align: center; font-weight: bold; font-size: 15px; border-top: 1px dashed #333; border-bottom: 1px dashed #333; padding: 6px 0; margin: 10px 0; }
        .section { margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #ddd; }
        .label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 3px; font-weight: 600; }
        .row { display: flex; justify-content: space-between; gap: 8px; font-size: 15px; margin-bottom: 3px; }
        .row span:last-child { white-space: nowrap; }
        .total { font-weight: bold; margin-top: 5px; }
        .box { border: 2px solid #000; padding: 8px 10px; margin: 12px 0; font-size: 13px; line-height: 1.45; }
        .box-title { font-weight: bold; font-size: 14px; margin-bottom: 4px; }
        .box p { margin: 0 0 5px; }
        .sign-line { border-top: 1px solid #111; width: 100%; margin-top: 40px; padding-top: 4px; font-size: 14px; text-align: center; }
        .recusa { margin-top: 16px; font-size: 14px; }
        ${paperCss(size)}
      </style>
    </head>
    <body>
      ${storeHeaderHtml()}

      <div class="titulo">TERMO DE ENTREGA DO APARELHO</div>
      <div style="text-align:center; margin-bottom:10px;">OS #${order.numero} &middot; Saída em ${dataStr} ${horaStr}</div>

      <div class="section">
        <div class="label">Cliente</div>
        <div>${order.cliente || "Cliente Avulso"}</div>
        ${order.telefone ? `<div>${order.telefone}</div>` : ""}
        ${order.cpf ? `<div>CPF: ${order.cpf}</div>` : ""}
        ${order.cnpj ? `<div>CNPJ: ${order.cnpj}</div>` : ""}
      </div>

      <div class="section">
        <div class="label">Aparelho</div>
        <div>${order.aparelho || "-"}</div>
        ${order.imei ? `<div>IMEI: ${order.imei}</div>` : ""}
        ${order.numero_serie ? `<div>Nº de série: ${order.numero_serie}</div>` : ""}
      </div>

      <div class="section">
        <div class="label">Situação na saída</div>
        <div>[${info.semReparo ? "&nbsp;&nbsp;" : "x"}] Entregue com o reparo concluído</div>
        <div${info.semReparo ? ' style="font-weight:bold;"' : ""}>[${info.semReparo ? "x" : "&nbsp;&nbsp;"}] Devolvido SEM reparo — orçamento do reparo não aprovado pelo cliente</div>
      </div>

      <div class="section">
        <div class="label">Serviços realizados / valores</div>
        ${linhasHtml}
        ${
          info.semReparo && info.orcamento
            ? `<div class="row"><span>Reparo orçado em ${info.orcamento} (não realizado)</span><span>não cobrado</span></div>`
            : ""
        }
        <div class="row total"><span>TOTAL A PAGAR</span><span>${info.total}</span></div>
      </div>

      <div class="box">
        <div class="box-title">DECLARAÇÃO</div>
        ${entregaParagrafos(order)
          .map((p) => `<p>${p}</p>`)
          .join("")}
      </div>

      <div class="sign-line">Assinatura do cliente</div>

      <div class="recusa">
        [&nbsp;&nbsp;] Cliente recusou-se a assinar este termo.
        <div class="sign-line" style="margin-top:30px;">Assinatura do atendente (Helfone)</div>
      </div>
      ${storeFooterHtml()}
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function printImeiProof(order, size = "a4") {
  order = escDeep(order);
  const win = window.open("", "_blank");
  if (!win) {
    avisar("O navegador bloqueou a janela de impressão. Permita pop-ups pra este site e tente de novo.");
    return;
  }
  const { data: dataStr, hora: horaStr } = formatDateBR(new Date());
  const conferenciaData = order.imei_conferencia_data
    ? formatDateBR(new Date(order.imei_conferencia_data))
    : null;
  win.document.write(`
    <html>
    <head>
      <title>OS #${order.numero} - Comprovante de conferência de IMEI</title>
      <meta charset="utf-8" />
      <style>
        * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-weight: normal; }
        .titulo {
          text-align: center;
          font-weight: bold;
          font-size: 14px;
          letter-spacing: 0.5px;
          border-top: 1px dashed #333;
          border-bottom: 1px dashed #333;
          padding: 6px 0;
          margin: 10px 0;
        }
        .eq { border-top: 1px dashed #333; margin: 8px 0; }
        .label { font-size: 11px; text-transform: uppercase; color: #333; margin-bottom: 2px; font-weight: 600; }
        .linha { margin-bottom: 6px; }
        .resultado {
          text-align: center;
          font-weight: bold;
          font-size: 15px;
          border: 1px solid #000;
          padding: 6px;
          margin: 10px 0;
        }
        .rodape { text-align: center; font-size: 11px; color: #666; margin-top: 14px; }
        ${paperCss(size)}
      </style>
    </head>
    <body>
      ${storeHeaderHtml()}

      <div class="titulo">COMPROVANTE DE CONFERÊNCIA DE IMEI</div>

      <div class="linha">Cupom No: ${order.numero}&nbsp;&nbsp;Data: ${dataStr} ${horaStr}</div>
      <div class="linha">Cliente: ${order.cliente || "Cliente Avulso"}</div>
      ${order.cpf ? `<div class="linha">CPF: ${order.cpf}</div>` : ""}
      ${order.cnpj ? `<div class="linha">CNPJ: ${order.cnpj}</div>` : ""}
      <div class="eq"></div>

      <div class="label">Aparelho</div>
      <div class="linha">${order.aparelho || "-"}</div>
      ${order.imei ? `<div class="linha">IMEI: ${order.imei}</div>` : ""}
      ${order.numero_serie ? `<div class="linha">Nº de série: ${order.numero_serie}</div>` : ""}
      <div class="eq"></div>

      <div class="resultado">${imeiResultadoInfo(order.imei_resultado)?.label || "Não registrado"}</div>

      <div class="label">Conferido por</div>
      <div class="linha">${order.imei_conferido_por || "-"}</div>

      <div class="label">Data/hora da conferência</div>
      <div class="linha">${conferenciaData ? `${conferenciaData.data} ${conferenciaData.hora}` : "-"}</div>

      <div class="label">Documento/nota do aparelho apresentado</div>
      <div class="linha">${order.imei_documento_apresentado ? "Sim" : "Não"}</div>

      ${
        order.imei_consulta_resultado
          ? `<div class="label">Resultado da consulta externa</div><div class="linha">${order.imei_consulta_resultado}</div>`
          : ""
      }

      ${order.imei_obs ? `<div class="label">Observação</div><div class="linha">${order.imei_obs}</div>` : ""}

      ${
        (order.imei_consulta_fotos || []).length > 0
          ? `<div class="eq"></div><div class="label">Print da consulta anexado</div><div class="linha">${order.imei_consulta_fotos.length} imagem(ns) salva(s) no sistema</div>`
          : ""
      }

      <div class="eq"></div>
      <div class="rodape">Documento interno da loja — conferência realizada na entrada do aparelho.</div>
      ${storeFooterHtml()}
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}
