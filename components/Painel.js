"use client";

import { useRef, useState } from "react";
import { STATUS, parseMoney, fmtMoney, PAGAMENTO_LABELS } from "@/lib/ordem";
import {
  montarFechamento,
  tendenciaPeriodos,
  JANELAS,
  JANELA_UNIDADE,
  periodoLabel,
  variacao,
  servicosDaOS,
  tipoPagamentoLabel,
  exportFechamentoCsv,
} from "@/lib/fechamento";
import { printFechamento } from "@/lib/impressao";

const ABAS = [
  { id: "dia", label: "Dia" },
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
];
const VS = { dia: "ontem", semana: "sem. anterior", mes: "mês anterior" };
const UNIDADE = { dia: "dia", semana: "semana", mes: "mês" };

// Comparação curta, sempre numa linha só (para os cartões não mudarem de altura).
function Delta({ atual, anterior, money, vs, detalhe }) {
  const v = variacao(atual, anterior);
  const base = "text-sm mt-1 whitespace-nowrap overflow-hidden text-ellipsis";
  if (v.zero) return <p className={`${base} text-zinc-400`}>sem movimento</p>;
  if (v.novo) return <p className={`${base} text-emerald-400`}>{vs}: sem vendas</p>;
  if (Math.abs(v.diff) < 0.005) return <p className={`${base} text-zinc-400`}>= igual a {vs}</p>;
  const up = v.diff >= 0;
  return (
    <p className={`${base} ${up ? "text-emerald-400" : "text-red-400"}`}>
      {up ? "▲" : "▼"} {Math.abs(v.pct).toFixed(0)}% vs {vs}
      {detalhe ? ` (R$ ${fmtMoney(anterior)})` : ""}
    </p>
  );
}

// Bloco que abre e fecha. Vem fechado, para o Painel não ficar poluído.
function Secao({ titulo, resumo, aberto, onToggle, children }) {
  return (
    <div className="border border-zinc-800 rounded-lg">
      <button onClick={onToggle} className="w-full flex items-center justify-between gap-3 px-3 py-3 text-left">
        <span className="text-base text-zinc-100">{titulo}</span>
        <span className="flex items-center gap-2 text-sm text-zinc-400">
          {resumo}
          <span aria-hidden="true">{aberto ? "▲" : "▼"}</span>
        </span>
      </button>
      {aberto && <div className="px-3 pb-3 space-y-1.5 border-t border-zinc-800 pt-3">{children}</div>}
    </div>
  );
}

