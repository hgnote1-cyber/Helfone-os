"use client";

import { useRef, useState } from "react";
import { analisarBackup, restaurar } from "@/lib/restaurar";

export default function RestaurarBackup({ ordens, onClose, onDone }) {
  const [an, setAn] = useState(null);
  const [modo, setModo] = useState("faltantes");
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const [certeza, setCerteza] = useState(false);
  const [rodando, setRodando] = useState(false);
  const [res, setRes] = useState(null);
  const inputRef = useRef(null);

  async function escolher(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setErro("");
    setAn(null);
    setCerteza(false);
    setMsg("Lendo o backup…");
    try {
      setAn(await analisarBackup(f, ordens));
    } catch (err) {
      setErro(err.message || "Não consegui ler esse arquivo.");
    }
    setMsg("");
  }

  async function iniciar() {
    if (!certeza) {
      setCerteza(true);
      return;
    }
    setRodando(true);
    setErro("");
    try {
      const r = await restaurar(an, modo, setMsg);
      setRes(r);
      onDone && onDone();
    } catch (err) {
      setErro(err.message || "Falhou no meio. Pode tentar de novo: o que já voltou não é duplicado.");
    }
    setMsg("");
    setRodando(false);
  }

  const aRestaurar = an ? (modo === "substituir" ? an.ordens.length : an.novas) : 0;

  return (
    <div onClick={rodando ? undefined : onClose} className="fixed inset-0 bg-black/70 z-50 flex items-end sm:items-center justify-center">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-zinc-900 text-zinc-100 border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-4 space-y-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <p className="text-base font-medium">Restaurar backup</p>
          {!rodando && (
            <button onClick={onClose} className="text-sm text-zinc-400 px-2 py-1">
              Fechar
            </button>
          )}
        </div>

        {res ? (
          <div className="space-y-2 text-sm">
            <p className="text-emerald-400 text-base">Restauração concluída.</p>
            <p>OS restauradas: {res.ordensOk}</p>
            <p>Pagamentos restaurados: {res.pagOk}</p>
            <p>Fotos devolvidas: {res.fotosOk}</p>
            {res.falhasFoto > 0 && <p className="text-amber-300">{res.falhasFoto} foto(s) não voltaram. Repita a restauração: só falta o que não voltou.</p>}
            {res.semArquivo > 0 && <p className="text-amber-300">{res.semArquivo} foto(s) citadas nas OS não estavam no arquivo.</p>}
            {res.pagIndisponivel && <p className="text-amber-300">Os pagamentos não puderam ser gravados (tabela de pagamentos ausente).</p>}
            {!res.numeracaoOk && (
              <p className="text-amber-300">
                A numeração das próximas OS não foi ajustada. Rode o arquivo 3-RESTAURAR.sql no Supabase antes de criar novas OS.
              </p>
            )}
            <button onClick={onClose} className="w-full bg-amber-500 text-zinc-950 font-medium py-3 rounded-lg">
              Pronto
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm text-zinc-300">
              Escolha o arquivo de backup (backup-helfone-….zip). Nada é apagado: o sistema só devolve ordens, pagamentos e fotos.
            </p>
            <input ref={inputRef} type="file" accept=".zip,application/zip" onChange={escolher} disabled={rodando} className="hidden" />
            <button
              onClick={() => inputRef.current && inputRef.current.click()}
              disabled={rodando}
              className="w-full border border-zinc-600 text-zinc-100 text-sm py-3 rounded-lg disabled:opacity-50"
            >
              {an ? "Escolher outro arquivo" : "Escolher arquivo de backup"}
            </button>

            {msg && <p className="text-sm text-zinc-300">{msg}</p>}
            {erro && <p className="text-sm text-red-400">{erro}</p>}

            {an && (
              <div className="space-y-3">
                <div className="bg-zinc-800 rounded-lg p-3 text-sm space-y-1">
                  <p>No backup: {an.ordens.length} OS, {an.pagamentos.length} pagamentos, {an.fotos.size} fotos</p>
                  <p className="text-zinc-300">
                    Já existem no sistema: {an.existentes} · Faltam: {an.novas}
                  </p>
                </div>
                <label className="flex gap-2 text-sm items-start">
                  <input type="radio" checked={modo === "faltantes"} onChange={() => { setModo("faltantes"); setCerteza(false); }} className="mt-1 accent-amber-500" />
                  <span>
                    <span className="text-zinc-100">Só o que falta</span> (recomendado)
                    <br />
                    <span className="text-zinc-400">Não mexe em nenhuma OS que já existe.</span>
                  </span>
                </label>
                <label className="flex gap-2 text-sm items-start">
                  <input type="radio" checked={modo === "substituir"} onChange={() => { setModo("substituir"); setCerteza(false); }} className="mt-1 accent-amber-500" />
                  <span>
                    <span className="text-zinc-100">Voltar tudo como no backup</span>
                    <br />
                    <span className="text-zinc-400">As OS que já existem são sobrescritas pela versão do backup.</span>
                  </span>
                </label>
                <button
                  onClick={iniciar}
                  disabled={rodando || aRestaurar === 0}
                  className={`w-full font-medium text-sm py-3 rounded-lg disabled:opacity-50 ${certeza ? "bg-red-600 text-white" : "bg-amber-500 text-zinc-950"}`}
                >
                  {rodando
                    ? "Restaurando… não feche esta tela"
                    : aRestaurar === 0
                      ? "Nada para restaurar"
                      : certeza
                        ? `Toque de novo para confirmar (${aRestaurar} OS)`
                        : `Restaurar ${aRestaurar} OS`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
