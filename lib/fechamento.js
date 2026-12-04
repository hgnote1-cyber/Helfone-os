import { parseMoney, fmtMoney, PAGAMENTO_LABELS } from "@/lib/ordem";

export function periodoRange(tipo, offset = 0, base = new Date()) {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  let start;
  let end;
  if (tipo === "dia") {
    start = new Date(d);
    start.setDate(d.getDate() + offset);
    end = new Date(start);
    end.setDate(start.getDate() + 1);
  } else if (tipo === "semana") {
    const dow = (d.getDay() + 6) % 7;
    start = new Date(d);
    start.setDate(d.getDate() - dow + offset * 7);
    end = new Date(start);
    end.setDate(start.getDate() + 7);
  } else {
    start = new Date(d.getFullYear(), d.getMonth() + offset, 1);
    end = new Date(d.getFullYear(), d.getMonth() + offset + 1, 1);
  }
  return { start, end };
}

export function periodoLabel(tipo, offset, base = new Date()) {
  const { start, end } = periodoRange(tipo, offset, base);
  const dm = (dt) => `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`;
  if (tipo === "dia") {
    const nome = start.toLocaleDateString("pt-BR", { weekday: "long" });
    const data = start.toLocaleDateString("pt-BR");
    if (offset === 0) return `Hoje, ${nome} ${data}`;
    if (offset === -1) return `Ontem, ${nome} ${data}`;
    return `${nome} ${data}`;
  }
  if (tipo === "semana") {
    const last = new Date(end);
    last.setDate(end.getDate() - 1);
    return `Semana de ${dm(start)} a ${dm(last)}/${last.getFullYear()}`;
  }
  return start.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

export function periodoLabelCurto(tipo, offset, base = new Date()) {
  const { start } = periodoRange(tipo, offset, base);
  const dd = String(start.getDate()).padStart(2, "0");
  const mm = String(start.getMonth() + 1).padStart(2, "0");
  if (tipo === "mes") return `${mm}/${String(start.getFullYear()).slice(2)}`;
  return `${dd}/${mm}`;
}

export function servicosDaOS(o) {
  const itens = (o.itens_servico || []).filter((it) => (it.descricao || "").trim() || it.preco);
  if (itens.length > 0) {
    return itens.map((it) => ({ nome: (it.descricao || "").trim() || "Serviço", valor: parseMoney(it.preco) }));
  }
  const nome = (o.servico || "").trim() || "Serviço não detalhado";
  return [{ nome, valor: parseMoney(o.valor_pago) }];
}

// Pagamentos efetivos: usa a tabela `pagamentos`; se ela ainda não existir
// (null), deriva um pagamento por OS paga, como era antes.
export function pagamentosEfetivos(orders, pagamentos) {
  if (Array.isArray(pagamentos)) return pagamentos;
  return (orders || [])
    .filter((o) => o.data_pagamento && parseMoney(o.valor_pago) > 0)
    .map((o) => ({
      id: `o-${o.id}`,
      ordem_id: o.id,
      valor: parseMoney(o.valor_pago),
      forma: o.forma_pagamento || "",
      pago_em: o.data_pagamento,
      tipo: "pagamento",
      principal: true,
    }));
}

export function tipoPagamentoLabel(p) {
  if (p.tipo === "estorno") return "Estorno";
  if (p.tipo === "sinal") return "Sinal/parcial";
  return "";
}

export function resumoPeriodo(orders, pagamentos, start, end) {
  const t0 = start.getTime();
  const t1 = end.getTime();
  const dentro = (v) => {
    if (!v) return false;
    const t = new Date(v).getTime();
    return t >= t0 && t < t1;
  };
  const porId = {};
  (orders || []).forEach((o) => {
    porId[o.id] = o;
  });

  const rows = pagamentosEfetivos(orders, pagamentos)
    .filter((p) => dentro(p.pago_em))
    .map((p) => ({ ...p, valor: Number(p.valor) || 0, ordem: porId[p.ordem_id] || {} }))
    .sort((a, b) => new Date(b.pago_em) - new Date(a.pago_em));

  const total = rows.reduce((sum, p) => sum + p.valor, 0);
  const principais = rows.filter((p) => p.principal);
  const valorCheio = principais.reduce((sum, p) => sum + parseMoney(p.ordem.valor_pago), 0);
  const abertas = (orders || []).filter((o) => dentro(o.created_at));

  const porForma = {};
  rows.forEach((p) => {
    const k = p.forma || "outro";
    if (!porForma[k]) porForma[k] = { total: 0, qtd: 0 };
    porForma[k].total += p.valor;
    porForma[k].qtd += 1;
  });

  const tally = {};
  principais.forEach((p) => {
    servicosDaOS(p.ordem).forEach((sv) => {
      if (!tally[sv.nome]) tally[sv.nome] = { qtd: 0, valor: 0 };
      tally[sv.nome].qtd += 1;
      tally[sv.nome].valor += sv.valor;
    });
  });
  const servicos = Object.entries(tally)
    .map(([nome, v]) => ({ nome, ...v }))
    .sort((a, b) => b.qtd - a.qtd || b.valor - a.valor);

  return {
    pagas: rows, // todos os recebimentos do período (inclui sinais e estornos)
    total, // dinheiro que entrou no caixa (estornos descontados)
    qtd: principais.length, // consertos concluídos e pagos
    ticket: principais.length ? valorCheio / principais.length : 0, // valor médio por conserto
    abertas,
    porForma,
    servicos,
  };
}

export function montarFechamento(orders, pagamentos, tipo, offset, base = new Date()) {
  const { start, end } = periodoRange(tipo, offset, base);
  const atual = resumoPeriodo(orders, pagamentos, start, end);
  const ant = periodoRange(tipo, offset - 1, base);
  const anterior = resumoPeriodo(orders, pagamentos, ant.start, ant.end);
  return {
    tipo,
    offset,
    titulo: periodoLabel(tipo, offset, base),
    emAndamento: offset === 0,
    start,
    end,
    atual,
    anterior,
  };
}

// Opções de janela do gráfico, por tipo de período.
export const JANELAS = {
  dia: [7, 15, 30],
  semana: [4, 8, 12],
  mes: [3, 6, 12],
};
export const JANELA_UNIDADE = { dia: "dias", semana: "semanas", mes: "meses" };

// Série de n períodos. A janela fica ancorada no período atual; só anda para trás
// se você navegar para um período mais antigo do que ela mostra.
export function tendenciaPeriodos(orders, pagamentos, tipo, offset, base = new Date(), n = JANELAS[tipo][0]) {
  const fim = offset < -(n - 1) ? Math.min(0, offset + n - 1) : 0;
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const off = fim - i;
    const { start, end } = periodoRange(tipo, off, base);
    const r = resumoPeriodo(orders, pagamentos, start, end);
    out.push({ offset: off, label: periodoLabelCurto(tipo, off, base), total: r.total, qtd: r.qtd });
  }
  return out;
}

export function variacao(atual, anterior) {
  if (!anterior) return atual > 0 ? { novo: true } : { zero: true };
  const pct = ((atual - anterior) / anterior) * 100;
  return { pct, diff: atual - anterior };
}

export function fechamentoTitulo(tipo) {
  return tipo === "dia" ? "FECHAMENTO DO DIA" : tipo === "semana" ? "FECHAMENTO DA SEMANA" : "FECHAMENTO DO MÊS";
}

export function exportFechamentoCsv(fech) {
  const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const headers = ["data_pagamento", "os", "cliente", "aparelho", "servicos", "forma_pagamento", "tipo", "valor"];
  const rows = fech.atual.pagas.map((p) =>
    [
      new Date(p.pago_em).toLocaleString("pt-BR"),
      p.ordem.numero,
      p.ordem.cliente,
      p.ordem.aparelho,
      servicosDaOS(p.ordem)
        .map((sv) => sv.nome)
        .join(" + "),
      PAGAMENTO_LABELS[p.forma] || "",
      tipoPagamentoLabel(p) || "Pagamento",
      fmtMoney(p.valor),
    ]
      .map(escape)
      .join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fechamento-${fech.tipo}-${fech.start.toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
