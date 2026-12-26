import { useRef, useState } from "react";
import { api } from "../api.js";
import { Empty, Field, LoadError, Modal, Pager, Table, RowMenu, fmtDateTime, fmtMoney, toCents, useAction, useList, useLoad, useUi } from "../ui.jsx";
import "./admin-payments.css";

const SOURCE = { revenda_pro: "Revenda Pro", network: "Cobrança da rede", manual: "Lançada à mão" };
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const monthStart = () => `${today().slice(0, 8)}01`;
const pct = (v) => `${(v / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const ruleText = (r) => (!r || r.kind === "none" ? "Sem regra" : r.kind === "percent" ? `${pct(r.value)} de cada venda` : `${fmtMoney(r.value)} por venda`);
const shareOf = (r, cents) => (!r || r.kind === "none" || !cents ? 0 : r.kind === "percent" ? Math.round((cents * r.value) / 10000) : Math.min(r.value, cents));
const shortDate = (v) => new Date(v).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
/** Aceita "10", "10,5" e "10.5"; devolve centésimos de por cento. */
const toBps = (text) => { const t = String(text).trim().replace("%", "").replace(",", "."); if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null; const v = Math.round(Number(t) * 100); return v >= 1 && v <= 10000 ? v : null; };
const Stat = ({ label, value, hint }) => <div className="card stat"><small>{label}</small><strong>{value}</strong><span>{hint}</span></div>;
const Balance = ({ cents }) => <Stat label={cents < 0 ? "Crédito com a DeltaTV" : "Saldo a pagar"} value={fmtMoney(Math.abs(cents))} hint={cents < 0 ? "pagou mais do que a parte devida" : "parte da DeltaTV menos o que já foi pago"} />;

function SaleDialog({ admins, onClose, onSaved }) {
  const [f, setF] = useState({ adminId: "", value: "", soldOn: today(), customer: "", description: "" });
  const [busy, setBusy] = useState(false);
  const requestId = useRef(crypto.randomUUID()); // repetir o envio não lança duas vezes
  const run = useAction();
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));
  const cents = toCents(f.value);
  const submit = async (e) => {
    e.preventDefault();
    if (!cents || busy) return;
    setBusy(true);
    const body = { requestId: requestId.current, amountCents: cents, soldOn: f.soldOn, ...(f.customer.trim() ? { customer: f.customer.trim() } : {}), ...(f.description.trim() ? { description: f.description.trim() } : {}), ...(admins ? { adminId: f.adminId } : {}) };
    const ok = await run(() => api(admins ? "/admin/admin-sales" : "/admin/workspace/sales", { method: "POST", body }), "Venda registrada.");
    setBusy(false);
    if (ok) { onSaved(); onClose(); }
  };
  return <Modal title="Registrar venda" onClose={onClose}><form className="ap-dialog" onSubmit={submit}>
    <p className="muted">Use para vendas feitas por fora. As pagas pelo Revenda Pro e pelas cobranças da rede entram sozinhas: não lance de novo.</p>
    {admins && <Field label="Admin"><select required value={f.adminId} onChange={set("adminId")}><option value="">Escolha</option>{admins.map((a) => <option key={a.adminId} value={a.adminId}>{a.adminName}</option>)}</select></Field>}
    <Field label="Valor da venda (R$)"><input required inputMode="decimal" autoComplete="off" placeholder="0,00" value={f.value} onChange={set("value")} /></Field>
    {f.value && !cents && <span className="error" role="alert">Digite um valor válido, como 150,00.</span>}
    <Field label="Data da venda"><input required type="date" max={today()} value={f.soldOn} onChange={set("soldOn")} /></Field>
    <Field label="Cliente (opcional)"><input maxLength={160} value={f.customer} onChange={set("customer")} /></Field>
    <Field label="O que foi vendido (opcional)"><input maxLength={200} placeholder="Ex.: 10 créditos" value={f.description} onChange={set("description")} /></Field>
    <button className="btn primary" disabled={busy || !cents}>{busy ? "Salvando…" : "Registrar venda"}</button>
  </form></Modal>;
}

function RuleDialog({ admin, onClose, onSaved }) {
  const current = admin.rule;
  const [kind, setKind] = useState(current?.kind || "percent");
  const [value, setValue] = useState(!current || current.kind === "none" ? "" : (current.value / 100).toFixed(2).replace(".", ","));
  const [past, setPast] = useState(false), [from, setFrom] = useState(monthStart()), [busy, setBusy] = useState(false);
  const history = useLoad(() => api(`/admin/admin-sales/rules/${admin.adminId}`), [admin.adminId]);
  const run = useAction();
  const parsed = kind === "none" ? 0 : kind === "percent" ? toBps(value) : toCents(value) || null;
  const submit = async (e) => {
    e.preventDefault();
    if (parsed == null || busy) return;
    setBusy(true);
    const ok = await run(() => api(`/admin/admin-sales/rules/${admin.adminId}`, { method: "PUT", body: { kind, value: parsed, ...(past ? { from } : {}) } }), "Regra salva.");
    setBusy(false);
    if (ok) { onSaved(); onClose(); }
  };
  return <Modal title={`Parte da DeltaTV: ${admin.adminName}`} onClose={onClose}><form className="ap-dialog" onSubmit={submit}>
    <Field label="Como cobrar"><select value={kind} onChange={(e) => { setKind(e.target.value); setValue(""); }}><option value="percent">Porcentagem de cada venda</option><option value="fixed">Valor fixo por venda</option><option value="none">Não cobrar</option></select></Field>
    {kind !== "none" && <Field label={kind === "percent" ? "Porcentagem (%)" : "Valor por venda (R$)"}><input required inputMode="decimal" autoComplete="off" placeholder={kind === "percent" ? "Ex.: 10" : "Ex.: 5,00"} value={value} onChange={(e) => setValue(e.target.value)} /></Field>}
    {value && parsed == null && <span className="error" role="alert">{kind === "percent" ? "Digite de 0,01 a 100." : "Digite um valor válido, como 5,00."}</span>}
    {parsed > 0 && <p className="muted">Exemplo: numa venda de {fmtMoney(10000)}, {fmtMoney(shareOf({ kind, value: parsed }, 10000))} são da DeltaTV.</p>}
    <label className="ap-check"><input type="checkbox" checked={past} onChange={(e) => setPast(e.target.checked)} /> Aplicar também às vendas já feitas</label>
    {past ? <Field label="A partir de"><input required type="date" max={today()} value={from} onChange={(e) => setFrom(e.target.value)} /></Field> : <span className="muted">Vale só para as vendas de agora em diante.</span>}
    <button className="btn primary" disabled={busy || parsed == null}>{busy ? "Salvando…" : "Salvar regra"}</button>
    {history.data?.data?.length > 0 && <div><b>Regras anteriores</b><ul className="ap-rules">{history.data.data.map((r, i) => <li key={i}>{ruleText(r)}, desde {shortDate(r.effectiveFrom)} <span className="muted">(por {r.actorName} em {fmtDateTime(r.createdAt)})</span></li>)}</ul></div>}
  </form></Modal>;
}

function SalesTable({ list, superadmin, onCancel }) {
  return <>
    <Table>
      <thead><tr><th>Data</th>{superadmin && <th>Admin</th>}<th>Cliente</th><th>Venda</th><th>Valor</th><th>Parte da DeltaTV</th><th>Origem</th>{superadmin && <th />}</tr></thead>
      <tbody>{list.data.map((s) => { const off = s.status === "cancelled"; return <tr key={s.id} className={off ? "ap-off" : ""}>
        <td>{fmtDateTime(s.soldAt)}</td>{superadmin && <td>{s.adminName}</td>}<td>{s.customer || "—"}</td>
        <td>{s.description || "—"}{off && <div className="error">Cancelada: {s.cancelReason}</div>}</td><td><span className="ap-num">{fmtMoney(s.amountCents)}</span></td>
        <td><span className="ap-num">{fmtMoney(s.shareCents)}</span><div className="muted">{ruleText({ kind: s.shareKind, value: s.shareValue })}</div></td><td>{SOURCE[s.source]}{s.source === "manual" && <div className="muted">por {s.createdBy}</div>}</td>
        {superadmin && <td className="actions"><RowMenu items={[{ label: "Cancelar venda", danger: true, hidden: off, onClick: () => onCancel(s) }]} /></td>}</tr>; })}</tbody>
    </Table>
    <Empty loading={list.loading} error={list.error} count={list.data.length} /><Pager meta={list.meta} onPage={list.setPage} />
  </>;
}
const SourceFilter = ({ list }) => <select aria-label="Origem" value={list.params.source} onChange={(e) => list.filter({ source: e.target.value })}><option value="">Todas as origens</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>;
const Period = ({ value, onChange }) => <><label className="ap-date">De <input type="date" value={value.from} onChange={(e) => onChange({ from: e.target.value })} /></label><label className="ap-date">até <input type="date" value={value.to} onChange={(e) => onChange({ to: e.target.value })} /></label></>;

/** Admin: as próprias vendas, a parte da DeltaTV e o saldo. */
export default function MySales() {
  const sum = useLoad(() => api("/admin/workspace/sales/summary"), []);
  const list = useList("/admin/workspace/sales", { source: "", from: "", to: "" });
  const [open, setOpen] = useState(false);
  const s = sum.data;
  return <>
    <div className="page-head"><h2>Minhas vendas</h2><button type="button" className="btn primary" onClick={() => setOpen(true)}>Registrar venda</button></div>
    <p className="muted" style={{ marginTop: 0 }}>As vendas pagas pelo Revenda Pro e pelas cobranças da rede entram sozinhas. O que você vender por fora, registre aqui.</p>
    {sum.error && <LoadError error={sum.error} onRetry={sum.reload} />}
    {s && <div className="grid cards">
      <Stat label="Total vendido" value={fmtMoney(s.sold)} hint={`${s.count} venda(s)`} />
      <Stat label="Parte da DeltaTV" value={fmtMoney(s.shareTotal)} hint={`Regra atual: ${ruleText(s.rule)}`} />
      <Stat label="Já pago" value={fmtMoney(s.paid)} hint="Pix confirmados" />
      <Balance cents={s.balance} />
    </div>}
    {s?.balance > 0 && <p><a className="btn" style={{ textDecoration: "none" }} href="#pagar-deltatv">Pagar a DeltaTV</a></p>}
    <div className="toolbar"><SourceFilter list={list} /><Period value={list.params} onChange={list.filter} /></div>
    <SalesTable list={list} />
    {open && <SaleDialog onClose={() => setOpen(false)} onSaved={() => { list.reload(); sum.reload(); }} />}
  </>;
}

/** Superadmin: quanto cada Admin vendeu, a regra de cada um e o saldo. */
export function AdminSalesOverview() {
  const [period, setPeriod] = useState({ from: "", to: "" });
  const admins = useLoad(() => api("/admin/admin-sales/by-admin", { query: period }), [period.from, period.to]);
  const list = useList("/admin/admin-sales", { adminId: "", source: "", from: "", to: "" });
  const [tab, setTab] = useState("admins"), [sale, setSale] = useState(false), [rule, setRule] = useState(null);
  const { confirm } = useUi();
  const run = useAction();
  const rows = admins.data?.data ?? [];
  const total = (k) => rows.reduce((n, r) => n + r[k], 0);
  const reload = () => { admins.reload(); list.reload(); };
  const changePeriod = (c) => { setPeriod((p) => ({ ...p, ...c })); list.filter(c); };
  const cancel = async (s) => {
    const r = await confirm({ title: "Cancelar venda", message: `${s.adminName}: ${fmtMoney(s.amountCents)}. A venda continua no histórico, mas deixa de contar no total e no saldo.`, reason: "required", confirmLabel: "Confirmar cancelamento" });
    if (r && await run(() => api(`/admin/admin-sales/${s.id}/cancel`, { method: "POST", body: { reason: r.reason } }), "Venda cancelada.")) reload();
  };
  return <>
    <div className="page-head"><h2>Vendas dos Admins</h2><button type="button" className="btn primary" onClick={() => setSale(true)}>Registrar venda</button></div>
    <p className="muted" style={{ marginTop: 0 }}>Defina quanto de cada venda vai para a DeltaTV. Os pagamentos por Pix dos Admins abatem do saldo.</p>
    {admins.error && <LoadError error={admins.error} onRetry={admins.reload} />}
    <div className="grid cards">
      <Stat label="Vendido" value={fmtMoney(total("sold"))} hint={`${total("count")} venda(s)${period.from || period.to ? " no período" : ""}`} />
      <Stat label="Parte da DeltaTV" value={fmtMoney(total("share"))} hint={period.from || period.to ? "no período" : "de todas as vendas"} />
      <Stat label="A receber" value={fmtMoney(rows.reduce((n, r) => n + Math.max(0, r.balance), 0))} hint="saldo de hoje, sem filtro de data" />
    </div>
    <div className="tabs" role="tablist">{[["admins", "Por Admin"], ["sales", "Vendas"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{l}</button>)}</div>
    <div className="toolbar">
      {tab === "sales" && <><select aria-label="Admin" value={list.params.adminId} onChange={(e) => list.filter({ adminId: e.target.value })}><option value="">Todos os Admins</option>{rows.map((a) => <option key={a.adminId} value={a.adminId}>{a.adminName}</option>)}</select><SourceFilter list={list} /></>}
      <Period value={period} onChange={changePeriod} />
    </div>
    {tab === "sales" ? <SalesTable list={list} superadmin onCancel={cancel} /> : <><Table>
      <thead><tr><th>Admin</th><th>Vendido</th><th>Regra atual</th><th>Parte da DeltaTV</th><th>Já pago</th><th>Saldo</th><th /></tr></thead>
      <tbody>{rows.map((a) => <tr key={a.adminId}><td>{a.adminName}<div className="muted">{a.adminEmail}</div></td><td>{fmtMoney(a.sold)}<div className="muted">{a.count} venda(s)</div></td><td>{ruleText(a.rule)}</td><td>{fmtMoney(a.share)}</td><td>{fmtMoney(a.paid)}</td>
        <td>{a.balance < 0 ? `${fmtMoney(-a.balance)} de crédito` : fmtMoney(a.balance)}</td><td className="actions"><button type="button" className="btn sm" onClick={() => setRule(a)}>Definir regra</button></td></tr>)}</tbody>
    </Table><Empty loading={admins.loading} count={rows.length} /></>}
    {sale && <SaleDialog admins={rows} onClose={() => setSale(false)} onSaved={reload} />}
    {rule && <RuleDialog admin={rule} onClose={() => setRule(null)} onSaved={reload} />}
  </>;
}
