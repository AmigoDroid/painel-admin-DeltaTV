/** Revenda Pro — chamados de suporte: ver quem abriu, a rede acima, conversar e resolver. */
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Badge, Empty, Field, LoadError, Pager, Table, fmtDateTime, useAction, useList, useLoad } from "../ui.jsx";
import { Card, FormModal, State } from "./RevendaProShared.jsx";

const STATUS = { open: ["Aberto", "pending"], in_progress: ["Em atendimento", "expired"], resolved: ["Resolvido", "active"] };
const Status = ({ status }) => <Badge status={STATUS[status]?.[1]} label={STATUS[status]?.[0]} />;
/** Abre a conversa do chamado. A aba é criada já no clique, senão o navegador bloqueia. */
function useChat(base) {
  const run = useAction();
  return async (ticketId) => {
    const win = window.open("", "_blank");
    if (win) win.opener = null;
    let url;
    await run(async () => { url = (await api(`${base}/tickets/${ticketId}/chat`, { method: "POST", body: {} })).url; });
    if (!url) win?.close();
    else if (win) win.location.replace(url);
    else window.location.assign(url);
  };
}
const ChatSetup = () => (
  <div className="card rp-card" role="alert">
    <h3>O chat ainda não está ligado</h3>
    <p>Na VPS: instale o pacote <strong>deltachat-suporte</strong> no DeltaChat e coloque a mesma chave em <code>SUPPORT_SECRET</code> (DeltaChat) e <code>DELTACHAT_SECRET</code> (backend). Reinicie os dois.</p>
    <p className="muted">Para conferir, na pasta do backend: <code>node scripts/testar-chat-suporte.mjs</code></p>
  </div>
);
const digits = (phone) => String(phone || "").replace(/\D/g, "");
const whatsapp = (phone) => {
  const n = digits(phone);
  return n.length >= 10 ? `https://wa.me/${n.length <= 11 ? "55" : ""}${n}` : null;
};
const WRAP = { whiteSpace: "pre-line", overflowWrap: "anywhere" };

export function Tickets({ base, canManage, onOpenAccount }) {
  const [id, setId] = useState(null);
  return id
    ? <Ticket base={base} id={id} canManage={canManage} onBack={() => setId(null)} onOpenAccount={onOpenAccount} />
    : <TicketList base={base} canManage={canManage} onOpen={setId} />;
}

function TicketList({ base, canManage, onOpen }) {
  const list = useList(`${base}/tickets`);
  const chat = useChat(base);
  const [status, setStatus] = useState("pending");
  useEffect(() => { list.filter({ status: status || undefined }); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="toolbar rp-toolbar">
        <select aria-label="Situação do chamado" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Pendentes{list.meta?.pending != null ? ` (${list.meta.pending})` : ""}</option>
          <option value="resolved">Resolvidos</option>
          <option value="">Todos</option>
        </select>
      </div>
      {list.meta?.chatAvailable === false && <ChatSetup />}
      <Table>
        <thead><tr><th>Chamado</th><th>Revenda</th><th>Situação</th><th>Aberto em</th><th>Ações</th></tr></thead>
        <tbody>
          {list.data.map((t) => (
            <tr key={t.id}>
              <td>#{t.number} · {t.subject}</td>
              <td>{t.partnerName}<div className="muted">{t.partnerEmail}</div></td>
              <td><Status status={t.status} /></td>
              <td>{fmtDateTime(t.createdAt)}</td>
              <td className="actions">
                {canManage && <button type="button" className="btn primary" disabled={!list.meta?.chatAvailable} onClick={() => chat(t.id)}>Conversar</button>}
                <button type="button" className="btn" onClick={() => onOpen(t.id)}>Atender</button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Empty loading={list.loading} error={list.error} count={list.data.length} />
      <Pager meta={list.meta} onPage={list.setPage} />
    </>
  );
}

function Ticket({ base, id, canManage, onBack, onOpenAccount }) {
  const loaded = useLoad(() => api(`${base}/tickets/${id}`), [base, id]);
  const run = useAction();
  const chat = useChat(base);
  const [resolving, setResolving] = useState(false);
  const back = <div><button type="button" className="btn" onClick={onBack}>← Todos os chamados</button></div>;
  if (loaded.error) return <>{back}<LoadError error={loaded.error} onRetry={loaded.reload} /></>;
  if (!loaded.data) return <p className="muted">Carregando…</p>;
  const t = loaded.data;
  const change = async (status, success) => {
    if (await run(() => api(`${base}/tickets/${id}`, { method: "POST", body: { status } }), success)) loaded.reload();
  };
  const person = (p, label) => (
    <tr key={p.id}>
      <td>{label}</td>
      <td>{p.name}<div className="muted">{p.email}{p.phone && ` · ${p.phone}`}</div></td>
      <td><State account={p} /></td>
      <td>{fmtDateTime(p.endsAt)}</td>
      <td className="actions"><button type="button" className="btn" onClick={() => onOpenAccount(p.id)}>Abrir ficha</button></td>
    </tr>
  );
  return (
    <>
      {back}
      <div className="card rp-card rp-hero">
        <h3>#{t.number} · {t.subject} <Status status={t.status} /></h3>
        <p style={WRAP}>{t.description}</p>
        {t.resolution && <p style={WRAP}><strong>Resposta enviada:</strong> {t.resolution}</p>}
        <p className="muted">Aberto em {fmtDateTime(t.createdAt)} · rede {t.networkName}</p>
        {canManage && (
          <div className="actions left">
            <button type="button" className="btn primary" disabled={!t.chatAvailable} onClick={() => chat(id)}>Conversar com a revenda</button>
            {whatsapp(t.account.phone) && <a className="btn" href={whatsapp(t.account.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
            {t.status === "open" && <button type="button" className="btn" onClick={() => change("in_progress", "Chamado em atendimento.")}>Assumir</button>}
            {t.status !== "resolved"
              ? <button type="button" className="btn" onClick={() => setResolving(true)}>Resolver</button>
              : <button type="button" className="btn" onClick={() => change("open", "Chamado reaberto.")}>Reabrir</button>}
          </div>
        )}
      </div>
      {!t.chatAvailable && <ChatSetup />}
      <Card icon="users" title="Escada da rede">
        <p className="muted">Para migrar, ativar ou liberar meses, abra a ficha de quem abriu o chamado: “Mover na rede” e “Liberar meses”.</p>
        <Table>
          <thead><tr><th>Posição</th><th>Conta</th><th>Situação</th><th>Vence em</th><th>Ações</th></tr></thead>
          <tbody>
            {person(t.account, "Abriu o chamado")}
            {t.upline.map((p, i) => person(p, i === 0 ? "Logo acima" : `${i + 1}º acima`))}
          </tbody>
        </Table>
      </Card>
      {resolving && <Resolve base={base} ticket={t} onClose={() => setResolving(false)} onDone={() => { setResolving(false); loaded.reload(); }} />}
    </>
  );
}

function Resolve({ base, ticket, ...modal }) {
  const [resolution, setResolution] = useState("");
  return (
    <FormModal title={`Resolver chamado #${ticket.number}`} submitLabel="Marcar como resolvido" success="Chamado resolvido." valid={resolution.trim().length >= 3}
      onSubmit={() => api(`${base}/tickets/${ticket.id}`, { method: "POST", body: { status: "resolved", resolution: resolution.trim() } })} {...modal}>
      <Field label="O que foi feito" hint="A revenda lê este texto no painel dela."><textarea rows={4} maxLength={2000} value={resolution} onChange={(e) => setResolution(e.target.value)} /></Field>
    </FormModal>
  );
}
