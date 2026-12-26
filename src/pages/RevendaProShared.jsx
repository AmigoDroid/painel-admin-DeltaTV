/** Peças usadas pelas telas do Revenda Pro. */
import { useEffect, useState } from "react";
import { API_URL, api } from "../api.js";
import { Badge, Modal, useAction } from "../ui.jsx";
import { Icon } from "./RevendaProIcons.jsx";

/** Número em destaque, no formato do painel Revenda Pro. */
export const Stat = ({ label, value, hint, icon, tone = "" }) => (
  <div className="rp-stat"><span>{icon && <Chip icon={icon} tone={tone} />}{label}</span><b>{value}</b><small>{hint || "\u00a0"}</small></div>
);
/** Ícone num quadradinho com a cor do assunto: ok, info, warn, bad ou a cor do painel. */
export const Chip = ({ icon, tone = "" }) => <i className={`rp-chip ${tone && `is-${tone}`}`}><Icon name={icon} /></i>;
/** Ícone de cada degrau: coroa no topo, maleta na revenda, pessoa daí para baixo. */
export const LEVEL_ICON = ["crown", "briefcase", "user"];

/* Fotos de perfil: pedidas de uma vez para todas as contas da tela e guardadas enquanto o painel está aberto. */
const photos = new Map(); const waiting = new Map(); let timer = null;
function loadPhoto(base, id, version, done) {
  const key = `${id}:${version}`;
  if (photos.has(key)) return done(photos.get(key));
  waiting.set(key, { base, id, done: [...(waiting.get(key)?.done ?? []), done] });
  timer ??= setTimeout(() => {
    timer = null;
    const jobs = [...waiting.entries()]; waiting.clear();
    for (let i = 0; i < jobs.length; i += 50) {
      const part = jobs.slice(i, i + 50);
      api(`${base}/photos`, { method: "POST", body: { ids: [...new Set(part.map(([, j]) => j.id))] } }).then(
        ({ data }) => { for (const x of data) photos.set(`${x.id}:${x.photo}`, x.image); for (const [k, j] of part) j.done.forEach((fn) => fn(photos.get(k) ?? null)); }, () => {});
    }
  }, 30);
  return undefined;
}

/** Ícone da revenda: a logo que ela colocou no painel; sem logo, a foto de perfil; sem foto, a inicial do nome. */
export function AccountIcon({ account, base, size = 38 }) {
  const { logoUrl, photo } = account.icon ?? {};
  const [image, setImage] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    setImage(null);
    if (photo && (!logoUrl || failed)) loadPhoto(base, account.id, photo, (src) => { if (on) setImage(src); });
    return () => { on = false; };
  }, [base, account.id, photo, logoUrl, failed]);
  const src = logoUrl && !failed ? new URL(logoUrl, API_URL).href : image;
  const tone = [...account.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 6; // a mesma conta tem sempre a mesma cor
  return (
    <span className={`rp-icon tone-${tone} ${src ? "has-image" : ""}`} style={{ "--size": `${size}px` }} aria-hidden="true">
      {src ? <img src={src} alt="" onError={() => (logoUrl && !failed ? setFailed(true) : setImage(null))} /> : (account.name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}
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

/** `base` = valor de 1 crédito: mostra o desconto de cada faixa e avisa quando ela ficou para trás de uma mudança de preço. */
export function TierEditor({ rows, onChange, toCents, base = 0, was = 0 }) {
  // Mudou o valor de 1 crédito e as faixas continuam as mesmas: oferece subir (ou descer) junto, na mesma proporção.
  const [seen] = useState(() => JSON.stringify(rows.map((r) => [r.min, r.price])));
  const stale = was > 0 && base > 0 && was !== base && rows.length > 0 && JSON.stringify(rows.map((r) => [r.min, r.price])) === seen;
  const follow = () => onChange(rows.map((r) => ({ ...r, price: money(Math.max(100, Math.round((toCents(r.price) || 0) * base / was))) })));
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
            {base > 0 && cents > 0 && <small className={cents > base ? "rp-steps-bad" : "muted"}>{cents > base ? `Mais caro que comprar 1 (${brl(base)})` : cents === base ? "Igual a comprar 1" : `${Math.round((1 - cents / base) * 100)}% mais barato que 1 crédito`}</small>}
            <button type="button" className="btn danger" onClick={() => onChange(rows.filter((r) => r.key !== row.key))}>Remover</button>
          </div>
        );
      })}
      {stale && <div className="rp-steps-warn">Você mudou o valor de 1 crédito de {brl(was)} para {brl(base)}, mas as faixas continuam com o preço antigo.{" "}
        <button type="button" className="btn" onClick={follow}>Ajustar as faixas junto</button></div>}
      {rows.length < 20 && <button type="button" className="btn" onClick={() => onChange([...rows, { key: crypto.randomUUID(), min: "", price: "" }])}>Adicionar faixa</button>}
    </div>
  );
}

