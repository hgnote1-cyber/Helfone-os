"use client";

import { useState, useEffect, useRef } from "react";

export default function BarcodeScannerModal({ target, onClose, onResult, onError, error }) {
  const regionId = "barcode-scanner-region";
  const scannerRef = useRef(null);
  const [status, setStatus] = useState("iniciando"); // iniciando | lendo | erro

  useEffect(() => {
    let cancelled = false;
    let instance = null;

    async function start() {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
        if (cancelled) return;
        instance = new Html5Qrcode(regionId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          verbose: false,
        });
        scannerRef.current = instance;
        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 260, height: 160 } },
          (decodedText) => {
            if (cancelled) return;
            onResult(decodedText);
          },
          () => {} // erro de leitura de 1 frame, ignora
        );
        if (!cancelled) setStatus("lendo");
      } catch (e) {
        if (!cancelled) {
          setStatus("erro");
          onError(
            "Não consegui abrir a câmera. Verifique a permissão de câmera do navegador e tente de novo."
          );
        }
      }
    }

    start();

    return () => {
      cancelled = true;
      if (instance) {
        instance.stop().then(() => instance.clear()).catch(() => {});
      }
    };
      }, []);

  return (
    <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-4 w-full max-w-sm space-y-3">
        <p className="text-sm text-zinc-300 text-center">
          Aponte a câmera pro código de barras {target === "imei" ? "do IMEI" : "do número de série"}
        </p>
        <div id={regionId} className="rounded-lg overflow-hidden bg-black" />
        {error && <p className="text-xs text-red-400 text-center">{error}</p>}
        {status === "iniciando" && !error && (
          <p className="text-xs text-zinc-400 text-center">Abrindo a câmera…</p>
        )}
        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-lg bg-zinc-800 text-zinc-300 text-sm"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
