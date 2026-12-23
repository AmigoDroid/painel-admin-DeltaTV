import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import PartnerPicker from "../PartnerPicker.jsx";
import { fmtMoney } from "../ui.jsx";
import "./white-label.css";
import RokuBuildManager from "./RokuBuildManager.jsx";
import TableWrap from "../../shared/TableWrap.jsx";
const ROOT = "/admin/white-label";
const healthText = { healthy: "saudável", slow: "lento", down: "fora do ar", unknown: "sem medição" };
const initial = { partnerId: "", name: "", appKey: "", status: "draft", planType: "limited", activationLimit: "100", monthlyFeeCents: "9900", paidThrough: "", logoUrl: "", downloadUrl: "", notes: "", billingExempt: false, overridePlan: false };
const initialAuth = { partnerId: "", name: "", planType: "unlimited", activationLimit: "100", billingExempt: true, monthlyFee: "0.00", paidThrough: "", overridePlan: false };
const statuses = { draft: "Em preparação", active: "Ativo", suspended: "Suspenso", archived: "Arquivado", payment_required: "Pendente de pagamento", owner_inactive: "Titular inativo", pending: "Aguardando autorização", rejected: "Recusado" };
const when = v => v ? new Date(v).toLocaleString("pt-BR") : "—";
const inputAmount = n => Number.isFinite(Number(n)) ? String((Number(n) / 100).toFixed(2)) : "0.00";
const cents = n => Math.round(Number(n) * 100);
const errText = e => e?.message || "Falha ao salvar os dados.";

