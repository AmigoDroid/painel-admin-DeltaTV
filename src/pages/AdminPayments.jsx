import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Empty, Field, LoadError, Modal, Pager, RowMenu, Table, fmtDateTime, fmtMoney, toCents, useAction, useList, useLoad, useUi } from "../ui.jsx";
import { qrMatrix } from "../../shared/ui/src/qr.js";
import "./admin-payments.css";

const BASE = "/admin/workspace/deltatv-payments";
const STATUS = { pending: ["info", "Aguardando"], paid: ["ok", "Pago"], expired: ["muted", "Expirado"], failed: ["bad", "Falhou"], review: ["warn", "Em conferência"], refunded: ["warn", "Devolvido"] };
const KIND = { created: ["info", "Pix gerado"], paid: ["ok", "Pagamento confirmado"], expired: ["muted", "Pix expirou"], failed: ["bad", "Falha ao gerar"], review: ["warn", "Valor em conferência"], resolved: ["ok", "Valor conferido e aceito"], refunded: ["warn", "Valor devolvido"] };
const Tag = ({ map, k }) => { const [tone, label] = map[k] || ["muted", k]; return <span className={`badge ${tone}`}>{label}</span>; };
const SUGGESTIONS = [5000, 10000, 20000, 50000];

function Qr({ text }) {
  const m = qrMatrix(text), n = m.length + 8;
  const d = m.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return <svg className="ap-qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR Code do Pix" shapeRendering="crispEdges"><rect width={n} height={n} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

/** Pix aberto: mostra o QR, conta o tempo e acompanha até o pagamento cair. */
function PayDialog({ payment, onClose, onChanged }) {
  const [p, setP] = useState(payment);
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  const code = useRef(null);
  const waiting = p.status === "pending";
  useEffect(() => {
    if (!waiting) return undefined;
    let alive = true, busy = false;
    const poll = setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      try { const next = await api(`${BASE}/${p.id}`); if (alive) { setP(next); if (next.status !== "pending") onChanged(); } } catch { /* tenta de novo na próxima volta */ }
      busy = false;
    }, 5000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; clearInterval(poll); clearInterval(clock); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, waiting]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(p.qrCode); } catch { code.current?.select(); document.execCommand?.("copy"); }
    setCopied(true); setTimeout(() => setCopied(false), 2500);
  };
  const left = Math.max(0, Math.floor((new Date(p.expiresAt) - now) / 1000));
  return (
    <Modal title={waiting ? "Pagar com Pix" : "Pagamento à DeltaTV"} onClose={onClose}>
      <div className="ap-pay">
        <strong className="ap-value">{fmtMoney(p.paidAmountCents ?? p.amountCents)}</strong>
        {p.note && <span className="muted">{p.note}</span>}
        {waiting && p.qrCode && <>
          <Qr text={p.qrCode} />
          <span>Abra o app do seu banco, escolha <b>Pix</b> e leia o QR Code, ou use o copia e cola:</span>
          <div className="ap-code"><input ref={code} readOnly value={p.qrCode} aria-label="Código Pix copia e cola" onFocus={(e) => e.target.select()} />
            <button type="button" className="btn primary" onClick={copy}>{copied ? "Copiado!" : "Copiar código"}</button></div>
          <span className="muted" role="status">Aguardando o pagamento… Vence em {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</span>
        </>}
        {p.status === "paid" && <div className="ap-done" role="status"><b>Pagamento confirmado!</b><span>Recebido em {fmtDateTime(p.paidAt)} e registrado no seu extrato.</span></div>}
        {p.status === "expired" && <p role="status">Este Pix venceu. Se você já pagou, o valor aparece aqui assim que o banco confirmar. Se não pagou, gere outro.</p>}
        {p.status === "review" && <p role="status">Recebemos um valor diferente do Pix gerado. A DeltaTV vai conferir.</p>}
        {p.status === "refunded" && <p role="status">Este valor foi devolvido.</p>}
        {!waiting && <button type="button" className="btn primary" onClick={onClose}>Fechar</button>}
      </div>
    </Modal>
  );
}