/* ---------- Degraus do preço do crédito ---------- */
const addMarkup = (cents, { mode, value }) => (mode === "fixed" ? cents + value : mode === "percent" ? Math.round((cents * (10_000 + value)) / 10_000) : cents);
export const STEP_MODES = [["off", "Mesmo preço para toda a rede"], ["fixed", "Somar um valor fixo (R$)"], ["percent", "Somar uma porcentagem (%)"]];
const LADDER = ["Você vende para o Master", "Master vende para a revenda", "Revenda vende para a de baixo", "4º degrau", "5º degrau", "6º degrau"];

/** Regra no formulário (texto) e de volta para o servidor (centavos ou centésimos de %). */
export const ruleToForm = ({ mode, value, maxCents }) => ({ mode: mode || "off", value: value ? money(value) : "", max: money(maxCents) });
export const ruleFromForm = (f, toCents) => ({ mode: f.mode, value: f.mode === "off" ? 0 : toCents(f.value) || 0, maxCents: f.max.trim() ? toCents(f.max) : null });
export function ruleValid(f, toCents, base, needsCap) {
  const r = ruleFromForm(f, toCents);
  const capOk = r.maxCents == null ? !(f.max.trim() || r.mode !== "off" || needsCap) : r.maxCents >= base && r.maxCents <= 1_000_000;
  return capOk && (r.mode === "off" || (r.value > 0 && r.value <= 1_000_000));
}

/** Regra dos degraus com a prévia de quanto cada um paga e ganha. `base` = o que o topo paga; `fee` = mensalidade do painel. */
export function StepRule({ form, onChange, toCents, base, tiers = [], fee, needsCap }) {
  const set = (key) => (e) => onChange({ ...form, [key]: e.target.value });
  const rule = ruleFromForm(form, toCents);
  const cap = rule.maxCents ?? Infinity;
  const on = form.mode !== "off";
  const climb = (start) => LADDER.reduce((list, _, i) => [...list, Math.min(i && on ? addMarkup(list[i - 1], rule) : start, cap)], []);
  const prices = base > 0 ? climb(base) : [];
  const columns = tiers.filter((t) => t.min >= 2 && t.priceCents > 0).sort((x, y) => x.min - y.min).map((t) => ({ min: t.min, prices: climb(t.priceCents) }));
  const over = fee > 0 ? prices.findIndex((p) => p > fee) : -1;
  return (
    <div className="rp-steps">
      <label className="rp-steps-field">Quanto o crédito sobe em cada degrau
        <select value={form.mode} onChange={set("mode")}>{STEP_MODES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
      </label>
      {on && <label className="rp-steps-field">{form.mode === "fixed" ? "Lucro por crédito (R$)" : "Lucro por crédito (%)"}
        <input inputMode="decimal" value={form.value} onChange={set("value")} placeholder={form.mode === "fixed" ? "Ex.: 2,00" : "Ex.: 10"} required />
        <small className="muted">É o ganho de quem vende, em cada crédito.{form.mode === "percent" ? " A porcentagem é sobre o que a própria revenda pagou." : ""}</small>
      </label>}
      {(on || needsCap || form.max.trim()) && <label className="rp-steps-field">Preço máximo do crédito (R$)
        <input inputMode="decimal" value={form.max} onChange={set("max")} placeholder="Ex.: 20,00" />
        <small className="muted">Proteção: o crédito nunca passa deste valor em nenhum degrau.</small>
        {rule.maxCents != null && rule.maxCents < base && <small className="rp-steps-bad">Não pode ser menor que o valor do crédito ({brl(base)}).</small>}
      </label>}
      {on && rule.value > 0 && prices.length > 0 && <div className="table-wrap"><table className="rp-steps-table">
        <thead><tr><th>Degrau</th><th>{columns.length ? "1 crédito" : "Paga por crédito"}</th>{columns.map((c) => <th key={c.min}>{c.min} ou mais</th>)}<th>{columns.length ? "Lucro" : "Lucro de quem vende"}</th></tr></thead>
        <tbody>{prices.map((p, i) => (
          <tr key={LADDER[i]}><td>{LADDER[i]}</td><td><b>{brl(p)}</b>{p === cap && <small className="muted"> máximo</small>}</td>{columns.map((c) => <td key={c.min}><b>{brl(c.prices[i])}</b>{c.prices[i] === cap && <small className="muted"> máximo</small>}</td>)}<td>{i ? brl(p - prices[i - 1]) : "—"}</td></tr>
        ))}</tbody>
      </table></div>}
      {on && columns.length > 0 && <small className="muted">Valores de cada crédito, conforme a quantidade da compra. O lucro é o de 1 crédito.</small>}
      {on && over > 0 && <p className="rp-steps-warn">Atenção: neste ponto o crédito ({brl(prices[over])}) passa da mensalidade do painel ({brl(fee)}). Quem renovar uma revenda abaixo recebe {brl(fee)} e gasta um crédito que custou mais. Aumente a mensalidade ou diminua o preço máximo.</p>}
    </div>
  );
}
