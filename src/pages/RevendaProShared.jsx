/** Peças usadas pelas telas do Revenda Pro. */
import { useState } from "react";
import { Badge, Modal, useAction } from "../ui.jsx";
import { Icon } from "./RevendaProIcons.jsx";

/** Número em destaque, no formato do painel Revenda Pro. */
export const Stat = ({ label, value, hint }) => (
  <div className="rp-stat"><span>{label}</span><b>{value}</b><small>{hint || "\u00a0"}</small></div>
);
export const Stats = ({ children }) => <div className="rp-stats">{children}</div>;

/** Cartão com título e ícone. */
export const Card = ({ icon, title, children, narrow }) => (
  <section className={`card rp-card ${narrow ? "rp-narrow" : ""}`}>
    {title && <h3>{icon && <Icon name={icon} />}{title}</h3>}
    {children}
  </section>
);

/** Degrau na escada: 0 = topo da rede, 1 = logo abaixo, 2 = daí para baixo. */
export const LEVEL_NAME = ["Revenda Master", "Revenda", "Sub-revenda"];

export const brl = (cents) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const STATE = { trial: ["Teste grátis", "info"], active: ["Ativa", "ok"], grace: ["Vencida (na carência)", "warn"], disabled: ["Desativada", "bad"] };
export const State = ({ account }) => account.status !== "active"
  ? <Badge status={account.status} />
  : <Badge status={account.state} label={STATE[account.state]?.[0]} />;

/** Formulário em modal: envia uma vez, mostra o erro do servidor e fecha só quando dá certo. */
export function FormModal({ title, submitLabel, cancelLabel = "Cancelar", valid, danger, onSubmit, onClose, onDone, success, children }) {
  const run = useAction();
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const ok = await run(onSubmit, success);
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>{cancelLabel}</button>
          <button className={`btn ${danger ? "danger" : "primary"}`} disabled={!valid || busy}>{busy ? "Aguarde…" : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

const money = (cents) => (cents != null ? (cents / 100).toFixed(2).replace(".", ",") : "");

/** Faixas de preço no formulário (texto) e de volta para o servidor. `toCents` vem do kit do painel. */
export const tiersToForm = (tiers) => (tiers ?? []).map((t) => ({ key: crypto.randomUUID(), min: String(t.min), price: money(t.priceCents) }));
export const tiersFromForm = (rows, toCents) => rows.map((r) => ({ min: Number(r.min), priceCents: toCents(r.price) }));
export function tiersValid(rows, toCents) {
  const tiers = tiersFromForm(rows, toCents);
  return tiers.every((t) => Number.isInteger(t.min) && t.min >= 2 && t.min <= 1000 && t.priceCents >= 100 && t.priceCents <= 1_000_000) &&
    new Set(tiers.map((t) => t.min)).size === tiers.length;
}

export function TierEditor({ rows, onChange, toCents }) {
  const set = (key, field) => (e) => onChange(rows.map((r) => (r.key === key ? { ...r, [field]: e.target.value } : r)));
  return (
    <div className="rp-tiers">
      <strong>Preço por quantidade</strong>
      <p className="muted">A partir de tantos créditos numa compra, cada um passa a custar o valor da faixa.</p>
      {rows.map((row) => {
        const cents = toCents(row.price);
        return (
          <div className="rp-tier" key={row.key}>
            <label>A partir de<input type="number" min="2" max="1000" value={row.min} onChange={set(row.key, "min")} /></label>
            <label>Cada crédito (R$)<input inputMode="decimal" value={row.price} onChange={set(row.key, "price")} /></label>
            <span className="muted">{Number(row.min) >= 2 && cents > 0 ? `${row.min} = ${brl(cents * Number(row.min))}` : "—"}</span>
            <button type="button" className="btn danger" onClick={() => onChange(rows.filter((r) => r.key !== row.key))}>Remover</button>
          </div>
        );
      })}
      {rows.length < 20 && <button type="button" className="btn" onClick={() => onChange([...rows, { key: crypto.randomUUID(), min: "", price: "" }])}>Adicionar faixa</button>}
    </div>
  );
}
