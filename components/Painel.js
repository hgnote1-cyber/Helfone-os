"use client";

import { useState } from "react";
import { STATUS, parseMoney, fmtMoney, PAGAMENTO_LABELS } from "@/lib/ordem";
import {
  montarFechamento,
  tendenciaPeriodos,
  variacao,
  servicosDaOS,
  tipoPagamentoLabel,
  exportFechamentoCsv,
} from "@/lib/fechamento";
import { printFechamento, printFechamentoThermalDirect } from "@/lib/impressao";

const ABAS = [
  { id: "dia", label: "Dia" },
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
];
const VS = { dia: "dia anterior", semana: "semana anterior", mes: "mês anterior" };

function Delta({ atual, anterior, money, vsNome }) {
  const v = variacao(atual, anterior);
  if (v.zero) return <p className="text-sm text-zinc-400 mt-1">sem movimento nos dois períodos</p>;
  if (v.novo) return <p className="text-sm text-emerald-400 mt-1">novo · {vsNome} sem movimento</p>;
  const up = v.diff >= 0;
  return (
    <p className={`text-sm mt-1 ${up ? "text-emerald-400" : "text-red-400"}`}>
      {up ? "▲" : "▼"} {Math.abs(v.pct).toFixed(0)}% vs {vsNome} ({money ? `R$ ${fmtMoney(anterior)}` : anterior})
    </p>
  );
}

