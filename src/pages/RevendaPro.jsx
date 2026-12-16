/**
 * Revenda Pro: tudo do serviço fica nesta única tela (contas, primeiros Masters e regras).
 * Para levar a outro painel de admin, basta este arquivo + uma entrada de menu (usa só ../ui.jsx e ../api.js).
 */
import { useEffect, useState } from "react";
import { api, getAuth } from "../api.js";
import { Badge, Empty, Field, LoadError, Modal, Pager, PasswordInput, RowMenu, Table, fmtDateTime, toCents, useAction, useDebounced, useList, useLoad, useUi } from "../ui.jsx";

const STATE = { trial: ["Teste grátis", "info"], active: ["Ativa", "ok"], grace: ["Vencida (na carência)", "warn"], disabled: ["Desativada", "bad"] };
const State = ({ account }) => account.status !== "active"
  ? <Badge status={account.status} />
  : <Badge status={account.state} label={STATE[account.state]?.[0]} />;

export default function RevendaPro() {
  const user = getAuth()?.user;
  const isSuper = user?.role === "superadmin";
  const canCreate = isSuper || Boolean(user?.delegatedPermissions?.includes("network:resellers:write"));
  const base = isSuper ? "/admin/revenda-pro" : "/admin/workspace/revenda-pro";
  const [tab, setTab] = useState("accounts");
  return (
    <>
      <div className="page-head"><h2>Revenda Pro</h2></div>
      {isSuper && (
        <div className="tabs">
          {[["accounts", "Contas"], ["settings", "Configurações"]].map(([key, label]) => (
            <button type="button" key={key} className={`tab ${tab === key ? "active" : ""}`} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
      )}
      {tab === "accounts"
        ? <Accounts base={base} isSuper={isSuper} canCreate={canCreate} />
        : <Settings />}
    </>
  );
}

function Accounts({ base, isSuper, canCreate }) {
  const run = useAction();
  const { confirm } = useUi();
  const list = useList(`${base}/accounts`);
  const { filter } = list;
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [modal, setModal] = useState(null);
  const dq = useDebounced(q);
  useEffect(() => { filter({ q: dq || undefined, role: role || undefined }); }, [dq, role]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = () => { setModal(null); list.reload(); };

  const toggleBlock = async (account) => {
    const block = account.status === "active";
    const answer = await confirm({
      title: block ? "Bloquear conta" : "Reativar conta",
      message: block ? `${account.name} e os clientes dela ficam sem acesso.` : `${account.name} volta a ter acesso.`,
      reason: block ? "required" : "optional", danger: block, confirmLabel: block ? "Bloquear" : "Reativar",
    });
    if (!answer) return;
    const ok = await run(() => api(`/admin/partners/${account.id}/${block ? "block" : "reactivate"}`, { method: "POST", body: { reason: answer.reason } }),
      block ? "Conta bloqueada." : "Conta reativada.");
    if (ok) list.reload();
  };

  return (
    <>
      <p className="muted">
        Serviço separado, com painel próprio{list.meta?.panelUrl && <>: <a href={list.meta.panelUrl} target="_blank" rel="noopener noreferrer">{list.meta.panelUrl}</a></>}.
        Crie aqui o primeiro Master; ele monta a rede no painel dele, pelo link de convite.
      </p>
      <div className="toolbar">
        <input placeholder="Buscar por nome ou e-mail" aria-label="Buscar conta" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Tipo de conta" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Todas as contas</option>
          <option value="master">Masters</option>
          <option value="reseller">Revendas</option>
        </select>
        {canCreate && <button type="button" className="btn primary" onClick={() => setModal({ type: "new" })}>Criar Master</button>}
      </div>
      <Table>
        <thead><tr><th>Conta</th><th>Tipo</th><th>Situação</th><th>Vence em</th><th>Créditos</th><th>Clientes</th><th>Aparelhos</th>{isSuper && <th>Ações</th>}</tr></thead>
        <tbody>
          {list.data.map((a) => (
            <tr key={a.id}>
              <td>{a.name}<div className="muted">{a.email}</div></td>
              <td>{a.role === "master" ? "Master" : "Revenda"}{a.parentName && <div className="muted">de {a.parentName}</div>}</td>
              <td><State account={a} /></td>
              <td>{fmtDateTime(a.endsAt)}</td>
              <td>{a.credits}</td>
              <td>{a.clients}{a.clientLimit != null && `/${a.clientLimit}`}</td>
              <td>{a.devices}</td>
              {isSuper && (
                <td className="actions">
                  <RowMenu items={[
                    { label: "Adicionar créditos", onClick: () => setModal({ type: "credits", account: a }), hidden: a.role !== "master" },
                    { label: "Liberar meses", onClick: () => setModal({ type: "months", account: a }) },
                    { label: a.status === "active" ? "Bloquear" : "Reativar", onClick: () => toggleBlock(a) },
                    { label: "Excluir", danger: true, onClick: () => setModal({ type: "delete", account: a }) },
                  ]} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </Table>
      <Empty loading={list.loading} error={list.error} count={list.data.length} />
      <Pager meta={list.meta} onPage={list.setPage} />
      {modal?.type === "new" && <NewMaster base={base} isSuper={isSuper} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "credits" && <AddCredits account={modal.account} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "months" && <GrantMonths account={modal.account} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === "delete" && <DeleteAccount account={modal.account} onClose={() => setModal(null)} onDone={done} />}
    </>
  );
}

/** Formulário em modal: envia uma vez, mostra o erro do servidor e fecha só quando dá certo. */
function FormModal({ title, submitLabel, valid, danger, onSubmit, onClose, onDone, success, children }) {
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
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className={`btn ${danger ? "danger" : "primary"}`} disabled={!valid || busy}>{busy ? "Aguarde…" : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

function NewMaster({ base, isSuper, onClose, onDone }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "", months: "1" });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const months = isSuper ? Number(form.months) : 0;
  const valid = form.name.trim().length >= 2 && form.email.includes("@") && form.password.length >= 12 &&
    (!form.phone.trim() || form.phone.trim().length >= 8) && Number.isInteger(months) && months >= 0 && months <= 36;
  return (
    <FormModal title="Criar Master do Revenda Pro" submitLabel="Criar Master" valid={valid} success="Master criado." onClose={onClose} onDone={onDone}
      onSubmit={() => api(`${base}/masters`, { method: "POST", body: {
        name: form.name.trim(), email: form.email.trim(), password: form.password, months, phone: form.phone.trim() || undefined,
      } })}>
      <Field label="Nome"><input value={form.name} onChange={set("name")} maxLength={160} required /></Field>
      <Field label="E-mail de acesso" hint="Precisa ser um e-mail que ainda não tem conta."><input type="email" value={form.email} onChange={set("email")} required /></Field>
      <Field label="Senha (mínimo 12 caracteres)"><PasswordInput value={form.password} onChange={set("password")} autoComplete="new-password" minLength={12} required /></Field>
      <Field label="WhatsApp (opcional)"><input value={form.phone} onChange={set("phone")} maxLength={40} /></Field>
      {isSuper
        ? <Field label="Meses liberados" hint="0 cria em teste grátis. Para o Master já criar revendas, libere pelo menos 1 mês."><input type="number" min="0" max="36" value={form.months} onChange={set("months")} /></Field>
        : <p className="muted">A conta começa em teste grátis. Meses pagos são liberados pela DeltaTV.</p>}
    </FormModal>
  );
}

function AddCredits({ account, onClose, onDone }) {
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const amount = Number(delta);
  return (
    <FormModal title={`Créditos · ${account.name}`} submitLabel="Aplicar" success="Saldo ajustado." onClose={onClose} onDone={onDone}
      valid={Number.isInteger(amount) && amount !== 0 && note.trim().length >= 3}
      onSubmit={() => api(`/admin/credits/wallets/${account.id}/adjust`, { method: "POST", body: { delta: amount, note: note.trim() } })}>
      <p className="muted">Saldo atual: <strong>{account.credits}</strong>. 1 crédito = 1 revenda por 1 mês.</p>
      <Field label="Créditos" hint="Positivo adiciona; negativo remove."><input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} /></Field>
      <Field label="Motivo"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
    </FormModal>
  );
}

function GrantMonths({ account, onClose, onDone }) {
  const [value, setValue] = useState("1");
  const months = Number(value);
  return (
    <FormModal title={`Liberar meses · ${account.name}`} submitLabel="Liberar" success="Prazo liberado." onClose={onClose} onDone={onDone}
      valid={Number.isInteger(months) && months >= 1 && months <= 36}
      onSubmit={() => api(`/admin/revenda-pro/accounts/${account.id}/grant-months`, { method: "POST", body: { months } })}>
      <p className="muted">Renova o painel sem cobrar crédito (cortesia ou pagamento por fora).</p>
      <Field label="Meses"><input type="number" min="1" max="36" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
    </FormModal>
  );
}

function DeleteAccount({ account, onClose, onDone }) {
  const [confirmation, setConfirmation] = useState("");
  const [reason, setReason] = useState("");
  return (
    <FormModal title={`Excluir · ${account.name}`} submitLabel="Excluir" danger success="Conta movida para a Lixeira." onClose={onClose} onDone={onDone}
      valid={confirmation === account.name && reason.trim().length >= 8}
      onSubmit={() => api(`/admin/partners/${account.id}`, { method: "DELETE", body: { confirmation, reason: reason.trim(), deleteClients: true, deleteDevices: true } })}>
      <p>A conta, os {account.clients} cliente(s) e os {account.devices} aparelho(s) dela vão para a Lixeira.</p>
      <Field label={`Digite o nome da conta: ${account.name}`}><input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></Field>
      <Field label="Motivo (mínimo 8 caracteres)"><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
    </FormModal>
  );
}

function Settings() {
  const loaded = useLoad(() => api("/admin/revenda-pro/settings"), []);
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  if (!loaded.data) return <p className="muted">Carregando…</p>;
  return <SettingsForm initial={loaded.data} />;
}

function SettingsForm({ initial }) {
  const run = useAction();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    price: (initial.priceCents / 100).toFixed(2).replace(".", ","), trialDays: initial.trialDays,
    trialClientLimit: initial.trialClientLimit, graceDays: initial.graceDays, supportContact: initial.supportContact,
  });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    await run(() => api("/admin/revenda-pro/settings", { method: "PUT", body: {
      priceCents: toCents(form.price), trialDays: Number(form.trialDays), trialClientLimit: Number(form.trialClientLimit),
      graceDays: Number(form.graceDays), supportContact: form.supportContact.trim(),
    } }), "Regras salvas.");
    setBusy(false);
  };
  return (
    <form className="card" onSubmit={save} style={{ padding: 16, maxWidth: 480 }}>
      <Field label="Preço do painel por mês (R$)" hint="Mesmo valor para Master, revenda e sub-revenda."><input inputMode="decimal" value={form.price} onChange={set("price")} required /></Field>
      <Field label="Dias de teste grátis"><input type="number" min="1" max="30" value={form.trialDays} onChange={set("trialDays")} required /></Field>
      <Field label="Clientes permitidos no teste"><input type="number" min="1" max="1000" value={form.trialClientLimit} onChange={set("trialClientLimit")} required /></Field>
      <Field label="Dias de carência depois de vencer"><input type="number" min="0" max="27" value={form.graceDays} onChange={set("graceDays")} required /></Field>
      <Field label="Contato do suporte" hint="Aparece na ajuda do painel Revenda Pro (WhatsApp, e-mail ou link)."><input value={form.supportContact} onChange={set("supportContact")} maxLength={200} /></Field>
      <div className="actions"><button className="btn primary" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</button></div>
    </form>
  );
}
