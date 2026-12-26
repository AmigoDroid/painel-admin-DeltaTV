/** Instalar o painel como aplicativo (no Android o Chrome gera e instala o app sozinho). Igual ao do Revenda Pro. */
import { useEffect, useState } from "react";
import { Modal } from "./ui.jsx";

let deferred = null; // o navegador avisa uma vez só, por isso é guardado assim que o painel carrega
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());
if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener("appinstalled", () => { deferred = null; notify(); });
}

const media = (q) => Boolean(window.matchMedia?.(q).matches);
const standalone = () => media("(display-mode: standalone)") || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isTouch = () => media("(pointer: coarse)") || media("(any-pointer: coarse)"); // celular ou tablet, mesmo em "versão para computador"

export function registerApp() {
  if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
}

export function InstallButton({ className = "btn" }) {
  const [, refresh] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const fn = () => refresh((n) => n + 1); listeners.add(fn); return () => listeners.delete(fn); }, []);

  if (standalone() || (!deferred && !isTouch())) return null; // já instalado, ou computador sem essa opção

  const label = isTouch() ? "Instalar no celular" : "Instalar no PC";
  const install = async () => {
    if (!deferred) return setHelp(true);
    const event = deferred;
    deferred = null; // cada aviso do navegador só pode ser usado uma vez
    try { await event.prompt(); } catch { setHelp(true); }
    notify();
    return undefined;
  };

  return (
    <>
      <button type="button" className={className} onClick={install}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12M7 10.5l5 5 5-5M4 20h16" />
        </svg>
        {label}
      </button>
      {help && (
        <Modal title={label} onClose={() => setHelp(false)}>
          {isIos() ? (
            <ol className="install-steps">
              <li>Abra este endereço no <b>Safari</b>.</li>
              <li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
              <li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li>
            </ol>
          ) : (
            <ol className="install-steps">
              <li>Abra este endereço no <b>Chrome</b> (não dentro do WhatsApp ou Instagram).</li>
              <li>Toque no menu <b>⋮</b>.</li>
              <li>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
            </ol>
          )}
          <button type="button" className="btn primary block" onClick={() => setHelp(false)}>Entendi</button>
        </Modal>
      )}
    </>
  );
}
