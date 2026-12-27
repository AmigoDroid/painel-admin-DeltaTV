/** Novidades: quem recebe primeiro (usuários beta) e o que já foi liberado para todos. Só o superadmin. */
import { useState } from "react";
import { api } from "../api.js";
import { Badge, Field, LoadError, fmtDateTime, useAction, useDebounced, useLoad } from "../ui.jsx";
import { Card, FormModal } from "./RevendaProShared.jsx";
import { Icon } from "./RevendaProIcons.jsx";

const STATE = { off: ["failed", "Desligada"], beta: ["review", "Só para beta"], all: ["active", "Liberada para todos"] };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function Beta({ base, onOpenAccount }) {
  const run = useAction();
  const loaded = useLoad(() => api(`${base}/beta`), [base]);
  const [ask, setAsk] = useState(null); // novidade a liberar para todos
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  if (!loaded.data) return <p className="muted">Carregando…</p>;
  const { accounts, features } = loaded.data;
  const put = (path, body) => api(`${base}/beta/${path}`, { method: "PUT", body });
  const act = async (path, body, message) => { setBusy(true); if (await run(() => put(path, body), message)) loaded.reload(); setBusy(false); };
  const set = (f, state) => act(`features/${f.key}`, { state }, state === "off" ? "Novidade desligada." : "Só os usuários beta veem agora.");
  return (
    <>
      <Card icon="tag" title="Novidades">
        <p className="muted">Uma novidade grande chega primeiro para os usuários beta. Deu certo, você libera para todos. Deu problema, desliga aqui, sem mexer no servidor.</p>
        <ul className="rp-beta">{features.map((f) => (
          <li key={f.key}>
            <div><b>{f.title}</b> <Badge status={STATE[f.state][0]} label={STATE[f.state][1]} />{f.demo && <span className="muted"> exemplo</span>}
              <p className="muted">{f.description}</p>{f.changedAt && <small className="muted">Mudou em {fmtDateTime(f.changedAt)}</small>}</div>
            <div className="actions">
              {f.state !== "all" && !f.demo && <button type="button" className="btn primary" disabled={busy} onClick={() => { setNotify(true); setAsk(f); }}>Liberar para todos</button>}
              {f.state !== "beta" && <button type="button" className="btn" disabled={busy} onClick={() => set(f, "beta")}>{f.state === "all" ? "Voltar só para beta" : "Ligar para beta"}</button>}
              {f.state !== "off" && <button type="button" className="btn danger" disabled={busy} onClick={() => set(f, "off")}>Desligar</button>}
            </div>
          </li>))}</ul>
      </Card>
      <Card icon="users" title={`Usuários beta (${accounts.length})`}>
        <p className="muted">Contas do Revenda Pro que recebem as novidades primeiro, de qualquer rede. Escolha pessoas de confiança, que avisam quando algo falha.</p>
        <AddBeta base={base} chosen={accounts} busy={busy} onAdd={(a) => act(`accounts/${a.id}`, { enabled: true }, `${a.name} agora é usuário beta.`)} />
        {accounts.length > 0 ? <ul className="rp-beta">{accounts.map((a) => (
          <li key={a.id}><div><b>{a.name}</b><p className="muted">{a.email} · rede {a.network}</p></div>
            <div className="actions"><button type="button" className="btn" onClick={() => onOpenAccount(a.id)}>Abrir conta</button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(`accounts/${a.id}`, { enabled: false }, `${a.name} saiu do beta.`)}>Tirar do beta</button></div></li>))}</ul>
          : <p className="muted">Ninguém ainda. Comece pela sua própria conta.</p>}
      </Card>
      {ask && <FormModal title={`Liberar “${ask.title}” para todos?`} submitLabel="Liberar para todos" valid onClose={() => setAsk(null)} onDone={() => { setAsk(null); loaded.reload(); }} success="Liberada para todos."
        onSubmit={() => put(`features/${ask.key}`, { state: "all", notify })}>
        <p>Todas as contas do Revenda Pro, de todas as redes, passam a ver esta novidade. Você pode voltar atrás depois.</p>
        <label className="rp-check"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /><span>Avisar as revendas no sino<small className="muted">{ask.description}</small></span></label>
      </FormModal>}
    </>
  );
}

function AddBeta({ base, chosen, busy, onAdd }) {
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), 350);
  const found = useLoad(() => (q.length >= 2 ? api(`${base}/accounts`, { query: { q, pageSize: 6 } }) : Promise.resolve({ data: [] })), [base, q]);
  const rows = (q.length >= 2 && found.data?.data) || [];
  return (
    <div className="rp-beta-add">
      <Field label="Adicionar conta"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nome ou e-mail da revenda" autoComplete="off" /></Field>
      {rows.length > 0 && <ul className="rp-beta">{rows.map((a) => { const has = chosen.some((c) => c.id === a.id); return (
        <li key={a.id}><div><b>{a.name}</b><p className="muted">{a.email}{a.networkName ? ` · rede ${a.networkName}` : ""}</p></div>
          <button type="button" className="btn primary" disabled={busy || has} onClick={() => { onAdd(a); setText(""); }}>{has ? "Já é beta" : "Colocar no beta"}</button></li>); })}</ul>}
      {q.length >= 2 && found.data && !rows.length && <p className="muted"><Icon name="search" /> Nenhuma conta encontrada.</p>}
    </div>
  );
}