export default function WhiteLabel() {
  const [apps, setApps] = useState([]), [search, setSearch] = useState(""), [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ totalPages: 1, total: 0 });
  const [chosen, setChosen] = useState(null), [servers, setServers] = useState([]), [activations, setActivations] = useState({ data: [], meta: {} }), [payments, setPayments] = useState([]);
  const [form, setForm] = useState(null), [serverForm, setServerForm] = useState(null), [payment, setPayment] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [activationPage, setActivationPage] = useState(1);
  const [view, setView] = useState("apps"); // apps | pending
  const [pendingCount, setPendingCount] = useState(0), [authForm, setAuthForm] = useState(null);
  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([
        api(ROOT, { query: { page, pageSize: 20, q: search, status: view === "pending" ? "pending" : "" } }),
        api(`${ROOT}/pending-count`),
      ]);
      setApps(r.data || []); setMeta(r.meta || {}); setPendingCount(c?.count || 0);
    } catch (e) { setError(errText(e)); }
  }, [page, search, view]);
  useEffect(() => { void load(); }, [load]);
  // Um app novo se anunciou (ou alguém mexeu na fila): atualiza sem recarregar a página.
  useEffect(() => {
    const onChange = e => { const t = e.detail?.topic; if (!t || t === "white-label" || t === "data") void load(); };
    window.addEventListener("realtime-change", onChange);
    const timer = setInterval(() => void load(), 30000);
    return () => { window.removeEventListener("realtime-change", onChange); clearInterval(timer); };
  }, [load]);
  const reloadDetail = useCallback(async () => {
    if (!chosen?.id) return;
    try {
      const [app, ss, aa, pp] = await Promise.all([
        api(`${ROOT}/${chosen.id}`), api(`${ROOT}/${chosen.id}/servers`),
        api(`${ROOT}/${chosen.id}/activations`, { query: { page: activationPage, pageSize: 20 } }), api(`${ROOT}/${chosen.id}/payments`),
      ]);
      setChosen(app); setServers(ss.data || []); setActivations(aa); setPayments(pp.data || []);
    } catch (e) { setError(errText(e)); }
  }, [chosen?.id, activationPage]);
  useEffect(() => { void reloadDetail(); }, [reloadDetail]);
  const task = async (cb, success) => {
    setBusy(true); setError(""); setNotice("");
    try { await cb(); setNotice(success); await load(); await reloadDetail(); return true; }
    catch (e) { setError(errText(e)); return false; }
    finally { setBusy(false); }
  };
  const submit = async e => {
    e.preventDefault();
    if (!form.partnerId) { setError("Escolha o cliente responsável pelo aplicativo."); return; }
    const body = { ...form,
      activationLimit: form.planType === "unlimited" ? null : Number(form.activationLimit),
      monthlyFeeCents: cents(form.monthlyFeeCents),
      paidThrough: form.paidThrough || null, logoUrl: form.logoUrl || null, downloadUrl: form.downloadUrl || null,
      notes: form.notes || null };
    if (form.id) { delete body.partnerId; delete body.appKey; delete body.id; delete body.partnerName; delete body.partnerKind; delete body.activeActivations; delete body.availableActivations; delete body.effectiveStatus; delete body.createdAt; delete body.updatedAt; delete body.appearanceEnabled;
      for (const k of ["planOverride", "platform", "firstSeenAt", "lastSeenAt", "firstSeenIp", "authorizedAt", "partnerCodeId", "partnerCode"]) delete body[k]; }
    const id = form.id;
    const result = await task(() => api(id ? `${ROOT}/${id}` : ROOT, { method: id ? "PATCH" : "POST", body }), "Contrato do aplicativo salvo.");
    if (result) setForm(null);
  };
  const doServer = async e => {
    e.preventDefault();
    const id = chosen.id;
    const b = { name: serverForm.name.trim(), baseUrl: serverForm.baseUrl.trim(), priority: Number(serverForm.priority), status: serverForm.status };
    if (await task(() => api(`${ROOT}/${id}/servers${serverForm.id ? `/${serverForm.id}` : ""}`, { method: serverForm.id ? "PATCH" : "POST", body: b }), "Servidor salvo.")) setServerForm(null);
  };
  const doPayment = async e => {
    e.preventDefault();
    if (await task(() => api(`${ROOT}/${chosen.id}/payments`, { method: "POST", body: {
      reference: payment.reference.trim(), months: Number(payment.months), amountCents: cents(payment.amount), notes: payment.notes.trim() } }), "Pagamento manual registrado. Assinatura renovada.")) setPayment(null);
  };
  const doActivation = a => {
    const action = a.status === "active" ? "revoke" : "restore";
    if (window.confirm(`${action === "revoke" ? "Revogar" : "Restaurar"} a ativação desta instalação?`))
      void task(() => api(`${ROOT}/${chosen.id}/activations/${a.id}/${action}`, { method: "POST" }), "Ativação atualizada.");
  };
  const toggleStudio = () => {
    if (!chosen?.id) return;
    const enabled = !chosen.appearanceEnabled;
    const msg = enabled ? `Liberar o Estúdio Visual para ${chosen.name}?` : `Bloquear o Estúdio Visual de ${chosen.name}? O tema publicado deixará de ser entregue ao player.`;
    if (!window.confirm(msg)) return;
    void task(() => api(`${ROOT}/${chosen.id}/appearance-access`, { method: 'PATCH', body: { enabled } }),
      enabled ? 'Estúdio Visual habilitado.' : 'Estúdio Visual desabilitado.');
  };
  const doAuthorize = async e => {
    e.preventDefault();
    if (!authForm.partnerId) { setError("Escolha o parceiro dono do aplicativo."); return; }
    const body = { partnerId: authForm.partnerId, name: authForm.name.trim() || undefined, planType: authForm.planType,
      activationLimit: authForm.planType === "unlimited" ? null : Number(authForm.activationLimit),
      billingExempt: authForm.billingExempt, monthlyFeeCents: authForm.billingExempt ? 0 : cents(authForm.monthlyFee),
      paidThrough: authForm.paidThrough || null, overridePlan: authForm.overridePlan };
    if (await task(() => api(`${ROOT}/${authForm.id}/authorize`, { method: "POST", body }), "Aplicativo autorizado. O parceiro já pode cadastrar os servidores (DNS).")) setAuthForm(null);
  };
  const doReject = a => { if (window.confirm(`Recusar o aplicativo ${a.appKey}? Ele continuará sem acesso.`)) void task(() => api(`${ROOT}/${a.id}/reject`, { method: "POST" }), "Aplicativo recusado."); };
  const openEdit = a => setForm({ ...a, overridePlan: !!a.planOverride, billingExempt: !!a.billingExempt, logoUrl: a.logoUrl || "", downloadUrl: a.downloadUrl || "", paidThrough: a.paidThrough || "",
    monthlyFeeCents: inputAmount(a.monthlyFeeCents), activationLimit: a.activationLimit || "", notes: a.notes || "" });
  const openNew = () => setForm({ ...initial, monthlyFeeCents: inputAmount(9900) });
  return <div className="adm-wl">
    <header className="page-head"><div><h2>Aplicativos white-label</h2><p className="muted">Venda um aplicativo com painel, servidores próprios e mensalidade. O DeltaTV permanece independente.</p></div>
      <button type="button" className="btn primary" onClick={openNew}>+ Novo aplicativo</button></header>
    <div className="adm-wl-tabs" role="tablist" aria-label="Aplicativos">
      <button type="button" role="tab" aria-selected={view === "apps"} className={`btn ${view === "apps" ? "primary" : ""}`} onClick={() => { setView("apps"); setPage(1); setChosen(null); }}>Aplicativos</button>
      <button type="button" role="tab" aria-selected={view === "pending"} className={`btn ${view === "pending" ? "primary" : ""}`} onClick={() => { setView("pending"); setPage(1); setChosen(null); }}>
        Aguardando autorização{pendingCount > 0 && <span className="adm-wl-badge" aria-label={`${pendingCount} pendente(s)`}>{pendingCount}</span>}</button>
    </div>
    {view === "pending" && <p className="muted">Estes aplicativos abriram nas TVs mas ainda não foram autorizados. Ao autorizar, você escolhe o parceiro dono; o plano do parceiro precisa incluir app próprio — somente você (superadmin) pode liberar por fora do plano. Depois, o parceiro define os servidores (DNS) e os clientes entram só com usuário e senha.</p>}
    <div className="toolbar"><input type="search" placeholder="Buscar aplicativo ou identificador" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/>
      <button type="button" className="btn" onClick={load}>Atualizar</button></div>
    {error && <p className="adm-wl-error" role="alert">{error}</p>}{notice && <p className="adm-wl-ok" role="status">{notice}</p>}
    {view === "pending" ? <TableWrap><table><thead><tr><th>Aplicativo</th><th>Plataforma</th><th>Primeiro acesso</th><th>Último acesso</th><th>IP de origem</th><th /></tr></thead><tbody>
      {apps.map(a => <tr key={a.id}><td><b>{a.name}</b><br/><small className="mono muted">{a.appKey}</small></td><td>{a.platform || "—"}</td><td>{when(a.firstSeenAt)}</td><td>{when(a.lastSeenAt)}</td><td className="mono">{a.firstSeenIp || "—"}</td>
        <td><div className="adm-wl-actions"><button className="btn sm primary" onClick={() => setAuthForm({ ...initialAuth, id: a.id, name: a.name })}>Autorizar</button><button className="btn sm danger" onClick={() => doReject(a)}>Recusar</button></div></td></tr>)}
      {!apps.length && <tr><td colSpan={6} className="muted">Nenhum aplicativo aguardando autorização.</td></tr>}
    </tbody></table></TableWrap> :
    <TableWrap><table><thead><tr><th>Aplicativo</th><th>Cliente</th><th>Plano</th><th>Mensalidade</th><th>Vigência</th><th>Situação</th><th /></tr></thead><tbody>
      {apps.map(a => <tr key={a.id}><td><b>{a.name}</b><br/><small className="mono muted">{a.appKey}</small></td>
        <td>{a.partnerName || "—"}</td><td>{a.planType === "unlimited" ? "Ilimitado" : `${a.activeActivations}/${a.activationLimit} aparelhos`}</td>
        <td>{a.billingExempt ? "Sem cobrança" : fmtMoney(a.monthlyFeeCents)}</td><td>{a.billingExempt ? "—" : (a.paidThrough || "Não liberado")}</td><td>{statuses[a.effectiveStatus] || a.effectiveStatus}{a.planOverride && <small> · fora do plano</small>}<br/><small>{a.appearanceEnabled ? "Estúdio Visual liberado" : "Estúdio Visual bloqueado"}</small></td>
        <td><button className="btn sm" onClick={() => { setChosen(a); setActivationPage(1); }}>Gerenciar</button></td></tr>)}
    </tbody></table></TableWrap>}
    <div className="pager"><span>{meta.total || 0} aplicativo(s) · página {page}</span><div><button className="btn sm" disabled={page <= 1} onClick={() => setPage(x => x - 1)}>Anterior</button>
      <button className="btn sm" disabled={page >= (meta.totalPages || 1)} onClick={() => setPage(x => x + 1)}>Próxima</button></div></div>
    {chosen && <section className="adm-wl-box"><div className="page-head"><div><h3>{chosen.name}</h3><small className="muted mono">{chosen.appKey} · {chosen.partnerName}</small></div>
      <div className="adm-wl-actions"><button className="btn" onClick={() => openEdit(chosen)}>Editar plano</button>
      <button className={`btn ${chosen.appearanceEnabled ? '' : 'primary'}`} disabled={busy} onClick={toggleStudio}>
        {chosen.appearanceEnabled ? 'Desativar Estúdio Visual' : 'Habilitar Estúdio Visual'}</button>
      <button className="btn primary" onClick={() => setPayment({ months: 1, amount: inputAmount(chosen.monthlyFeeCents), reference: "", notes: "" })}>Registrar mensalidade</button>
      <button className="btn sm" onClick={() => setChosen(null)}>Fechar</button></div></div>
      <p><b>Personalização Roku:</b> {chosen.appearanceEnabled ? "Liberada para este cliente" : "Bloqueada pela DeltaTV"} · <b>Situação:</b> {statuses[chosen.effectiveStatus] || chosen.effectiveStatus} · <b>Válido até:</b> {chosen.paidThrough || "Pendente"} · <b>Aparelhos:</b> {chosen.activeActivations}{chosen.planType === "limited" ? ` / ${chosen.activationLimit}` : " (ilimitados)"}</p>
      {/* Somente leitura: quem escolhe o código é o parceiro dono do app, no painel dele. */}
      <p><b>Código do app (pool de DNS):</b> {chosen.partnerCode
        ? <>{chosen.partnerCode.code}{chosen.partnerCode.label ? ` · ${chosen.partnerCode.label}` : ""} · {chosen.partnerCode.servers} DNS
          {chosen.partnerCode.best ? ` · atual: ${chosen.partnerCode.best.name} (${healthText[chosen.partnerCode.best.state] || chosen.partnerCode.best.state})` : ""}
          {!chosen.partnerCode.usable && <small> · código inativo/vencido: o app volta para as URLs do cliente</small>}
          {!chosen.partnerCode.enabled && <small> · troca por código desligada no servidor (WL_CODE_DNS_ENABLED)</small>}</>
        : "Nenhum — o app usa as URLs do cliente abaixo"} <small className="muted">(definido pelo parceiro)</small></p>
      <div className="adm-wl-cols"><div><header className="page-head"><h3>URLs do cliente</h3><button className="btn sm" onClick={() => setServerForm({ name: "", baseUrl: "", priority: 0, status: "active" })}>+ Servidor</button></header>
        {servers.map(s => <div className="adm-wl-entry" key={s.id}><div><b>{s.name}</b><small>{s.baseUrl} · {s.status}</small></div><div className="adm-wl-actions"><button className="btn sm" onClick={() => setServerForm(s)}>Editar</button>
          <button className="btn sm danger" onClick={() => { if (window.confirm(`Remover URL ${s.name}?`)) void task(() => api(`${ROOT}/${chosen.id}/servers/${s.id}`, { method: "DELETE" }), "URL removida."); }}>Excluir</button></div></div>)}
        {!servers.length && <p className="muted">O cliente ainda não cadastrou servidores.</p>}</div>
      <div><h3>Pagamentos registrados</h3><p className="muted">Registro manual da DeltaTV, não confirmação automática do Pix.</p>
        {payments.map(p => <div className="adm-wl-entry" key={p.id}><b>{fmtMoney(p.amountCents)}</b><small>{p.reference} · {p.months} mês(es) · até {p.paidThrough}</small></div>)}
        {!payments.length && <p className="muted">Ainda sem pagamentos.</p>}</div></div>
      <RokuBuildManager appId={chosen.id} appName={chosen.name} appearanceEnabled={chosen.appearanceEnabled}/>
      <h3 style={{ marginTop: 22 }}>Instalações</h3><TableWrap><table><thead><tr><th>Plataforma</th><th>Ativado em</th><th>Último uso</th><th>Situação</th><th /></tr></thead><tbody>
        {activations.data?.map(a => <tr key={a.id}><td>{a.platform}</td><td>{new Date(a.activatedAt).toLocaleString("pt-BR")}</td>
          <td>{a.lastSeenAt ? new Date(a.lastSeenAt).toLocaleString("pt-BR") : "—"}</td><td>{a.status}</td><td><button className="btn sm" onClick={() => doActivation(a)}>{a.status === "active" ? "Revogar" : "Restaurar"}</button></td></tr>)}
      </tbody></table></TableWrap>
      <div className="pager"><span>Página {activationPage} de {activations.meta?.totalPages || 1}</span><div><button className="btn sm" disabled={activationPage <= 1} onClick={() => setActivationPage(x => x - 1)}>Anterior</button>
        <button className="btn sm" disabled={activationPage >= (activations.meta?.totalPages || 1)} onClick={() => setActivationPage(x => x + 1)}>Próxima</button></div></div>
    </section>}
    {form && <div className="overlay" role="presentation" onMouseDown={e => e.target === e.currentTarget && setForm(null)}><form className="modal adm-wl-modal" onSubmit={submit} role="dialog" aria-modal="true" aria-label="Contrato do aplicativo">
      <header><h3>{form.id ? "Editar aplicativo" : "Novo aplicativo"}</h3><button type="button" className="btn sm" onClick={() => setForm(null)}>Fechar</button></header>
      <div className="modal-body"><label>Cliente contratante</label><PartnerPicker disabled={!!form.id} value={form.partnerId} onChange={partnerId => setForm(x => ({ ...x, partnerId }))}/>
        <div className="row"><label>Nome do aplicativo<input required minLength={2} maxLength={120} value={form.name} onChange={e => setForm(x => ({ ...x, name: e.target.value }))}/></label>
          <label>Chave pública do app<input required disabled={!!form.id} pattern="[a-z][a-z0-9-]{2,63}" value={form.appKey} onChange={e => setForm(x => ({ ...x, appKey: e.target.value.toLowerCase() }))}/></label></div>
        <div className="row"><label>Plano<select value={form.planType} onChange={e => setForm(x => ({ ...x, planType: e.target.value }))}><option value="limited">X ativações</option><option value="unlimited">Ilimitado</option></select></label>
          {form.planType === "limited" && <label>Quantidade de aparelhos<input type="number" min="1" required value={form.activationLimit} onChange={e => setForm(x => ({ ...x, activationLimit: e.target.value }))}/></label>}</div>
        <div className="row"><label>Mensalidade (R$)<input type="number" min="0" step="0.01" required value={form.monthlyFeeCents} onChange={e => setForm(x => ({ ...x, monthlyFeeCents: e.target.value }))}/></label>
          <label>Pago até<input type="date" value={form.paidThrough} onChange={e => setForm(x => ({ ...x, paidThrough: e.target.value }))}/></label></div>
        <label className="adm-wl-check"><span><input type="checkbox" checked={!!form.billingExempt} onChange={e => setForm(x => ({ ...x, billingExempt: e.target.checked }))}/> Sem mensalidade (não exige “Pago até”)</span></label>
        <label className="adm-wl-check"><span><input type="checkbox" checked={!!form.overridePlan} onChange={e => setForm(x => ({ ...x, overridePlan: e.target.checked }))}/> Liberar por fora do plano do parceiro</span><small className="muted">Sem isto, o app só funciona se o plano do parceiro incluir app próprio (vagas de app).</small></label>
        <label>Situação<select value={form.status} onChange={e => setForm(x => ({ ...x, status: e.target.value }))}><option value="draft">Preparando</option><option value="active">Ativo</option><option value="suspended">Suspenso</option><option value="archived">Arquivado</option></select></label>
        <label>Logo (URL pública)<input type="url" maxLength={500} value={form.logoUrl} onChange={e => setForm(x => ({ ...x, logoUrl: e.target.value }))}/></label>
        <label>Link do aplicativo<input type="url" maxLength={500} value={form.downloadUrl} onChange={e => setForm(x => ({ ...x, downloadUrl: e.target.value }))}/></label>
        <label>Observações<textarea maxLength={2000} rows={3} value={form.notes} onChange={e => setForm(x => ({ ...x, notes: e.target.value }))}/></label>
        <div className="adm-wl-actions"><button className="btn" type="button" onClick={() => setForm(null)}>Cancelar</button><button className="btn primary" disabled={busy || !form.partnerId}>Salvar aplicativo</button></div>
      </div></form></div>}
    {authForm && <div className="overlay" role="presentation" onMouseDown={e => e.target === e.currentTarget && setAuthForm(null)}><form className="modal adm-wl-modal" onSubmit={doAuthorize} role="dialog" aria-modal="true" aria-label="Autorizar aplicativo">
      <header><h3>Autorizar aplicativo</h3><button type="button" className="btn sm" onClick={() => setAuthForm(null)}>Fechar</button></header>
      <div className="modal-body"><label>Parceiro dono do aplicativo</label><PartnerPicker value={authForm.partnerId} onChange={partnerId => setAuthForm(x => ({ ...x, partnerId }))}/>
        <label>Nome do aplicativo<input required minLength={2} maxLength={120} value={authForm.name} onChange={e => setAuthForm(x => ({ ...x, name: e.target.value }))}/></label>
        <div className="row"><label>Plano de aparelhos<select value={authForm.planType} onChange={e => setAuthForm(x => ({ ...x, planType: e.target.value }))}><option value="unlimited">Ilimitado</option><option value="limited">X aparelhos</option></select></label>
          {authForm.planType === "limited" && <label>Quantidade de aparelhos<input type="number" min="1" required value={authForm.activationLimit} onChange={e => setAuthForm(x => ({ ...x, activationLimit: e.target.value }))}/></label>}</div>
        <label className="adm-wl-check"><span><input type="checkbox" checked={authForm.billingExempt} onChange={e => setAuthForm(x => ({ ...x, billingExempt: e.target.checked }))}/> Sem mensalidade</span></label>
        {!authForm.billingExempt && <div className="row"><label>Mensalidade (R$)<input type="number" min="0" step="0.01" required value={authForm.monthlyFee} onChange={e => setAuthForm(x => ({ ...x, monthlyFee: e.target.value }))}/></label>
          <label>Pago até<input type="date" required value={authForm.paidThrough} onChange={e => setAuthForm(x => ({ ...x, paidThrough: e.target.value }))}/></label></div>}
        <label className="adm-wl-check"><span><input type="checkbox" checked={authForm.overridePlan} onChange={e => setAuthForm(x => ({ ...x, overridePlan: e.target.checked }))}/> Passar por cima do plano do parceiro (somente superadmin)</span>
          <small className="muted">Se o plano do parceiro não incluir app próprio (ou as vagas acabaram), a autorização é recusada. Marque para liberar mesmo assim; este app não consome vaga do plano.</small></label>
        <div className="adm-wl-actions"><button type="button" className="btn" onClick={() => setAuthForm(null)}>Cancelar</button><button className="btn primary" disabled={busy || !authForm.partnerId}>Autorizar aplicativo</button></div>
      </div></form></div>}
    {serverForm && <div className="overlay" role="presentation" onMouseDown={e => e.target === e.currentTarget && setServerForm(null)}><form className="modal adm-wl-modal" onSubmit={doServer} role="dialog" aria-modal="true"><header><h3>Servidor Xtream</h3><button type="button" className="btn sm" onClick={() => setServerForm(null)}>Fechar</button></header>
      <div className="modal-body"><label>Nome<input required value={serverForm.name} onChange={e => setServerForm(x => ({ ...x, name: e.target.value }))}/></label>
        <label>URL base<input required type="url" value={serverForm.baseUrl} onChange={e => setServerForm(x => ({ ...x, baseUrl: e.target.value }))}/></label>
        <div className="row"><label>Prioridade<input type="number" min="-1000" max="1000" value={serverForm.priority} onChange={e => setServerForm(x => ({ ...x, priority: e.target.value }))}/></label>
          <label>Situação<select value={serverForm.status} onChange={e => setServerForm(x => ({ ...x, status: e.target.value }))}><option value="active">Ativo</option><option value="disabled">Desativado</option></select></label></div>
        <button className="btn primary" disabled={busy}>Salvar URL</button></div></form></div>}
    {payment && <div className="overlay" role="presentation" onMouseDown={e => e.target === e.currentTarget && setPayment(null)}><form className="modal adm-wl-modal" onSubmit={doPayment} role="dialog" aria-modal="true"><header><h3>Registrar mensalidade recebida</h3><button type="button" className="btn sm" onClick={() => setPayment(null)}>Fechar</button></header>
      <div className="modal-body"><p className="muted">Registre apenas pagamentos externos efetivamente confirmados. O sistema estenderá o vencimento do aplicativo; não processa Pix nesta tela.</p>
        <label>Referência única (comprovante ou identificação)<input required minLength={3} maxLength={120} value={payment.reference} onChange={e => setPayment(x => ({ ...x, reference: e.target.value }))}/></label>
        <div className="row"><label>Meses<input type="number" min="1" max="24" value={payment.months} onChange={e => setPayment(x => ({ ...x, months: e.target.value, amount: inputAmount(chosen.monthlyFeeCents * Number(e.target.value)) }))}/></label>
          <label>Valor recebido (R$)<input type="number" min="0" step="0.01" required value={payment.amount} onChange={e => setPayment(x => ({ ...x, amount: e.target.value }))}/></label></div>
        <label>Observação<input maxLength={500} value={payment.notes} onChange={e => setPayment(x => ({ ...x, notes: e.target.value }))}/></label>
        <button className="btn primary" disabled={busy}>Confirmar recebimento manual</button></div></form></div>}
  </div>;
}