function Movements({ list, superadmin }) {
  return <>
    <Table>
      <thead><tr><th>Data</th>{superadmin && <th>Admin</th>}<th>O que aconteceu</th><th>Valor</th><th>Detalhe</th></tr></thead>
      <tbody>{list.data.map((e) => <tr key={e.id}><td>{fmtDateTime(e.createdAt)}</td>{superadmin && <td>{e.adminName}</td>}<td><Tag map={KIND} k={e.kind} /></td><td>{fmtMoney(e.amountCents)}</td>
        <td>{e.detail || "—"}{e.kind === "resolved" && <div className="muted">por {e.actorName}</div>}</td></tr>)}</tbody>
    </Table>
    <Empty loading={list.loading} error={list.error} count={list.data.length} /><Pager meta={list.meta} onPage={list.setPage} />
  </>;
}
const Tabs = ({ tab, setTab, items }) => <div className="tabs" role="tablist">{items.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{label}</button>)}</div>;
const StatusFilter = ({ list }) => <select aria-label="Situação" value={list.params.status} onChange={(e) => list.filter({ status: e.target.value })}><option value="">Todas as situações</option>{Object.entries(STATUS).map(([k, [, label]]) => <option key={k} value={k}>{label}</option>)}</select>;

/** Admin: escolhe o valor, paga e acompanha o próprio extrato. */
export default function PayDeltaTv() {
  const cfg = useLoad(() => api(`${BASE}/config`), []);
  const sums = useLoad(() => api(BASE, { query: { pageSize: 1 } }), []);
  const due = useLoad(() => api("/admin/workspace/sales/summary"), []); // saldo das vendas (parte da DeltaTV)
  const list = useList(BASE, { status: "" });
  const moves = useList(`${BASE}/movements`);
  const [tab, setTab] = useState("payments");
  const [value, setValue] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [open, setOpen] = useState(null);
  const run = useAction();
  const cents = toCents(value);
  const c = cfg.data;
  const invalid = !c || cents == null || cents < c.minCents || cents > c.maxCents;
  const refresh = () => { list.reload(); moves.reload(); sums.reload(); due.reload(); };
  const submit = async (e) => {
    e.preventDefault();
    if (invalid || busy) return;
    setBusy(true);
    await run(async () => { const p = await api(BASE, { method: "POST", body: { amountCents: cents, ...(note.trim() ? { note: note.trim() } : {}) } }); setOpen(p); setValue(""); setNote(""); });
    setBusy(false); refresh();
  };
  const show = (p) => run(async () => setOpen(await api(`${BASE}/${p.id}`)));
  const t = sums.data?.totals;
  const balance = due.data?.balance ?? 0;
  return <>
    <div className="page-head"><h2>Pagar a DeltaTV</h2></div>
    <p className="muted" style={{ marginTop: 0 }}>Escolha o valor, gere o Pix e pague pelo app do seu banco. A confirmação é automática.</p>
    {cfg.error && <LoadError error={cfg.error} onRetry={cfg.reload} />}
    <div className="grid cards">
      <div className="card stat"><small>Total pago</small><strong>{fmtMoney(t?.paid ?? 0)}</strong><span>{t?.paidCount ?? 0} pagamento(s)</span></div>
      <div className="card stat"><small>Aguardando pagamento</small><strong>{fmtMoney(t?.pending ?? 0)}</strong><span>Pix gerados e ainda válidos</span></div>
      <div className="card stat"><small>Último pagamento</small><strong>{t?.lastPaidAt ? new Date(t.lastPaidAt).toLocaleDateString("pt-BR") : "—"}</strong><span>data da confirmação</span></div>
      {balance > 0 && <div className="card stat"><small>Saldo a pagar</small><strong>{fmtMoney(balance)}</strong><span>parte da DeltaTV nas suas vendas</span></div>}
    </div>
    {c && !c.enabled ? <div className="card ap-form"><strong>Pagamento por Pix indisponível no momento.</strong><span className="muted">Fale com a DeltaTV.</span></div> :
      <form className="card ap-form" onSubmit={submit}>
        <h3>Novo pagamento</h3>
        <div className="ap-fields">
          <Field label="Valor (R$)" hint={c ? `De ${fmtMoney(c.minCents)} a ${fmtMoney(c.maxCents)}` : ""}><input inputMode="decimal" autoComplete="off" placeholder="0,00" value={value} onChange={(e) => setValue(e.target.value)} required /></Field>
          <Field label="Referente a (opcional)"><input maxLength={140} placeholder="Ex.: mensalidade de janeiro" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
        <div className="ap-chips" aria-label="Valores rápidos">{c && balance >= c.minCents && balance <= c.maxCents && <button type="button" className="btn sm primary" onClick={() => setValue((balance / 100).toFixed(2).replace(".", ","))}>Todo o saldo: {fmtMoney(balance)}</button>}{SUGGESTIONS.map((v) => <button key={v} type="button" className="btn sm" onClick={() => setValue((v / 100).toFixed(2).replace(".", ","))}>{fmtMoney(v)}</button>)}</div>
        {value && invalid && c && <span className="error" role="alert">Digite um valor válido, como 150,00.</span>}
        <button className="btn primary" disabled={busy || invalid}>{busy ? "Gerando…" : invalid ? "Gerar Pix" : `Gerar Pix de ${fmtMoney(cents)}`}</button>
      </form>}
    <Tabs tab={tab} setTab={setTab} items={[["payments", "Meus pagamentos"], ["moves", "Movimentações"]]} />
    {tab === "moves" ? <Movements list={moves} /> : <>
      <div className="toolbar"><StatusFilter list={list} /></div>
      <Table>
        <thead><tr><th>Gerado em</th><th>Referente a</th><th>Valor</th><th>Situação</th><th>Pago em</th><th /></tr></thead>
        <tbody>{list.data.map((p) => <tr key={p.id}><td>{fmtDateTime(p.createdAt)}</td><td>{p.note || "—"}</td><td>{fmtMoney(p.paidAmountCents ?? p.amountCents)}</td><td><Tag map={STATUS} k={p.status} /></td><td>{p.paidAt ? fmtDateTime(p.paidAt) : "—"}</td>
          <td className="actions">{p.status === "pending" && <button type="button" className="btn sm primary" onClick={() => show(p)}>Pagar</button>}</td></tr>)}</tbody>
      </Table>
      <Empty loading={list.loading} error={list.error} count={list.data.length} /><Pager meta={list.meta} onPage={list.setPage} />
    </>}
    {open && <PayDialog key={open.id} payment={open} onClose={() => { setOpen(null); refresh(); }} onChanged={refresh} />}
  </>;
}