export default function Painel({ orders, pagamentos, metaFaturamento, metaInput, setMetaInput, saveMeta, onClose }) {
  const [tipo, setTipo] = useState("dia");
  const [offset, setOffset] = useState(0);
  const [janelas, setJanelas] = useState({ dia: 7, semana: 4, mes: 6 });
  const [abertas, setAbertas] = useState({}); // quais seções estão abertas
  const rolagemRef = useRef(null);
  const graficoRef = useRef(null);

  const fech = montarFechamento(orders || [], pagamentos, tipo, offset);
  const a = fech.atual;
  const vs = VS[tipo];
  const n = janelas[tipo];
  const trend = tendenciaPeriodos(orders || [], pagamentos, tipo, offset, new Date(), n);
  const maxTrend = Math.max(1, ...trend.map((t) => t.total));
  const totalJanela = trend.reduce((s, t) => s + t.total, 0);
  const comMov = trend.filter((t) => t.total > 0);
  const melhor = comMov.length ? comMov.reduce((x, y) => (y.total > x.total ? y : x)) : null;
  const passo = n <= 8 ? 1 : n <= 15 ? 3 : 5;
  const meta = parseMoney(metaFaturamento);
  const abertasPorStatus = STATUS.map((st) => ({ ...st, n: a.abertas.filter((o) => o.status === st.id).length })).filter(
    (st) => st.n > 0
  );
  const toggle = (k) => setAbertas((s) => ({ ...s, [k]: !s[k] }));

  // Ao tocar numa barra, o gráfico continua exatamente onde está na tela.
  function selecionar(off) {
    const antes = graficoRef.current ? graficoRef.current.getBoundingClientRect().top : null;
    setOffset(off);
    requestAnimationFrame(() => {
      if (antes == null || !graficoRef.current || !rolagemRef.current) return;
      rolagemRef.current.scrollTop += graficoRef.current.getBoundingClientRect().top - antes;
    });
  }

  return (
    <div onClick={onClose} className="fixed inset-0 bg-black/70 z-50 flex items-end sm:items-center justify-center">
      <div
        ref={rolagemRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-zinc-900 text-zinc-100 border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-4 space-y-4 max-h-[92vh] overflow-y-auto overscroll-contain"
      >
        <div className="sticky top-0 z-10 -mx-4 -mt-4 px-4 py-3 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-3 rounded-t-2xl">
          <button onClick={onClose} className="flex items-center gap-1.5 text-base text-zinc-100 py-1 pr-3">
            <span aria-hidden="true">←</span> Voltar
          </button>
          <p className="text-base font-medium">Painel · Fechamento</p>
        </div>

        <div className="flex gap-1.5">
          {ABAS.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTipo(t.id);
                setOffset(0);
              }}
              className={`flex-1 text-sm py-2.5 rounded-lg border ${
                tipo === t.id
                  ? "bg-amber-500 border-amber-500 text-zinc-950 font-medium"
                  : "bg-zinc-800 border-zinc-700 text-zinc-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => selecionar(offset - 1)}
            className="w-11 h-11 rounded-lg bg-zinc-800 text-zinc-100 text-lg shrink-0"
            aria-label="Período anterior"
          >
            ◀
          </button>
          <div className="text-center flex-1 min-w-0" style={{ minHeight: 44 }}>
            <p className="text-base font-medium first-letter:uppercase">{fech.titulo}</p>
            {offset !== 0 ? (
              <button onClick={() => selecionar(0)} className="text-sm text-amber-400 underline">
                voltar para o atual
              </button>
            ) : (
              <p className="text-sm text-zinc-400">período em andamento</p>
            )}
          </div>
          <button
            onClick={() => selecionar(Math.min(0, offset + 1))}
            disabled={offset >= 0}
            className="w-11 h-11 rounded-lg bg-zinc-800 text-zinc-100 text-lg disabled:opacity-30 shrink-0"
            aria-label="Próximo período"
          >
            ▶
          </button>
        </div>

        {/* Resumo do período escolhido: cartões de altura fixa */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-zinc-800 rounded-lg p-3 col-span-2">
            <p className="text-sm text-zinc-300">Recebido no caixa</p>
            <p className="text-3xl font-medium text-emerald-400">R$ {fmtMoney(a.total)}</p>
            <Delta atual={a.total} anterior={fech.anterior.total} money vs={vs} detalhe />
          </div>
          <div className="bg-zinc-800 rounded-lg p-3">
            <p className="text-sm text-zinc-300">Consertos pagos</p>
            <p className="text-2xl font-medium">{a.qtd}</p>
            <Delta atual={a.qtd} anterior={fech.anterior.qtd} vs={vs} />
          </div>
          <div className="bg-zinc-800 rounded-lg p-3">
            <p className="text-sm text-zinc-300">Ticket médio</p>
            <p className="text-2xl font-medium">R$ {fmtMoney(a.ticket)}</p>
            <Delta atual={a.ticket} anterior={fech.anterior.ticket} money vs={vs} />
          </div>
        </div>

        {/* Evolução */}
        <div ref={graficoRef} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Evolução</p>
            <div className="flex gap-1">
              {JANELAS[tipo].map((q) => (
                <button
                  key={q}
                  onClick={() => setJanelas({ ...janelas, [tipo]: q })}
                  className={`text-sm px-3 py-1 rounded-full border ${
                    n === q ? "bg-zinc-100 text-zinc-900 border-zinc-100" : "border-zinc-600 text-zinc-300"
                  }`}
                >
                  {q} {JANELA_UNIDADE[tipo]}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "flex-end", gap: n > 15 ? 2 : 6, height: 96 }}>
            {trend.map((t) => {
              const sel = t.offset === offset;
              return (
                <button
                  key={t.offset}
                  onClick={() => selecionar(t.offset)}
                  aria-label={`${t.label}: R$ ${fmtMoney(t.total)}`}
                  style={{ flex: "1 1 0", minWidth: 0, height: "100%", display: "flex", alignItems: "flex-end" }}
                >
                  <span
                    className={sel ? "bg-amber-500" : t.total > 0 ? "bg-zinc-500" : "bg-zinc-700"}
                    style={{
                      display: "block",
                      width: "100%",
                      borderRadius: "3px 3px 0 0",
                      height: `${t.total > 0 ? Math.max(6, (t.total / maxTrend) * 100) : 3}%`,
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: n > 15 ? 2 : 6 }}>
            {trend.map((t, idx) => (
              <div key={t.offset} style={{ flex: "1 1 0", minWidth: 0, position: "relative", height: 16 }}>
                {(n - 1 - idx) % passo === 0 && (
                  <span
                    className={t.offset === offset ? "text-amber-400" : "text-zinc-400"}
                    style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap", fontSize: 12 }}
                  >
                    {t.label}
                  </span>
                )}
              </div>
            ))}
          </div>

          <p className="text-sm text-zinc-400">
            Últimos {n} {JANELA_UNIDADE[tipo]}: <span className="text-zinc-100">R$ {fmtMoney(totalJanela)}</span> · média R${" "}
            {fmtMoney(totalJanela / n)}/{UNIDADE[tipo]}
            {melhor ? ` · melhor: ${melhor.label} (R$ ${fmtMoney(melhor.total)})` : ""}
          </p>
          <p className="text-sm text-zinc-500">Toque numa barra para ver o valor daquele {UNIDADE[tipo]} acima.</p>
        </div>

        {tipo === "mes" && offset === 0 && (
          <div className="space-y-2">
            {meta > 0 && (
              <div>
                <div className="w-full h-2 bg-zinc-700 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, (a.total / meta) * 100)}%` }} />
                </div>
                <p className="text-sm text-zinc-400 mt-1">
                  Meta: R$ {metaFaturamento} · {Math.min(100, Math.round((a.total / meta) * 100))}% atingido
                </p>
              </div>
            )}
            <div className="flex gap-2">
              <input
                placeholder="Definir meta do mês (R$)"
                inputMode="decimal"
                value={metaInput}
                onChange={(e) => setMetaInput(e.target.value)}
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <button onClick={saveMeta} className="text-sm bg-zinc-700 text-zinc-100 px-4 rounded-lg">
                Salvar
              </button>
            </div>
          </div>
        )}

        {/* Detalhes: tudo recolhido até você tocar */}
        <div className="space-y-2">
          <Secao
            titulo="Recebimentos"
            resumo={`${a.pagas.length} · R$ ${fmtMoney(a.total)}`}
            aberto={!!abertas.rec}
            onToggle={() => toggle("rec")}
          >
            {a.pagas.length === 0 && <p className="text-base text-zinc-400">Nenhum recebimento neste período.</p>}
            {a.pagas.map((p) => {
              const o = p.ordem;
              const dt = new Date(p.pago_em);
              const tag = tipoPagamentoLabel(p);
              return (
                <div key={p.id} className="bg-zinc-800/60 rounded-lg px-3 py-2">
                  <div className="flex justify-between gap-3 text-base">
                    <span className="min-w-0">
                      OS #{o.numero} · {o.cliente || "Cliente"}
                    </span>
                    <span className={`shrink-0 ${p.valor < 0 ? "text-red-400" : "text-emerald-400"}`}>R$ {fmtMoney(p.valor)}</span>
                  </div>
                  <p className="text-sm text-zinc-400">
                    {tipo === "dia"
                      ? dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
                      : dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}{" "}
                    · {servicosDaOS(o).map((sv) => sv.nome).join(" + ")} · {PAGAMENTO_LABELS[p.forma] || "-"}
                    {tag ? ` · ${tag}` : ""}
                  </p>
                </div>
              );
            })}
          </Secao>

          <Secao
            titulo="Serviços feitos"
            resumo={`${a.servicos.length}`}
            aberto={!!abertas.serv}
            onToggle={() => toggle("serv")}
          >
            {a.servicos.length === 0 && <p className="text-base text-zinc-400">Nenhum serviço neste período.</p>}
            {a.servicos.map((sv) => (
              <div key={sv.nome} className="flex justify-between gap-3 text-base">
                <span className="min-w-0">
                  <span className="text-zinc-400">{sv.qtd}x</span> {sv.nome}
                </span>
                <span className="text-zinc-200 shrink-0">R$ {fmtMoney(sv.valor)}</span>
              </div>
            ))}
            {a.servicos.length > 0 && <p className="text-sm text-zinc-500">Valores cheios dos serviços.</p>}
          </Secao>

          <Secao
            titulo="Forma de pagamento"
            resumo={`${Object.keys(a.porForma).length}`}
            aberto={!!abertas.forma}
            onToggle={() => toggle("forma")}
          >
            {Object.keys(a.porForma).length === 0 && <p className="text-base text-zinc-400">Nenhum recebimento neste período.</p>}
            {Object.entries(a.porForma).map(([k, v]) => (
              <div key={k} className="flex justify-between text-base">
                <span>
                  {PAGAMENTO_LABELS[k] || "Outro"} <span className="text-zinc-400">({v.qtd})</span>
                </span>
                <span className="text-zinc-200">R$ {fmtMoney(v.total)}</span>
              </div>
            ))}
          </Secao>

          <Secao
            titulo="OS abertas no período"
            resumo={`${a.abertas.length}`}
            aberto={!!abertas.os}
            onToggle={() => toggle("os")}
          >
            {abertasPorStatus.length === 0 && <p className="text-base text-zinc-400">Nenhuma OS aberta neste período.</p>}
            {abertasPorStatus.map((st) => (
              <p key={st.id} className="text-base flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                {st.label}: {st.n}
              </p>
            ))}
          </Secao>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
          <button
            onClick={() => printFechamento(fech, "80mm")}
            className="bg-amber-500 text-zinc-950 font-medium text-sm py-3 rounded-lg"
          >
            Imprimir fechamento
          </button>
          <button
            onClick={() => exportFechamentoCsv(fech)}
            className="border border-zinc-600 text-zinc-200 text-sm py-3 rounded-lg"
          >
            Baixar planilha
          </button>
        </div>
      </div>
    </div>
  );
}
