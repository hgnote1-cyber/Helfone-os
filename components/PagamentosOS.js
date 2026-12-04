"use client";

import { useState } from "react";
import { parseMoney, fmtMoney, PAGAMENTO_LABELS, avisar } from "@/lib/ordem";
import { tipoPagamentoLabel } from "@/lib/fechamento";

// Lista os recebimentos da OS e permite registrar sinal/parcial ou estorno.
export default function PagamentosOS({ ordem, pagamentos, onChanged }) {
  const [tipo, setTipo] = useState("sinal");
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState("");
  const [busy, setBusy] = useState(false);

  if (!Array.isArray(pagamentos)) return null; // tabela de pagamentos ainda não criada

  const doOrdem = pagamentos.filter((p) => p.ordem_id === ordem.id);
  const recebido = doOrdem.reduce((s, p) => s + Number(p.valor || 0), 0);
  const total = parseMoney(ordem.valor_pago);

  async function registrar() {
    if (parseMoney(valor) <= 0) {
      avisar("Informe um valor maior que zero.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/pagamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ordem_id: ordem.id, tipo, valor, forma }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não consegui registrar.");
      setValor("");
      avisar(tipo === "estorno" ? "Estorno registrado." : "Pagamento registrado.");
      onChanged && (await onChanged());
    } catch (e) {
      avisar(e.message || "Não consegui registrar.");
    } finally {
      setBusy(false);
    }
  }

  async function remover(p) {
    setBusy(true);
    try {
      const res = await fetch(`/api/pagamentos/${p.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      onChanged && (await onChanged());
    } catch (e) {
      avisar("Não consegui remover o lançamento.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 border border-zinc-800 rounded-lg p-3">
      <p className="text-sm font-medium text-zinc-200">Recebimentos desta OS</p>
      {doOrdem.length === 0 && <p className="text-sm text-zinc-400">Nenhum recebimento registrado ainda.</p>}
      {doOrdem.map((p) => (
        <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
          <span className="text-zinc-300 min-w-0">
            {new Date(p.pago_em).toLocaleDateString("pt-BR")} · {PAGAMENTO_LABELS[p.forma] || "-"}
            {tipoPagamentoLabel(p) ? ` · ${tipoPagamentoLabel(p)}` : p.principal ? " · Retirada" : ""}
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className={p.valor < 0 ? "text-red-400" : "text-emerald-400"}>R$ {fmtMoney(p.valor)}</span>
            {!p.principal && (
              <button onClick={() => remover(p)} disabled={busy} className="text-zinc-400 px-1" aria-label="Remover lançamento">
                ×
              </button>
            )}
          </span>
        </div>
      ))}
      {total > 0 && (
        <p className="text-sm text-zinc-300 border-t border-zinc-800 pt-2">
          Total da OS R$ {fmtMoney(total)} · Recebido R$ {fmtMoney(recebido)}
          {total - recebido > 0.004 ? ` · Falta R$ ${fmtMoney(total - recebido)}` : ""}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 pt-1">
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-2 text-sm"
        >
          <option value="sinal">Sinal / parcial</option>
          <option value="estorno">Estorno</option>
        </select>
        <input
          placeholder="Valor (R$)"
          inputMode="decimal"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-2 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
        />
        <select
          value={forma}
          onChange={(e) => setForma(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-2 text-sm"
        >
          <option value="">Forma</option>
          <option value="dinheiro">Dinheiro</option>
          <option value="pix">Pix</option>
          <option value="debito">Débito</option>
          <option value="credito">Crédito</option>
        </select>
      </div>
      <button
        onClick={registrar}
        disabled={busy}
        className="w-full border border-zinc-600 text-zinc-200 text-sm py-2.5 rounded-lg disabled:opacity-50"
      >
        {tipo === "estorno" ? "Registrar estorno" : "Registrar sinal / pagamento parcial"}
      </button>
      <p className="text-xs text-zinc-400">
        Sinal: dinheiro recebido antes da retirada; o valor é descontado do pagamento final. Estorno: dinheiro devolvido ao
        cliente.
      </p>
    </div>
  );
}