export default function Painel({ orders, pagamentos, metaFaturamento, metaInput, setMetaInput, saveMeta, onClose }) {
  const [tipo, setTipo] = useState("dia");
  const [offset, setOffset] = useState(0);

  const fech = montarFechamento(orders || [], pagamentos, tipo, offset);
  const a = fech.atual;
  const vsNome = VS[tipo];
  const trend = tendenciaPeriodos(orders || [], pagamentos, tipo, offset);
  const maxTrend = Math.max(1, ...trend.map((t) => t.total));
  const abertasPorStatus = STATUS.map((st) => ({ ...st, n: a.abertas.filter((o) => o.status === st.id).length })).filter(
    (st) => st.n > 0
  );
  const meta = parseMoney(metaFaturamento);

  return (
    <div onClick={onClose} className="fixed inset-0 bg-black/70 z-50 flex items-end sm:items-center justify-center">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-4 space-y-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <p className="text-base font-medium">Painel · Fechamento</p>
          <button onClick={onClose} className="text-zinc-300 text-sm px-2 py-1">
            Fechar
          </button>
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
            onClick={() => setOffset(offset - 1)}
            className="w-11 h-11 rounded-lg bg-zinc-800 text-zinc-100 text-lg"
            aria-label="Período anterior"
          >
            ◀
          </button>
          <div className="text-center flex-1">
            <p className="text-base font-medium capitalize">{fech.titulo}</p>
            {offset !== 0 ? (
              <button onClick={() => setOffset(0)} className="text-sm text-amber-400 underline">
                voltar para o atual
              </button>
            ) : (
              <p className="text-sm text-zinc-400">período em andamento</p>
            )}
          </div>
          <button
            onClick={() => setOffset(Math.min(0, offset + 1))}
            disabled={offset >= 0}
            className="w-11 h-11 rounded-lg bg-zinc-800 text-zinc-100 text-lg disabled:opacity-30"
            aria-label="Próximo período"
          >
            ▶
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-zinc-800 rounded-lg p-3 col-span-2">
            <p className="text-sm text-zinc-300">Recebido no caixa</p>
            <p className="text-3xl font-medium text-emerald-400">R$ {fmtMoney(a.total)}</p>
            <Delta atual={a.total} anterior={fech.anterior.total} money vsNome={vsNome} />
            {tipo === "mes" && offset === 0 && meta > 0 && (
              <div className="mt-2">
                <div className="w-full h-2 bg-zinc-700 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, (a.total / meta) * 100)}%` }} />
                </div>
                <p className="text-sm text-zinc-400 mt-1">
                  Meta: R$ {metaFaturamento} · {Math.min(100, Math.round((a.total / meta) * 100))}%
                </p>
              </div>
            )}
          </div>
          <div className="bg-zinc-800 rounded-lg p-3">
            <p className="text-sm text-zinc-300">Consertos pagos</p>
            <p className="text-2xl font-medium">{a.qtd}</p>
            <Delta atual={a.qtd} anterior={fech.anterior.qtd} vsNome={vsNome} />
          </div>
          <div className="bg-zinc-800 rounded-lg p-3">
            <p className="text-sm text-zinc-300">Ticket médio</p>
            <p className="text-2xl font-medium">R$ {fmtMoney(a.ticket)}</p>
            <Delta atual={a.ticket} anterior={fech.anterior.ticket} money vsNome={vsNome} />
          </div>
          <div className="bg-zinc-800 rounded-lg p-3 col-span-2 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm text-zinc-300">OS abertas (entradas) no período</p>
              <p className="text-2xl font-medium">{a.abertas.length}</p>
            </div>
            <div className="text-right space-y-0.5">
              {abertasPorStatus.map((st) => (
                <p key={st.id} className="text-sm text-zinc-300 flex items-center justify-end gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                  {st.label}: {st.n}
                </p>
              ))}
            </div>
          </div>
        </div>

        {tipo === "mes" && offset === 0 && (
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
        )}

        <div className="space-y-2">
          <p className="text-sm uppercase tracking-wide text-zinc-400">
            Comparação ({tipo === "dia" ? "últimos 7 dias" : tipo === "semana" ? "últimas 8 semanas" : "últimos 6 meses"})
          </p>
          <div className="flex items-end gap-1.5 h-32">
            {trend.map((t) => {
              const sel = t.offset === offset;
              return (
                <button
                  key={t.offset}
                  onClick={() => setOffset(t.offset)}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-1 min-w-0"
                  title={`R$ ${fmtMoney(t.total)} · ${t.qtd} conserto(s)`}
                >
                  <span className="text-xs text-zinc-300 leading-none truncate max-w-full">
                    {t.total > 0 ? Math.round(t.total) : ""}
                  </span>
                  <span
                    className={`w-full rounded-t ${sel ? "bg-amber-500" : "bg-zinc-600"}`}
                    style={{ height: `${Math.max(t.total > 0 ? 4 : 1, (t.total / maxTrend) * 65)}%` }}
                  />
                  <span className={`text-xs leading-none ${sel ? "text-amber-400" : "text-zinc-300"}`}>{t.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-sm text-zinc-400">Toque numa barra para ver aquele período. Valores em R$.</p>
        </div>

        {Object.keys(a.porForma).length > 0 && (
          <div className="space-y-1.5">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Por forma de pagamento</p>
            {Object.entries(a.porForma).map(([k, v]) => (
              <div key={k} className="flex justify-between text-base">
                <span>
                  {PAGAMENTO_LABELS[k] || "Outro"} <span className="text-zinc-400">({v.qtd})</span>
                </span>
                <span className="text-zinc-200">R$ {fmtMoney(v.total)}</span>
              </div>
            ))}
          </div>
        )}

        {a.servicos.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Serviços feitos (valor cheio)</p>
            {a.servicos.map((sv) => (
              <div key={sv.nome} className="flex justify-between gap-3 text-base">
                <span className="min-w-0">
                  <span className="text-zinc-400">{sv.qtd}x</span> {sv.nome}
                </span>
                <span className="text-zinc-200 shrink-0">R$ {fmtMoney(sv.valor)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="text-sm uppercase tracking-wide text-zinc-400">Detalhe dos recebimentos</p>
          {a.pagas.length === 0 && <p className="text-base text-zinc-400">Nenhum recebimento neste período.</p>}
          {a.pagas.map((p) => {
            const o = p.ordem;
            const dt = new Date(p.pago_em);
            const tag = tipoPagamentoLabel(p);
            return (
              <div key={p.id} className="bg-zinc-800/60 rounded-lg px-3 py-2">
                <div className="flex justify-between text-base">
                  <span>
                    OS #{o.numero} · {o.cliente || "Cliente"}
                  </span>
                  <span className={p.valor < 0 ? "text-red-400" : "text-emerald-400"}>R$ {fmtMoney(p.valor)}</span>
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
        </div>

        <div className="space-y-2 pt-1">
          <p className="text-sm uppercase tracking-wide text-zinc-400">Imprimir fechamento</p>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: "a4", label: "A4" },
              { id: "80mm", label: "80mm" },
              { id: "58mm", label: "58mm" },
              { id: "rawbt", label: "RawBT" },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => (opt.id === "rawbt" ? printFechamentoThermalDirect(fech) : printFechamento(fech, opt.id))}
                className="bg-zinc-800 text-zinc-100 text-sm py-2.5 rounded-lg"
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => exportFechamentoCsv(fech)}
            className="w-full border border-zinc-600 text-zinc-200 text-sm py-2.5 rounded-lg"
          >
            Baixar planilha (CSV) deste período
          </button>
        </div>
      </div>
    </div>
  );
}