/** Superadmin: tudo o que os Admins geraram e pagaram. */
export function AdminPaymentsOverview() {
  const admins = useLoad(() => api("/admin/admin-payments/by-admin"), []);
  const list = useList("/admin/admin-payments", { status: "", adminId: "", from: "", to: "" });
  const moves = useList("/admin/admin-payments/movements", { adminId: "", from: "", to: "" });
  const [tab, setTab] = useState("payments");
  const { confirm } = useUi();
  const run = useAction();
  const rows = admins.data?.data ?? [];
  const total = (k) => rows.reduce((s, r) => s + r[k], 0);
  const filter = (change) => { list.filter(change); moves.filter(change); };
  const act = async (fn, msg) => { if (await run(fn, msg)) { list.reload(); moves.reload(); admins.reload(); } };
  const accept = async (p) => {
    const r = await confirm({ title: "Aceitar o valor recebido", message: `Pix gerado: ${fmtMoney(p.amountCents)}. Valor que entrou: ${fmtMoney(p.paidAmountCents)}. Ao aceitar, conta como pago o valor que entrou.`, reason: "required", confirmLabel: "Aceitar valor" });
    if (r) act(() => api(`/admin/admin-payments/${p.id}/resolve`, { method: "POST", body: { note: r.reason } }), "Valor aceito e registrado.");
  };
  return <>
    <div className="page-head"><h2>Pagamentos dos Admins</h2></div>
    <p className="muted" style={{ marginTop: 0 }}>Valores que os Admins pagam à DeltaTV por Pix. O dinheiro cai na conta do Pix da plataforma.</p>
    {admins.error && <LoadError error={admins.error} onRetry={admins.reload} />}
    {admins.data && !admins.data.enabled && <div className="card" style={{ padding: 16, marginBottom: 12 }}><strong>Pix desligado.</strong> <span className="muted">Os Admins só conseguem pagar depois que você configurar o Mercado Pago da plataforma.</span></div>}
    <div className="grid cards">
      <div className="card stat"><small>Total recebido</small><strong>{fmtMoney(total("paid"))}</strong><span>{total("paidCount")} pagamento(s)</span></div>
      <div className="card stat"><small>Aguardando pagamento</small><strong>{fmtMoney(total("pending"))}</strong><span>Pix gerados e ainda válidos</span></div>
      <div className="card stat"><small>Em conferência</small><strong>{total("reviewCount")}</strong><span>valor diferente do Pix gerado</span></div>
    </div>
    <Tabs tab={tab} setTab={setTab} items={[["payments", "Pagamentos"], ["moves", "Movimentações"], ["admins", "Total por Admin"]]} />
    {tab !== "admins" && <div className="toolbar">
      <select aria-label="Admin" value={list.params.adminId} onChange={(e) => filter({ adminId: e.target.value })}><option value="">Todos os Admins</option>{rows.map((a) => <option key={a.adminId} value={a.adminId}>{a.adminName}</option>)}</select>
      {tab === "payments" && <StatusFilter list={list} />}
      <label className="ap-date">De <input type="date" value={list.params.from} onChange={(e) => filter({ from: e.target.value })} /></label>
      <label className="ap-date">até <input type="date" value={list.params.to} onChange={(e) => filter({ to: e.target.value })} /></label>
    </div>}
    {tab === "moves" && <Movements list={moves} superadmin />}
    {tab === "payments" && <>
      <Table>
        <thead><tr><th>Gerado em</th><th>Admin</th><th>Referente a</th><th>Valor</th><th>Situação</th><th>Pago em</th><th /></tr></thead>
        <tbody>{list.data.map((p) => <tr key={p.id}><td>{fmtDateTime(p.createdAt)}</td><td>{p.adminName}<div className="muted">{p.adminEmail}</div></td><td>{p.note || "—"}</td>
          <td>{fmtMoney(p.amountCents)}{p.paidAmountCents != null && p.paidAmountCents !== p.amountCents && <div className="error">entrou: {fmtMoney(p.paidAmountCents)}</div>}</td>
          <td><Tag map={STATUS} k={p.status} />{p.error && <div className="muted">{p.error}</div>}</td><td>{p.paidAt ? fmtDateTime(p.paidAt) : "—"}</td>
          <td className="actions"><RowMenu items={[
            { label: "Conferir no Mercado Pago", hidden: !p.providerRef || p.status === "refunded", onClick: () => act(() => api(`/admin/admin-payments/${p.id}/check`, { method: "POST" }), "Pagamento conferido.") },
            { label: "Aceitar valor recebido", hidden: p.status !== "review", onClick: () => accept(p) },
            { label: "Simular pagamento", hidden: !(p.provider === "mock" && p.status === "pending"), onClick: () => act(() => api(`/admin/admin-payments/${p.id}/simulate-payment`, { method: "POST" }), "Pagamento simulado.") },
          ]} /></td></tr>)}</tbody>
      </Table>
      <Empty loading={list.loading} error={list.error} count={list.data.length} /><Pager meta={list.meta} onPage={list.setPage} />
    </>}
    {tab === "admins" && <><Table>
      <thead><tr><th>Admin</th><th>Total pago</th><th>Pagamentos</th><th>Aguardando</th><th>Devolvido</th><th>Último pagamento</th></tr></thead>
      <tbody>{rows.map((a) => <tr key={a.adminId}><td>{a.adminName}<div className="muted">{a.adminEmail}</div></td><td>{fmtMoney(a.paid)}</td><td>{a.paidCount}</td><td>{fmtMoney(a.pending)}</td><td>{fmtMoney(a.refunded)}</td><td>{a.lastPaidAt ? fmtDateTime(a.lastPaidAt) : "Nunca pagou"}</td></tr>)}</tbody>
    </Table><Empty loading={admins.loading} count={rows.length} /></>}
  </>;
}
