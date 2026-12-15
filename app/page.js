"use client";

import { useState, useEffect, useRef } from "react";
import { avisar, STATUS, checklistTemGrupos, checklistMarcados, IMEI_RESULTADO, statusInfo, uid, emptyOrder, formatCpf, formatCnpj, whatsappLink, exportCsv, parseMoney, fmtMoney, PAGAMENTO_LABELS } from "@/lib/ordem";
import { printPaymentReceipt, printCustomerReceipt, printOrder, printDeliveryTerm, printImeiProof } from "@/lib/impressao";
import BarcodeScannerModal from "@/components/BarcodeScannerModal";
import Painel from "@/components/Painel";
import { baixarBackup, diasDesdeUltimoBackup } from "@/lib/backup";
import RestaurarBackup from "@/components/RestaurarBackup";
import PagamentosOS from "@/components/PagamentosOS";
import PhotoPicker from "@/components/PhotoPicker";

export default function Home() {
  const [orders, setOrders] = useState(null);
  const [view, setView] = useState("list");
  const [current, setCurrent] = useState(null);
  const [filter, setFilter] = useState("todos");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [newItemLabel, setNewItemLabel] = useState("");
  const [uploadingEntry, setUploadingEntry] = useState(false);
  const [uploadingExit, setUploadingExit] = useState(false);
  const [viewingPhoto, setViewingPhoto] = useState(null);
  const [hideDelivered, setHideDelivered] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [printMenu, setPrintMenu] = useState(false);
  const [autofillNotice, setAutofillNotice] = useState("");
  const [clienteSugField, setClienteSugField] = useState(null); // null | "cliente" | "telefone" | "cpf"
  const [showDashboard, setShowDashboard] = useState(false);
  const [pagamentos, setPagamentos] = useState(null); // null = tabela ainda não disponível
  const [avisoPronto, setAvisoPronto] = useState(null); // OS que acabou de ficar pronta
  const [confirmDlg, setConfirmDlg] = useState(null); // { message, resolve }
  const [toast, setToast] = useState("");
  const [showRestaurar, setShowRestaurar] = useState(false);
  const [backupMsg, setBackupMsg] = useState(""); // andamento do backup ("" = parado)
  const [diasBackup, setDiasBackup] = useState(undefined); // undefined = ainda não verificado, null = nunca

  async function fazerBackup() {
    if (backupMsg) return;
    setBackupMsg("Preparando o backup…");
    try {
      const r = await baixarBackup(setBackupMsg);
      setDiasBackup(r.falhas === 0 ? 0 : diasDesdeUltimoBackup());
      avisar(
        r.falhas === 0
          ? `Backup pronto: ${r.ordens} OS e ${r.totalFotos} fotos. Guarde o arquivo em um pen drive ou HD.`
          : `Backup feito, mas ${r.falhas} foto(s) não baixaram. Tente de novo em alguns minutos.`
      );
    } catch (e) {
      avisar(e.message || "Não consegui fazer o backup.");
    } finally {
      setBackupMsg("");
    }
  }

  useEffect(() => {
    setDiasBackup(diasDesdeUltimoBackup());
  }, []);
  const [pushStatus, setPushStatus] = useState("checking"); // checking | off | on | unsupported
  const [metaFaturamento, setMetaFaturamento] = useState("");
  const [metaInput, setMetaInput] = useState("");
  const [uploadingImeiConsulta, setUploadingImeiConsulta] = useState(false);
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(null); // null | "imei" | "numero_serie"
  const [scannerError, setScannerError] = useState("");
  const [imeiConsultaNotice, setImeiConsultaNotice] = useState(false);
  const [canalFilter, setCanalFilter] = useState("todos"); // todos | balcao | empresa
  const [loteEmpresa, setLoteEmpresa] = useState("");
  const [loteTelefone, setLoteTelefone] = useState("");
  const [loteCnpj, setLoteCnpj] = useState("");
  const [loteItens, setLoteItens] = useState([]);
  const [loteSaving, setLoteSaving] = useState(false);
  const [loteError, setLoteError] = useState("");
  const [loteScanner, setLoteScanner] = useState(null); // null | { itemId, field }
  const [loteScannerError, setLoteScannerError] = useState("");
  const initialStatusRef = useRef(null);
  const originRef = useRef("");

  useEffect(() => {
    originRef.current = window.location.origin;
    checkPushStatus();
  }, []);

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = window.atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
  }

  async function checkPushStatus() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushStatus("unsupported");
      return;
    }
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setPushStatus(sub ? "on" : "off");
    } catch (e) {
      setPushStatus("unsupported");
    }
  }

  async function enablePush() {
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushStatus("off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
      });
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub),
      });
      setPushStatus("on");
    } catch (e) {
      setPushStatus("off");
    }
  }

  function askConfirm(message) {
    return new Promise((resolve) => setConfirmDlg({ message, resolve }));
  }

  function answerConfirm(value) {
    if (confirmDlg) confirmDlg.resolve(value);
    setConfirmDlg(null);
  }

  async function load({ silent = false } = {}) {
    try {
      const res = await fetch("/api/orders");
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await res.json();
      setOrders(Array.isArray(data) ? data : []);
    } catch (e) {
      if (!silent) {
        setOrders((prev) => prev || []);
        setError("Não consegui carregar as ordens.");
      }
    }
    await loadPagamentos();
  }

  async function loadPagamentos() {
    try {
      const res = await fetch("/api/pagamentos");
      const data = await res.json();
      setPagamentos(res.ok && Array.isArray(data) ? data : null);
    } catch (e) {
      setPagamentos(null);
    }
  }

  async function loadSettings() {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      setMetaFaturamento(data.meta_faturamento || "");
      setMetaInput(data.meta_faturamento || "");
    } catch (e) {}
  }

  async function saveMeta() {
    setMetaFaturamento(metaInput);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meta_faturamento: metaInput }),
      });
    } catch (e) {}
  }

  useEffect(() => {
    load();
    loadSettings();
  }, []);

  // Atualiza a lista sozinha (a cada 60s e ao voltar para o app), sem mexer numa OS aberta.
  const viewRef = useRef("list");
  viewRef.current = view;
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && viewRef.current === "list") load({ silent: true });
    };
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    let t;
    const onToast = (e) => {
      setToast(e.detail || "");
      clearTimeout(t);
      t = setTimeout(() => setToast(""), 3500);
    };
    window.addEventListener("helfone-toast", onToast);
    return () => {
      window.removeEventListener("helfone-toast", onToast);
      clearTimeout(t);
    };
  }, []);

  function openNew() {
    const fresh = emptyOrder();
    setCurrent(fresh);
    initialStatusRef.current = fresh.status;
    setError("");
    setNewItemLabel("");
    setAutofillNotice("");
    setView("form");
  }

  function openEdit(order) {
    setCurrent({ ...order });
    initialStatusRef.current = order.status;
    setError("");
    setNewItemLabel("");
    setAutofillNotice("");
    setView("form");
  }

  function openColeta() {
    setLoteEmpresa("");
    setLoteTelefone("");
    setLoteCnpj("");
    setLoteItens([newLoteItem()]);
    setLoteError("");
    setView("coleta");
  }

  function newLoteItem() {
    return {
      id: uid(),
      tipo: "Computador",
      aparelho: "",
      imei: "",
      numero_serie: "",
      defeito: "",
      entry_photos: [],
      uploading: false,
    };
  }

  function addLoteItem() {
    setLoteItens((itens) => [...itens, newLoteItem()]);
  }

  function removeLoteItem(id) {
    setLoteItens((itens) => itens.filter((it) => it.id !== id));
  }

  function updateLoteItem(id, patch) {
    setLoteItens((itens) => itens.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  async function addLoteItemPhoto(id, dataUrl) {
    updateLoteItem(id, { uploading: true });
    try {
      const url = await uploadPhoto(dataUrl);
      setLoteItens((itens) =>
        itens.map((it) => (it.id === id ? { ...it, entry_photos: [...it.entry_photos, url], uploading: false } : it))
      );
    } catch (e) {
      setLoteError("Não consegui enviar uma das fotos.");
      updateLoteItem(id, { uploading: false });
    }
  }

  async function saveLote() {
    if (!loteEmpresa.trim()) {
      setLoteError("Informe o nome da empresa.");
      return;
    }
    const itensValidos = loteItens.filter((it) => it.aparelho.trim());
    if (itensValidos.length === 0) {
      setLoteError("Adicione pelo menos um aparelho com a descrição preenchida.");
      return;
    }
    setLoteError("");
    setLoteSaving(true);
    try {
      const lote_id = `L${Date.now()}`;
      for (const it of itensValidos) {
        const body = {
          ...emptyOrder(),
          cliente: loteEmpresa.trim(),
          telefone: loteTelefone,
          cnpj: loteCnpj,
          aparelho: `${it.tipo}: ${it.aparelho.trim()}`,
          imei: it.imei,
          numero_serie: it.numero_serie,
          defeito: it.defeito,
          entry_photos: it.entry_photos,
          canal: "empresa",
          lote_id,
          status_history: [{ status: "avaliacao", at: new Date().toISOString() }],
        };
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Falha ao salvar um dos aparelhos.");
        }
      }
      await load();
      setCanalFilter("empresa");
      setView("list");
    } catch (e) {
      setLoteError(e.message || "Não consegui salvar a coleta. Tente de novo.");
    } finally {
      setLoteSaving(false);
    }
  }

  // Depois que uma OS vira "Pronto", oferece o aviso por WhatsApp (um toque).
  function oferecerAvisoPronto(ordem) {
    if (!whatsappLink({ ...ordem, status: "pronto" }, originRef.current)) {
      avisar("OS pronta. Sem telefone do cliente para avisar.");
      return;
    }
    setAvisoPronto({ ...ordem, status: "pronto" });
  }

  async function saveOrder() {
    if (!current.cliente.trim()) {
      setError("Informe o nome do cliente.");
      return;
    }
    if (!current.aparelho.trim()) {
      setError("Informe o aparelho.");
      return;
    }
    const statusChanged = current.status !== initialStatusRef.current;
    if (statusChanged && current.status === "entregue") {
      const confirmed = await askConfirm("Confirma que essa OS foi entregue ao cliente?");
      if (!confirmed) return;
    }
    if (statusChanged && current.status === "cancelado") {
      const confirmed = await askConfirm("Confirma o cancelamento desta OS?");
      if (!confirmed) return;
    }
    if (current.id) {
      const salva = (orders || []).find((o) => o.id === current.id);
      if (
        salva?.data_pagamento &&
        (parseMoney(salva.valor_pago) !== parseMoney(current.valor_pago) || (salva.forma_pagamento || "") !== (current.forma_pagamento || ""))
      ) {
        const dia = new Date(salva.data_pagamento).toLocaleDateString("pt-BR");
        const ok = await askConfirm(
          `Esta OS já foi paga em ${dia}. Alterar o valor ou a forma de pagamento muda o fechamento daquele dia. Para devolver dinheiro ou receber uma diferença, use "Estorno" ou "Sinal/parcial" em Pagamentos. Salvar mesmo assim?`
        );
        if (!ok) return;
      }
    }
    setError("");
    setSaving(true);
    try {
      const baseHistory = current.status_history || [];
      const status_history = statusChanged
        ? [...baseHistory, { status: current.status, at: new Date().toISOString() }]
        : baseHistory.length > 0
        ? baseHistory
        : [{ status: current.status, at: new Date().toISOString() }];
      const hasConferenciaImei =
        current.imei_resultado ||
        current.imei_documento_apresentado ||
        (current.imei_obs || "").trim() ||
        (current.imei_consulta_resultado || "").trim() ||
        (current.imei_consulta_fotos || []).length > 0;
      const imei_conferencia_data =
        hasConferenciaImei && !current.imei_conferencia_data
          ? new Date().toISOString()
          : current.imei_conferencia_data;
      const payload = { ...current, status_history, imei_conferencia_data };

      let res;
      if (current.id) {
        res = await fetch(`/api/orders/${current.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "O servidor recusou o salvamento.");
        setSaving(false);
        return;
      }
      await load();
      const virouPronto = statusChanged && current.status === "pronto";
      const salvaOS = { ...payload, id: current.id || data.id, numero: current.numero || data.numero };
      setView("list");
      setCurrent(null);
      if (virouPronto) oferecerAvisoPronto(salvaOS);
    } catch (e) {
      setError("Não consegui salvar. Confira sua conexão e tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteOrder() {
    if (!current?.id) return;
    const confirmed = await askConfirm(`Excluir a OS #${current.numero} definitivamente? Isso não pode ser desfeito.`);
    if (!confirmed) return;
    setDeleting(true);
    try {
      await fetch(`/api/orders/${current.id}`, { method: "DELETE" });
      await load();
      setView("list");
      setCurrent(null);
    } catch (e) {
      setError("Não consegui excluir. Tente de novo.");
    } finally {
      setDeleting(false);
    }
  }

  async function setStatusQuick(order, statusId) {
    if (statusId === order.status) return;
    if (statusId === "entregue") {
      const confirmed = await askConfirm(`Confirma que a OS #${order.numero} foi entregue ao cliente?`);
      if (!confirmed) return;
    }
    if (statusId === "cancelado") {
      const confirmed = await askConfirm(`Confirma o cancelamento da OS #${order.numero}?`);
      if (!confirmed) return;
    }
    const status_history = [...(order.status_history || []), { status: statusId, at: new Date().toISOString() }];
    try {
      await fetch(`/api/orders/${order.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...order, status: statusId, status_history }),
      });
      await load();
      if (statusId === "pronto") oferecerAvisoPronto({ ...order, status_history });
    } catch (e) {}
  }

  // Clientes recorrentes: tira da lista de OS já salvas (a mais recente de cada cliente vem primeiro).
  function sugestoesCliente(field) {
    if (current?.id) return [];
    const norm = (t) =>
      String(t || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
    const query = field === "cliente" ? current.cliente : field === "telefone" ? current.telefone : current.cpf;
    const qDigits = String(query || "").replace(/\D/g, "");
    const qText = norm(query);
    if (field === "cliente" ? qText.length < 2 : qDigits.length < 3) return [];

    const map = new Map();
    (orders || []).forEach((o) => {
      const nome = (o.cliente || "").trim();
      if (!nome) return;
      const tel = (o.telefone || "").replace(/\D/g, "");
      const key = tel || (o.cpf || "").replace(/\D/g, "") || (o.cnpj || "").replace(/\D/g, "") || norm(nome);
      if (!map.has(key)) {
        map.set(key, { cliente: nome, telefone: o.telefone || "", cpf: o.cpf || "", cnpj: o.cnpj || "", total: 0, aparelho: o.aparelho || "" });
      }
      const c = map.get(key);
      c.total += 1;
      if (!c.telefone && o.telefone) c.telefone = o.telefone;
      if (!c.cpf && o.cpf) c.cpf = o.cpf;
      if (!c.cnpj && o.cnpj) c.cnpj = o.cnpj;
    });

    return [...map.values()]
      .filter((c) => {
        if (field === "cliente") return norm(c.cliente).includes(qText);
        if (field === "telefone") return c.telefone.replace(/\D/g, "").includes(qDigits);
        return c.cpf.replace(/\D/g, "").includes(qDigits) || c.cnpj.replace(/\D/g, "").includes(qDigits);
      })
      .filter((c) => !(norm(c.cliente) === norm(current.cliente) && c.telefone === current.telefone && c.cpf === current.cpf))
      .slice(0, 5);
  }

  function escolherCliente(c) {
    setCurrent({ ...current, cliente: c.cliente, telefone: c.telefone, cpf: c.cpf, cnpj: c.cnpj });
    setAutofillNotice(c.cliente);
    setClienteSugField(null);
  }

  function renderSugestoes(field) {
    if (clienteSugField !== field) return null;
    const lista = sugestoesCliente(field);
    if (lista.length === 0) return null;
    return (
      <div className="absolute z-20 left-0 right-0 mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-xl overflow-hidden">
        <p className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide text-zinc-400">Cliente já cadastrado</p>
        {lista.map((c, i) => (
          <button
            key={i}
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              escolherCliente(c);
            }}
            className="w-full text-left px-3 py-2 border-t border-zinc-800 active:bg-zinc-800"
          >
            <span className="block text-sm text-zinc-100">{c.cliente}</span>
            <span className="block text-xs text-zinc-400">
              {[c.telefone, c.cpf || c.cnpj].filter(Boolean).join(" · ")}
              {` · ${c.total} OS`}
              {c.aparelho ? ` · último: ${c.aparelho}` : ""}
            </span>
          </button>
        ))}
      </div>
    );
  }

  function toggleChecklistItem(itemId) {
    setCurrent({
      ...current,
      checklist: current.checklist.map((c) => (c.id === itemId ? { ...c, checked: !c.checked } : c)),
    });
  }

  function removeChecklistItem(itemId) {
    setCurrent({
      ...current,
      checklist: current.checklist.filter((c) => c.id !== itemId),
    });
  }

  function addChecklistItem() {
    const label = newItemLabel.trim();
    if (!label) return;
    setCurrent({
      ...current,
      checklist: checklistTemGrupos(current)
        ? [...current.checklist, { id: uid(), label, grupo: "avaria", custom: true, checked: true }]
        : [...current.checklist, { id: uid(), label, checked: false }],
    });
    setNewItemLabel("");
  }

  function sumItens(itens) {
    return itens
      .reduce((sum, it) => sum + (parseFloat(String(it.preco).replace(",", ".")) || 0), 0)
      .toFixed(2)
      .replace(".", ",");
  }

  function addServiceItem() {
    const itens = [...(current.itens_servico || []), { id: uid(), descricao: "", preco: "" }];
    setCurrent({ ...current, itens_servico: itens });
  }

  function updateServiceItem(id, field, value) {
    const itens = (current.itens_servico || []).map((it) =>
      it.id === id ? { ...it, [field]: value } : it
    );
    setCurrent({ ...current, itens_servico: itens, valor_pago: sumItens(itens) });
  }

  function removeServiceItem(id) {
    const itens = (current.itens_servico || []).filter((it) => it.id !== id);
    setCurrent({ ...current, itens_servico: itens, valor_pago: sumItens(itens) });
  }

  async function uploadPhoto(dataUrl) {
    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataUrl }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Falha no upload");
    return data.url;
  }

  async function addEntryPhoto(dataUrl) {
    setUploadingEntry(true);
    try {
      const url = await uploadPhoto(dataUrl);
      setCurrent((c) => ({ ...c, entry_photos: [...c.entry_photos, url] }));
    } catch (e) {
      setError("Não consegui enviar a foto.");
    } finally {
      setUploadingEntry(false);
    }
  }

  async function addExitPhoto(dataUrl) {
    setUploadingExit(true);
    try {
      const url = await uploadPhoto(dataUrl);
      setCurrent((c) => ({ ...c, exit_photos: [...c.exit_photos, url] }));
    } catch (e) {
      setError("Não consegui enviar a foto.");
    } finally {
      setUploadingExit(false);
    }
  }

  async function addDocAssinadoPhoto(dataUrl) {
    setUploadingDocs(true);
    try {
      const url = await uploadPhoto(dataUrl);
      setCurrent((c) => ({ ...c, docs_assinados: [...(c.docs_assinados || []), url] }));
    } catch (e) {
      setError("Não consegui enviar a foto do documento assinado.");
    } finally {
      setUploadingDocs(false);
    }
  }

  async function addImeiConsultaPhoto(dataUrl) {
    setUploadingImeiConsulta(true);
    try {
      const url = await uploadPhoto(dataUrl);
      setCurrent((c) => ({ ...c, imei_consulta_fotos: [...(c.imei_consulta_fotos || []), url] }));
    } catch (e) {
      setError("Não consegui enviar o print da consulta.");
    } finally {
      setUploadingImeiConsulta(false);
    }
  }

  async function consultarImei(imei) {
    const valor = (imei || "").trim();
    if (!valor) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(valor);
      }
    } catch (e) {
      // segue mesmo se não conseguir copiar
    }
    setImeiConsultaNotice(true);
    setTimeout(() => setImeiConsultaNotice(false), 4000);
    window.open(
      "https://www.consultaaparelhoimpedido.com.br/public-web/home?cid=2574026",
      "_blank",
      "noopener,noreferrer"
    );
  }

  function daysSince(dateStr) {
    if (!dateStr) return 0;
    return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  }

  function lastStatusChangeDate(order) {
    const hist = order.status_history || [];
    if (hist.length > 0) return hist[hist.length - 1].at;
    return order.created_at;
  }

  const stalledOrders = (orders || []).filter(
    (o) => o.status !== "entregue" && daysSince(lastStatusChangeDate(o)) >= 5
  );

  const filtered = (orders || []).filter((o) => {
    const matchesFilter = filter === "todos" || o.status === filter;
    const matchesCanal =
      canalFilter === "todos" ||
      (canalFilter === "empresa" ? o.canal === "empresa" : (o.canal || "balcao") !== "empresa");
    const hiddenByArchive =
      filter === "todos" && hideDelivered && (o.status === "entregue" || o.status === "cancelado");
    const q = query.trim().toLowerCase();
    const qDigits = query.replace(/\D/g, "");
    const matchesQuery =
      !q ||
      o.cliente?.toLowerCase().includes(q) ||
      o.aparelho?.toLowerCase().includes(q) ||
      String(o.numero).includes(q) ||
      (qDigits && (o.telefone || "").replace(/\D/g, "").includes(qDigits)) ||
      (qDigits && (o.cpf || "").replace(/\D/g, "").includes(qDigits)) ||
      (qDigits && (o.cnpj || "").replace(/\D/g, "").includes(qDigits)) ||
      (qDigits && (o.imei || "").includes(qDigits)) ||
      (o.numero_serie || "").toLowerCase().includes(q);
    return matchesFilter && matchesCanal && !hiddenByArchive && matchesQuery;
  });

  const loteGroups =
    canalFilter === "empresa"
      ? Object.values(
          filtered.reduce((acc, o) => {
            const key = o.lote_id || `sem-lote-${o.id}`;
            if (!acc[key]) acc[key] = { lote_id: o.lote_id, cliente: o.cliente, created_at: o.created_at, itens: [] };
            acc[key].itens.push(o);
            return acc;
          }, {})
        ).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      : null;

  const counts = STATUS.reduce((acc, s) => {
    acc[s.id] = (orders || []).filter((o) => o.status === s.id).length;
    return acc;
  }, {});

  const waLink = current ? whatsappLink(current, originRef.current) : null;

  const overlays = (
    <>
      {confirmDlg && (
        <div className="fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-700 rounded-2xl p-4 space-y-4">
            <p className="text-base text-zinc-100 leading-snug">{confirmDlg.message}</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => answerConfirm(false)} className="bg-zinc-800 text-zinc-100 py-3 rounded-lg text-sm">
                Voltar
              </button>
              <button
                onClick={() => answerConfirm(true)}
                className="bg-amber-500 text-zinc-950 font-medium py-3 rounded-lg text-sm"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
      {avisoPronto && (
        <div className="fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-700 rounded-2xl p-4 space-y-4">
            <p className="text-base text-zinc-100 leading-snug">
              OS #{avisoPronto.numero} pronta. Avisar {String(avisoPronto.cliente || "o cliente").split(" ")[0]} pelo WhatsApp?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setAvisoPronto(null)} className="bg-zinc-800 text-zinc-100 py-3 rounded-lg text-sm">
                Agora não
              </button>
              <button
                onClick={() => {
                  const link = whatsappLink(avisoPronto, originRef.current);
                  setAvisoPronto(null);
                  if (link) window.location.href = link;
                }}
                className="bg-emerald-600 text-white font-medium py-3 rounded-lg text-sm"
              >
                Avisar
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="fixed bottom-6 inset-x-0 z-[70] flex justify-center px-4 pointer-events-none">
          <div className="bg-zinc-100 text-zinc-900 text-sm px-4 py-2.5 rounded-lg shadow-lg">{toast}</div>
        </div>
      )}
    </>
  );

  if (view === "coleta") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-10">
        {overlays}
        <div className="max-w-2xl mx-auto">
          <div className="sticky top-0 bg-zinc-950 border-b border-zinc-800 px-4 py-3 flex items-center gap-3 z-10">
            <button onClick={() => setView("list")} className="text-zinc-400 text-sm">
              Cancelar
            </button>
            <h1 className="text-base font-medium flex-1 text-center">Coleta empresarial</h1>
            <button
              onClick={saveLote}
              disabled={loteSaving}
              className="text-amber-400 text-sm font-medium disabled:opacity-50"
            >
              {loteSaving ? "Salvando…" : "Salvar tudo"}
            </button>
          </div>

          <div className="px-4 pt-4 space-y-5">
            <p className="text-xs text-zinc-400">
              Cadastre de uma vez todos os aparelhos recolhidos na visita. Cada um vira uma OS com número
              próprio pra você avaliar individualmente depois, na loja.
            </p>

            {loteError && (
              <div className="bg-red-950/40 border border-red-800 rounded-lg px-3 py-2.5 text-xs text-red-300">
                {loteError}
              </div>
            )}

            <section className="space-y-3">
              <p className="text-sm uppercase tracking-wide text-zinc-400">Empresa</p>
              <input
                placeholder="Nome da empresa"
                value={loteEmpresa}
                onChange={(e) => setLoteEmpresa(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <input
                placeholder="Telefone / WhatsApp do contato"
                value={loteTelefone}
                onChange={(e) => setLoteTelefone(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <input
                placeholder="CNPJ (opcional)"
                inputMode="numeric"
                value={loteCnpj}
                onChange={(e) => setLoteCnpj(formatCnpj(e.target.value))}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm uppercase tracking-wide text-zinc-400">
                  Aparelhos ({loteItens.length})
                </p>
              </div>

              {loteItens.map((it, idx) => (
                <div key={it.id} className="bg-zinc-900 border border-zinc-700 rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">Aparelho {idx + 1}</span>
                    {loteItens.length > 1 && (
                      <button
                        onClick={() => removeLoteItem(it.id)}
                        className="text-red-500 text-xs"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                  <select
                    value={it.tipo}
                    onChange={(e) => updateLoteItem(it.id, { tipo: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-300 focus:outline-none focus:border-amber-500"
                  >
                    {["Computador", "Notebook", "Tablet", "Celular", "Outro"].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Modelo (ex: Dell i5, iPhone 12)"
                    value={it.aparelho}
                    onChange={(e) => updateLoteItem(it.id, { aparelho: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex gap-2">
                    <input
                      placeholder="IMEI (opcional)"
                      inputMode="numeric"
                      maxLength={17}
                      value={it.imei}
                      onChange={(e) =>
                        updateLoteItem(it.id, { imei: e.target.value.replace(/[^0-9]/g, "") })
                      }
                      className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setLoteScannerError("");
                        setLoteScanner({ itemId: it.id, field: "imei" });
                      }}
                      className="shrink-0 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm"
                    >
                      📷
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      placeholder="Número de série (opcional)"
                      value={it.numero_serie}
                      onChange={(e) => updateLoteItem(it.id, { numero_serie: e.target.value })}
                      className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setLoteScannerError("");
                        setLoteScanner({ itemId: it.id, field: "numero_serie" });
                      }}
                      className="shrink-0 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm"
                    >
                      📷
                    </button>
                  </div>
                  <textarea
                    placeholder="Problema relatado (opcional, pode detalhar depois na avaliação)"
                    value={it.defeito}
                    onChange={(e) => updateLoteItem(it.id, { defeito: e.target.value })}
                    rows={2}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
                  />
                  <PhotoPicker
                    label="Fotos de entrada"
                    photos={it.entry_photos}
                    uploading={it.uploading}
                    onAdd={(dataUrl) => addLoteItemPhoto(it.id, dataUrl)}
                    onView={setViewingPhoto}
                    onRemove={(i) =>
                      updateLoteItem(it.id, { entry_photos: it.entry_photos.filter((_, idx2) => idx2 !== i) })
                    }
                  />
                </div>
              ))}

              <button
                onClick={addLoteItem}
                className="w-full border border-dashed border-zinc-700 text-zinc-400 text-sm py-2.5 rounded-lg"
              >
                + Adicionar aparelho
              </button>
            </section>
          </div>

          {viewingPhoto && (
            <div
              onClick={() => setViewingPhoto(null)}
              className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4"
            >
              <img src={viewingPhoto} alt="" className="max-w-full max-h-full rounded-lg object-contain" />
              <button
                onClick={() => setViewingPhoto(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-zinc-900 text-zinc-200 text-xl"
              >
                ×
              </button>
            </div>
          )}

          {loteScanner && (
            <BarcodeScannerModal
              target={loteScanner.field}
              onClose={() => setLoteScanner(null)}
              onResult={(text) => {
                updateLoteItem(loteScanner.itemId, {
                  [loteScanner.field]: loteScanner.field === "imei" ? text.replace(/[^0-9]/g, "") : text,
                });
                setLoteScanner(null);
              }}
              onError={setLoteScannerError}
              error={loteScannerError}
            />
          )}
        </div>
      </div>
    );
  }

  if (view === "form" && current) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-10">
        {overlays}
        <div className="max-w-2xl mx-auto">
        <div className="sticky top-0 bg-zinc-950 border-b border-zinc-800 px-4 py-3 flex items-center gap-3 z-10">
          <button
            onClick={() => {
              setView("list");
              setCurrent(null);
            }}
            className="text-zinc-400 text-sm"
          >
            Cancelar
          </button>
          <h1 className="text-base font-medium flex-1 text-center">
            {current.id ? `OS #${current.numero}` : "Nova OS"}
          </h1>
          <button
            onClick={saveOrder}
            disabled={saving}
            className="text-amber-400 text-sm font-medium disabled:opacity-50"
          >
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>

        {current.id && (
          <div className="px-4 pt-3 space-y-2">
            <div className="flex gap-2">
              {waLink ? (
                <button
                  onClick={() => {
                    window.location.href = waLink;
                  }}
                  className="flex-1 text-center bg-emerald-600 text-white text-sm py-2 rounded-lg"
                >
                  Avisar por WhatsApp
                </button>
              ) : (
                <button
                  disabled
                  className="flex-1 border border-zinc-800 text-zinc-400 text-sm py-2 rounded-lg"
                  title="Preencha o telefone do cliente"
                >
                  Avisar por WhatsApp
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  const url = `${originRef.current}/acompanhar/${current.id}`;
                  try {
                    await navigator.clipboard.writeText(url);
                    avisar("Link copiado! Envie pro cliente acompanhar o status.");
                  } catch (e) {
                    prompt("Copie o link abaixo:", url);
                  }
                }}
                className="flex-1 border border-zinc-700 text-zinc-300 text-sm py-2 rounded-lg"
              >
                Copiar link do cliente
              </button>
              <button
                onClick={deleteOrder}
                disabled={deleting}
                className="flex-1 border border-red-900 text-red-400 text-sm py-2 rounded-lg disabled:opacity-50"
              >
                {deleting ? "Excluindo…" : "Excluir OS"}
              </button>
            </div>
          </div>
        )}

        <div className="p-4 space-y-5">
          {error && (
            <div className="text-sm text-red-400 bg-red-950/40 border border-red-900 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <section className="space-y-3">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Cliente</p>
            <div className="relative">
            <input
              placeholder="Nome do cliente"
              value={current.cliente}
              onFocus={() => setClienteSugField("cliente")}
              onBlur={() => setTimeout(() => setClienteSugField((f) => (f === "cliente" ? null : f)), 150)}
              onChange={(e) => {
                setClienteSugField("cliente");
                setCurrent({ ...current, cliente: e.target.value });
              }}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            {renderSugestoes("cliente")}
            </div>
            <div className="relative">
            <input
              placeholder="Telefone (com DDD) — exterior: +código do país"
              value={current.telefone}
              onFocus={() => setClienteSugField("telefone")}
              onBlur={() => setTimeout(() => setClienteSugField((f) => (f === "telefone" ? null : f)), 150)}
              onChange={(e) => {
                setClienteSugField("telefone");
                const value = e.target.value;
                let updated = { ...current, telefone: value };
                if (!current.id) {
                  const digits = value.replace(/\D/g, "");
                  if (digits.length >= 10 && !current.cliente) {
                    const match = (orders || []).find(
                      (o) => (o.telefone || "").replace(/\D/g, "") === digits
                    );
                    if (match) {
                      updated = { ...updated, cliente: match.cliente || "", cpf: match.cpf || "", cnpj: match.cnpj || "" };
                      setAutofillNotice(match.cliente || "");
                    }
                  }
                }
                setCurrent(updated);
              }}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            {renderSugestoes("telefone")}
            </div>
            {autofillNotice && (
              <p className="text-xs text-emerald-400">Cliente reconhecido: {autofillNotice}</p>
            )}
            <div className="relative">
            <input
              placeholder="CPF (opcional)"
              inputMode="numeric"
              value={current.cpf}
              onFocus={() => setClienteSugField("cpf")}
              onBlur={() => setTimeout(() => setClienteSugField((f) => (f === "cpf" ? null : f)), 150)}
              onChange={(e) => {
                setClienteSugField("cpf");
                setCurrent({ ...current, cpf: formatCpf(e.target.value) });
              }}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            {renderSugestoes("cpf")}
            </div>
            <input
              placeholder="CNPJ (opcional, se for empresa)"
              inputMode="numeric"
              value={current.cnpj}
              onChange={(e) => setCurrent({ ...current, cnpj: formatCnpj(e.target.value) })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            {(() => {
              const digits = (current.telefone || "").replace(/\D/g, "");
              const historico = digits.length >= 8
                ? (orders || []).filter(
                    (o) => o.id !== current.id && (o.telefone || "").replace(/\D/g, "") === digits
                  )
                : [];
              if (historico.length === 0) return null;
              return (
                <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 space-y-1.5">
                  <p className="text-xs text-zinc-400">
                    Histórico do cliente ({historico.length} {historico.length === 1 ? "OS anterior" : "OS anteriores"})
                  </p>
                  {historico.slice(0, 5).map((o) => (
                    <div key={o.id} className="flex justify-between text-xs text-zinc-400">
                      <span>
                        OS #{o.numero} · {o.aparelho}
                      </span>
                      <span className="text-zinc-400">{statusInfo(o.status).label}</span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>

          <section className="space-y-3">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Aparelho</p>
            <input
              placeholder="Ex: iPhone 12, Notebook Dell i5"
              value={current.aparelho}
              onChange={(e) => setCurrent({ ...current, aparelho: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            <div className="flex gap-2">
              <input
                placeholder="IMEI (só para celulares)"
                inputMode="numeric"
                maxLength={17}
                value={current.imei}
                onChange={(e) => setCurrent({ ...current, imei: e.target.value.replace(/[^0-9]/g, "") })}
                className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => {
                  setScannerError("");
                  setScannerOpen("imei");
                }}
                className="shrink-0 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm"
                title="Ler pela câmera"
              >
                📷
              </button>
              <button
                type="button"
                disabled={!(current.imei || "").trim()}
                onClick={() => consultarImei(current.imei)}
                className="shrink-0 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                title="Copiar IMEI e abrir site de consulta de aparelho impedido"
              >
                🔎 Consultar
              </button>
            </div>
            {imeiConsultaNotice && (
              <p className="text-xs text-emerald-400">
                IMEI copiado! Cole no campo de busca do site que abriu e tire o print do resultado abaixo.
              </p>
            )}
            {(() => {
              const digits = (current.imei || "").trim();
              const dup =
                digits.length >= 6
                  ? (orders || []).find((o) => o.id !== current.id && (o.imei || "").trim() === digits)
                  : null;
              if (!dup) return null;
              return (
                <div className="bg-red-950/40 border border-red-800 rounded-lg px-3 py-2.5 text-xs text-red-300">
                  ⚠ Esse IMEI já está cadastrado na OS #{dup.numero}
                  {dup.cliente ? ` (${dup.cliente})` : ""} de{" "}
                  {dup.created_at ? new Date(dup.created_at).toLocaleDateString("pt-BR") : "data desconhecida"}.
                </div>
              );
            })()}
            <div className="flex gap-2">
              <input
                placeholder="Número de série (opcional, para notebooks etc.)"
                value={current.numero_serie}
                onChange={(e) => setCurrent({ ...current, numero_serie: e.target.value })}
                className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => {
                  setScannerError("");
                  setScannerOpen("numero_serie");
                }}
                className="shrink-0 px-3 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm"
                title="Ler pela câmera"
              >
                📷
              </button>
            </div>
            <textarea
              placeholder="Defeito relatado pelo cliente"
              value={current.defeito}
              onChange={(e) => setCurrent({ ...current, defeito: e.target.value })}
              rows={3}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
            />
            <label
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 border ${
                current.contato_liquido ? "bg-sky-950/40 border-sky-700" : "bg-zinc-900 border-zinc-800"
              }`}
            >
              <button
                type="button"
                onClick={() => setCurrent({ ...current, contato_liquido: !current.contato_liquido })}
                className={`shrink-0 w-5 h-5 rounded border flex items-center justify-center text-xs ${
                  current.contato_liquido
                    ? "bg-sky-500 border-sky-500 text-zinc-950"
                    : "border-zinc-600 text-transparent"
                }`}
              >
                ✓
              </button>
              <span className="flex-1 text-sm text-zinc-300">💧 Aparelho com água / líquido</span>
            </label>
            {current.contato_liquido && (
              <div className="space-y-2">
                <input
                  placeholder="Valor da limpeza R$ (deixe vazio para informar depois)"
                  inputMode="decimal"
                  value={current.limpeza_valor}
                  onChange={(e) => setCurrent({ ...current, limpeza_valor: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-sky-500"
                />
                <p className="text-xs text-sky-300/80">
                  A via de entrada vai sair com o termo de limpeza/desoxidação para o cliente assinar.
                </p>
              </div>
            )}
            <input
              placeholder="Senha / padrão de desbloqueio (opcional)"
              value={current.senha}
              onChange={(e) => setCurrent({ ...current, senha: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
          </section>

          <section className="space-y-3">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Formatação</p>
            <label
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 border ${
                current.formatacao ? "bg-violet-950/40 border-violet-700" : "bg-zinc-900 border-zinc-800"
              }`}
            >
              <button
                type="button"
                onClick={() => setCurrent({ ...current, formatacao: !current.formatacao })}
                className={`shrink-0 w-5 h-5 rounded border flex items-center justify-center text-xs ${
                  current.formatacao
                    ? "bg-violet-500 border-violet-500 text-zinc-950"
                    : "border-zinc-600 text-transparent"
                }`}
              >
                ✓
              </button>
              <span className="flex-1 text-sm text-zinc-300">💾 Formatação / reinstalar o sistema</span>
            </label>
            {current.formatacao && (
              <div className="space-y-2">
                <select
                  value={current.formatacao_backup}
                  onChange={(e) => setCurrent({ ...current, formatacao_backup: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm"
                >
                  <option value="">Backup: o cliente marca no papel</option>
                  <option value="com_backup">Cliente QUER o backup</option>
                  <option value="sem_backup">Cliente NÃO quer o backup (ciente que perde tudo)</option>
                </select>
                <input
                  placeholder="Valor do backup R$ (vazio = a combinar)"
                  inputMode="decimal"
                  value={current.formatacao_backup_valor}
                  onChange={(e) => setCurrent({ ...current, formatacao_backup_valor: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-violet-500"
                />
                <input
                  placeholder="Itens importantes (ex: certificado digital, fotos, planilhas)"
                  value={current.formatacao_obs}
                  onChange={(e) => setCurrent({ ...current, formatacao_obs: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-violet-500"
                />
                <p className="text-xs text-violet-300/80">
                  A via de entrada sai com o termo explicando que formatar apaga tudo, para o cliente marcar e assinar.
                </p>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <p className="text-sm uppercase tracking-wide text-zinc-400">
              Conferência de IMEI/Série (entrada do aparelho)
            </p>
            <select
              value={current.imei_resultado}
              onChange={(e) => setCurrent({ ...current, imei_resultado: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-300 focus:outline-none focus:border-amber-500"
            >
              <option value="">Resultado da conferência…</option>
              {IMEI_RESULTADO.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            <input
              placeholder="Conferido por (quem atendeu)"
              value={current.imei_conferido_por}
              onChange={(e) => setCurrent({ ...current, imei_conferido_por: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            <label className="flex items-center gap-2.5 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5">
              <button
                type="button"
                onClick={() =>
                  setCurrent({
                    ...current,
                    imei_documento_apresentado: !current.imei_documento_apresentado,
                  })
                }
                className={`shrink-0 w-5 h-5 rounded border flex items-center justify-center text-xs ${
                  current.imei_documento_apresentado
                    ? "bg-amber-500 border-amber-500 text-zinc-950"
                    : "border-zinc-600 text-transparent"
                }`}
              >
                ✓
              </button>
              <span className="flex-1 text-sm text-zinc-400">Documento ou nota do aparelho apresentado</span>
            </label>
            <textarea
              placeholder="Observação sobre a conferência (opcional)"
              value={current.imei_obs}
              onChange={(e) => setCurrent({ ...current, imei_obs: e.target.value })}
              rows={2}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
            />
            <input
              placeholder="Resultado da consulta no site de IMEI (ex: sem registro de furto/roubo)"
              value={current.imei_consulta_resultado}
              onChange={(e) => setCurrent({ ...current, imei_consulta_resultado: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            <PhotoPicker
              label="Print da consulta de IMEI"
              photos={current.imei_consulta_fotos || []}
              uploading={uploadingImeiConsulta}
              onAdd={addImeiConsultaPhoto}
              onView={setViewingPhoto}
              onRemove={(i) =>
                setCurrent({
                  ...current,
                  imei_consulta_fotos: (current.imei_consulta_fotos || []).filter((_, idx) => idx !== i),
                })
              }
            />
            {current.imei_conferencia_data && (
              <p className="text-xs text-zinc-400">
                Conferido em {new Date(current.imei_conferencia_data).toLocaleString("pt-BR")}
              </p>
            )}
          </section>

          {checklistTemGrupos(current) && (
            <section className="space-y-3">
              <p className="text-sm uppercase tracking-wide text-zinc-400">
                Estado na entrada (toque só no que o aparelho tem)
              </p>
              {[
                { id: "avaria", titulo: "Avarias / estado" },
                { id: "acessorio", titulo: "Acessórios deixados" },
              ].map((g) => (
                <div key={g.id} className="space-y-1.5">
                  <p className="text-xs text-zinc-400">{g.titulo}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {current.checklist
                      .filter((c) => (c.grupo || "avaria") === g.id)
                      .map((item) => (
                        <span
                          key={item.id}
                          className={`inline-flex items-center rounded-full border text-xs ${
                            item.checked
                              ? "bg-amber-500 border-amber-500 text-zinc-950 font-medium"
                              : "bg-zinc-900 border-zinc-700 text-zinc-400"
                          }`}
                        >
                          <button type="button" onClick={() => toggleChecklistItem(item.id)} className="px-2.5 py-1.5">
                            {item.label}
                          </button>
                          {item.custom && (
                            <button
                              type="button"
                              onClick={() => removeChecklistItem(item.id)}
                              className="pr-2 pl-0.5 opacity-70"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                  </div>
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  placeholder="Outro (digite e adicione)"
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addChecklistItem()}
                  className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <button
                  onClick={addChecklistItem}
                  className="shrink-0 border border-zinc-700 text-zinc-300 text-sm px-3 rounded-lg"
                >
                  Adicionar
                </button>
              </div>
            </section>
          )}

          {!checklistTemGrupos(current) && (
          <section className="space-y-2">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Checklist de vistoria</p>
            <div className="space-y-1.5">
              {current.checklist.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2.5 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5"
                >
                  <button
                    onClick={() => toggleChecklistItem(item.id)}
                    className={`shrink-0 w-5 h-5 rounded border flex items-center justify-center text-xs ${
                      item.checked
                        ? "bg-amber-500 border-amber-500 text-zinc-950"
                        : "border-zinc-600 text-transparent"
                    }`}
                  >
                    ✓
                  </button>
                  <span
                    onClick={() => toggleChecklistItem(item.id)}
                    className={`flex-1 text-sm ${item.checked ? "text-zinc-300" : "text-zinc-400"}`}
                  >
                    {item.label}
                  </span>
                  <button
                    onClick={() => removeChecklistItem(item.id)}
                    className="shrink-0 text-zinc-400 text-sm px-1"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                placeholder="Adicionar item ao checklist"
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addChecklistItem()}
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <button
                onClick={addChecklistItem}
                className="shrink-0 border border-zinc-700 text-zinc-300 text-sm px-3 rounded-lg"
              >
                Adicionar
              </button>
            </div>
          </section>
          )}

          <PhotoPicker
            label="Fotos de entrada"
            photos={current.entry_photos}
            uploading={uploadingEntry}
            onAdd={addEntryPhoto}
            onView={setViewingPhoto}
            onRemove={(i) =>
              setCurrent({ ...current, entry_photos: current.entry_photos.filter((_, idx) => idx !== i) })
            }
          />

          <PhotoPicker
            label="Fotos de saída"
            photos={current.exit_photos}
            uploading={uploadingExit}
            onAdd={addExitPhoto}
            onView={setViewingPhoto}
            onRemove={(i) =>
              setCurrent({ ...current, exit_photos: current.exit_photos.filter((_, idx) => idx !== i) })
            }
          />

          <PhotoPicker
            label="Documentos assinados (foto do termo/nota de entrada e saída)"
            photos={current.docs_assinados || []}
            uploading={uploadingDocs}
            onAdd={addDocAssinadoPhoto}
            onView={setViewingPhoto}
            onRemove={(i) =>
              setCurrent({ ...current, docs_assinados: (current.docs_assinados || []).filter((_, idx) => idx !== i) })
            }
          />

          <section className="space-y-3">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Entrega do aparelho (termo de saída)</p>
            <select
              value={current.saida_tipo}
              onChange={(e) => setCurrent({ ...current, saida_tipo: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm"
            >
              <option value="">Entregue com reparo concluído</option>
              <option value="sem_reparo">Devolvido SEM reparo (orçamento não aprovado)</option>
            </select>
            {current.saida_tipo === "sem_reparo" && (
              <div className="space-y-2">
                <input
                  placeholder={
                    current.contato_liquido
                      ? "Serviço realizado (vazio = limpeza, secagem e desoxidação)"
                      : "Serviço já realizado (ex: Diagnóstico)"
                  }
                  value={current.saida_servicos}
                  onChange={(e) => setCurrent({ ...current, saida_servicos: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <input
                  placeholder="Valor devido R$ (vazio = valor da limpeza)"
                  inputMode="decimal"
                  value={current.saida_valor_devido}
                  onChange={(e) => setCurrent({ ...current, saida_valor_devido: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                />
              </div>
            )}
          </section>

          <section className="space-y-3">
            <p className="text-sm uppercase tracking-wide text-zinc-400">Serviço</p>
            <input
              placeholder="Serviço realizado (ex: Troca de tela, Troca de bateria)"
              value={current.servico}
              onChange={(e) => setCurrent({ ...current, servico: e.target.value })}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Orçamento (R$)"
                inputMode="decimal"
                value={current.orcamento}
                onChange={(e) => setCurrent({ ...current, orcamento: e.target.value })}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <input
                placeholder="Técnico responsável"
                value={current.tecnico}
                onChange={(e) => setCurrent({ ...current, tecnico: e.target.value })}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
            </div>
            <label className="flex items-center gap-2.5 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={current.orcamento_aprovado}
                onChange={(e) => setCurrent({ ...current, orcamento_aprovado: e.target.checked })}
                className="accent-emerald-500 w-4 h-4"
              />
              <span className="text-sm text-zinc-300">Cliente aprovou o orçamento</span>
            </label>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Status</label>
              <select
                value={current.status}
                onChange={(e) => setCurrent({ ...current, status: e.target.value })}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm"
              >
                {STATUS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            {current.status_history?.length > 0 && (
              <div className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 space-y-1">
                <p className="text-xs text-zinc-400">Histórico</p>
                {current.status_history.map((h, i) => (
                  <div key={i} className="flex justify-between text-xs text-zinc-400">
                    <span>{statusInfo(h.status).label}</span>
                    <span className="text-zinc-400">
                      {h.at ? new Date(h.at).toLocaleString("pt-BR") : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <textarea
              placeholder="Observações internas"
              value={current.obs}
              onChange={(e) => setCurrent({ ...current, obs: e.target.value })}
              rows={2}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
            />
          </section>

          {current.id && (
            <section className="space-y-3">
              <p className="text-sm uppercase tracking-wide text-zinc-400">Pagamento (retirada)</p>

              <div className="space-y-1.5">
                {(current.itens_servico || []).map((item) => (
                  <div key={item.id} className="flex gap-2">
                    <input
                      placeholder="Serviço (ex: Troca de tela)"
                      value={item.descricao}
                      onChange={(e) => updateServiceItem(item.id, "descricao", e.target.value)}
                      className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                    />
                    <input
                      placeholder="Preço"
                      inputMode="decimal"
                      value={item.preco}
                      onChange={(e) => updateServiceItem(item.id, "preco", e.target.value)}
                      className="w-24 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      onClick={() => removeServiceItem(item.id)}
                      className="shrink-0 text-zinc-400 text-sm px-1"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                onClick={addServiceItem}
                className="w-full border border-zinc-700 text-zinc-300 text-sm py-2 rounded-lg"
              >
                + Adicionar serviço
              </button>

              <div className="grid grid-cols-2 gap-3">
                <p className="text-sm text-zinc-300 -mb-2">Valor total (R$)</p>
                <p className="text-sm text-zinc-300 -mb-2">Forma de pagamento</p>
                <input
                  placeholder="Valor total (R$)"
                  inputMode="decimal"
                  value={current.valor_pago}
                  onChange={(e) => setCurrent({ ...current, valor_pago: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                />
                <select
                  value={current.forma_pagamento}
                  onChange={(e) => setCurrent({ ...current, forma_pagamento: e.target.value })}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm"
                >
                  <option value="">Forma de pagamento</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="pix">Pix</option>
                  <option value="debito">Cartão débito</option>
                  <option value="credito">Cartão crédito</option>
                </select>
              </div>
              <PagamentosOS ordem={current} pagamentos={pagamentos} onChanged={loadPagamentos} />
              <p className="text-sm text-zinc-300 -mb-2">Garantia (dias)</p>
              <input
                placeholder="Garantia (dias)"
                inputMode="numeric"
                value={current.garantia_dias}
                onChange={(e) => setCurrent({ ...current, garantia_dias: e.target.value.replace(/[^0-9]/g, "") })}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500"
              />
              <button
                onClick={async () => {
                  if (!current.forma_pagamento || !current.valor_pago) {
                    setError("Preencha valor e forma de pagamento antes de emitir o cupom.");
                    return;
                  }
                  setError("");
                  const dataPagamento = current.data_pagamento || new Date().toISOString();
                  const updated = { ...current, data_pagamento: dataPagamento };
                  try {
                    await fetch(`/api/orders/${current.id}`, {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(updated),
                    });
                    setCurrent(updated);
                  } catch (e) {}
                  printPaymentReceipt(updated, "80mm");
                }}
                className="w-full bg-emerald-600 text-white text-sm font-medium py-2.5 rounded-lg"
              >
                Emitir cupom de pagamento
              </button>
            </section>
          )}
        </div>

        {current.id && (
          <div className="px-4 pb-8">
            <button
              onClick={() => setPrintMenu(true)}
              className="w-full bg-amber-500 text-zinc-950 font-medium text-sm py-3 rounded-lg"
            >
              Imprimir
            </button>
          </div>
        )}

        {printMenu && (
          <div onClick={() => setPrintMenu(false)} className="fixed inset-0 bg-black/70 z-50 flex items-end justify-center">
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-zinc-900 border-t border-zinc-800 rounded-t-2xl p-4 space-y-2">
              <p className="text-sm text-zinc-400 text-center mb-2">Imprimir (térmica 80mm)</p>
              {[
                { label: "Via interna", fn: printOrder, show: true },
                { label: "Via do cliente (assinar)", fn: printCustomerReceipt, show: true },
                { label: "Conferência de IMEI", fn: printImeiProof, show: !!(current.imei || current.numero_serie) },
                { label: "Termo de entrega", fn: printDeliveryTerm, show: true },
              ]
                .filter((d) => d.show)
                .map((d) => (
                  <button
                    key={d.label}
                    onClick={() => {
                      d.fn(current, "80mm");
                      setPrintMenu(false);
                    }}
                    className="w-full text-center bg-zinc-800 text-zinc-100 text-sm py-3 rounded-lg"
                  >
                    {d.label}
                  </button>
                ))}
              <button onClick={() => setPrintMenu(false)} className="w-full text-center text-zinc-400 text-sm py-2">
                Cancelar
              </button>
            </div>
          </div>
        )}

        {viewingPhoto && (
          <div
            onClick={() => setViewingPhoto(null)}
            className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4"
          >
            <img src={viewingPhoto} alt="" className="max-w-full max-h-full rounded-lg object-contain" />
            <button
              onClick={() => setViewingPhoto(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-zinc-900 text-zinc-200 text-xl"
            >
              ×
            </button>
          </div>
        )}

        {scannerOpen && (
          <BarcodeScannerModal
            target={scannerOpen}
            onClose={() => setScannerOpen(null)}
            onResult={(text) => {
              setCurrent((c) => ({
                ...c,
                [scannerOpen]: scannerOpen === "imei" ? text.replace(/[^0-9]/g, "") : text,
              }));
              setScannerOpen(null);
            }}
            onError={setScannerError}
            error={scannerError}
          />
        )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {overlays}
      <div className="max-w-2xl mx-auto">
      <div className="sticky top-0 bg-zinc-950 border-b border-zinc-800 px-4 pt-4 pb-3 z-10">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h1 className="text-lg font-medium whitespace-nowrap">Ordens de serviço</h1>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={openNew}
              className="bg-amber-500 text-zinc-950 text-sm font-medium px-3 py-1.5 rounded-lg whitespace-nowrap"
            >
              + Nova OS
            </button>
            <button
              onClick={async () => {
                await fetch("/api/logout", { method: "POST" });
                window.location.href = "/login";
              }}
              className="text-zinc-400 text-sm px-2 py-1.5"
            >
              Sair
            </button>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-3">
          {[
            { label: "🏢 Coleta", onClick: openColeta },
            { label: "📊 Painel", onClick: () => setShowDashboard(true) },
            { label: "💾 Backup", onClick: fazerBackup, disabled: !!backupMsg },
            { label: "♻ Restaurar", onClick: () => setShowRestaurar(true) },
            { label: "⬇ CSV", onClick: () => exportCsv(filtered) },
            ...(pushStatus === "off" ? [{ label: "🔔 Ativar avisos", onClick: enablePush, destaque: true }] : []),
          ].map((b) => (
            <button
              key={b.label}
              onClick={b.onClick}
              disabled={b.disabled}
              className={`shrink-0 whitespace-nowrap text-sm px-3 py-1.5 rounded-full border disabled:opacity-50 ${
                b.destaque ? "border-amber-700 text-amber-300" : "border-zinc-700 text-zinc-200"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
        <input
          placeholder="Buscar por cliente, aparelho, telefone, CPF, IMEI ou número"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm placeholder-zinc-500 focus:outline-none focus:border-amber-500 mb-3"
        />
        <div className="mb-2">
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={!hideDelivered}
              onChange={(e) => setHideDelivered(!e.target.checked)}
              className="accent-amber-500 w-4 h-4"
            />
            Mostrar entregues/canceladas
          </label>
        </div>
        {backupMsg ? (
          <div className="mb-2 rounded-lg border border-zinc-600 bg-zinc-900 px-3 py-2 text-sm text-zinc-200">
            {backupMsg} <span className="text-zinc-400">Não feche esta tela.</span>
          </div>
        ) : (
          diasBackup !== undefined &&
          (diasBackup === null || diasBackup >= 30) && (
            <div className="mb-2 rounded-lg border border-amber-600 bg-amber-950/40 px-3 py-2 flex items-center justify-between gap-3">
              <p className="text-sm text-amber-200">
                {diasBackup === null
                  ? "Você ainda não fez nenhum backup neste computador."
                  : `Faz ${diasBackup} dias desde o último backup.`}
              </p>
              <button onClick={fazerBackup} className="shrink-0 bg-amber-500 text-zinc-950 text-sm font-medium px-3 py-1.5 rounded-lg">
                Fazer agora
              </button>
            </div>
          )
        )}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 mb-2">
          {[
            { id: "todos", label: "Todos" },
            { id: "balcao", label: "Balcão" },
            { id: "empresa", label: "🏢 Empresas" },
          ].map((c) => (
            <button
              key={c.id}
              onClick={() => setCanalFilter(c.id)}
              className={`shrink-0 text-xs px-3 py-1.5 rounded-full border ${
                canalFilter === c.id
                  ? "bg-amber-500 text-zinc-950 border-amber-500"
                  : "border-zinc-700 text-zinc-400"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
          <button
            onClick={() => setFilter("todos")}
            className={`shrink-0 text-xs px-3 py-1.5 rounded-full border ${
              filter === "todos"
                ? "bg-zinc-100 text-zinc-900 border-zinc-100"
                : "border-zinc-700 text-zinc-400"
            }`}
          >
            Todos ({(orders || []).length})
          </button>
          {STATUS.map((s) => (
            <button
              key={s.id}
              onClick={() => setFilter(s.id)}
              className={`shrink-0 text-xs px-3 py-1.5 rounded-full border flex items-center gap-1.5 ${
                filter === s.id
                  ? "bg-zinc-100 text-zinc-900 border-zinc-100"
                  : "border-zinc-700 text-zinc-400"
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
              {s.label} ({counts[s.id] || 0})
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-3">
        {error && <p className="text-sm text-red-400 mb-3">{error}</p>}

        {stalledOrders.length > 0 && (
          <div className="bg-amber-950/40 border border-amber-800 rounded-lg px-3 py-2 mb-3 text-xs text-amber-300">
            ⏰ {stalledOrders.length} {stalledOrders.length === 1 ? "ordem parada" : "ordens paradas"} há
            5 dias ou mais sem mudar de status.
          </div>
        )}

        {orders === null && (
          <p className="text-sm text-zinc-400 py-10 text-center">Carregando ordens…</p>
        )}

        {orders !== null && filtered.length === 0 && (
          <div className="py-14 text-center">
            <p className="text-sm text-zinc-400 mb-1">Nenhuma ordem encontrada.</p>
            <p className="text-xs text-zinc-400">
              {(orders || []).length === 0
                ? "Toque em + Nova OS para registrar o primeiro aparelho."
                : "Tente outro filtro ou termo de busca."}
            </p>
          </div>
        )}

        <div className="space-y-2">
          {(() => {
            const renderCard = (o) => {
              const s = statusInfo(o.status);
              const novoChecklist = checklistTemGrupos(o);
              const checkedCount = novoChecklist
                ? checklistMarcados(o, "avaria").length
                : (o.checklist || []).filter((c) => c.checked).length;
              const totalCount = novoChecklist ? checkedCount : (o.checklist || []).length;
              return (
                <div
                  key={o.id}
                  onClick={() => openEdit(o)}
                  className={`bg-zinc-900 border border-zinc-700 border-l-4 ${s.border} rounded-lg px-3 py-3 cursor-pointer`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs text-zinc-400">
                      OS #{o.numero} {o.canal === "empresa" && <span className="text-zinc-400">🏢</span>}
                      {o.contato_liquido && <span title="Aparelho com água/líquido"> 💧</span>}
                      {o.formatacao && <span title="Formatação"> 💾</span>}
                    </span>
                    <span className={`text-xs ${s.text}`}>{s.label}</span>
                  </div>
                  <p className="text-sm font-medium">{o.cliente}</p>
                  <p className="text-xs text-zinc-400">{o.aparelho}</p>
                  {o.orcamento_aprovado && (
                    <p className="text-xs text-emerald-400">✓ Orçamento aprovado</p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-zinc-400">
                    {o.orcamento && <span>Orçamento: R$ {o.orcamento}</span>}
                    {totalCount > 0 && (
                      <span>
                        {novoChecklist
                          ? `${checkedCount} ${checkedCount === 1 ? "avaria" : "avarias"} na entrada`
                          : `Checklist: ${checkedCount}/${totalCount}`}
                      </span>
                    )}
                    {(o.entry_photos?.length > 0 || o.exit_photos?.length > 0 || o.docs_assinados?.length > 0) && (
                      <span>
                        Fotos: {o.entry_photos?.length || 0} entrada, {o.exit_photos?.length || 0} saída{o.docs_assinados?.length > 0 ? `, ${o.docs_assinados.length} assinado(s)` : ""}
                      </span>
                    )}
                    {o.status !== "entregue" && daysSince(lastStatusChangeDate(o)) >= 5 && (
                      <span className="text-amber-400">
                        ⏰ Parada há {daysSince(lastStatusChangeDate(o))}d
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5 mt-2 overflow-x-auto">
                    {STATUS.map((st) => (
                      <button
                        key={st.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setStatusQuick(o, st.id);
                        }}
                        className={`shrink-0 w-2.5 h-2.5 rounded-full ${st.dot} ${
                          o.status === st.id ? "ring-2 ring-offset-1 ring-offset-zinc-900 ring-zinc-100" : "opacity-40"
                        }`}
                        title={st.label}
                      />
                    ))}
                  </div>
                </div>
              );
            };

            if (loteGroups) {
              return loteGroups.map((g) => (
                <div key={g.lote_id || g.itens[0]?.id} className="space-y-2">
                  <p className="text-xs text-zinc-400 pt-2 first:pt-0">
                    🏢 {g.cliente} — {g.itens.length} {g.itens.length === 1 ? "aparelho" : "aparelhos"}
                    {g.created_at ? ` · ${new Date(g.created_at).toLocaleDateString("pt-BR")}` : ""}
                  </p>
                  {g.itens.map(renderCard)}
                </div>
              ));
            }
            return filtered.map(renderCard);
          })()}
        </div>
      </div>

      {showRestaurar && <RestaurarBackup ordens={orders || []} onClose={() => setShowRestaurar(false)} onDone={() => load({ silent: true })} />}

      {showDashboard && (
        <Painel
          orders={orders || []}
          pagamentos={pagamentos}
          metaFaturamento={metaFaturamento}
          metaInput={metaInput}
          setMetaInput={setMetaInput}
          saveMeta={saveMeta}
          onClose={() => setShowDashboard(false)}
        />
      )}
      </div>
    </div>
  );
}
