/** Revenda Pro — migração em massa: parceiros do painel do parceiro -> contas do Revenda Pro. */
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Badge, Field, LoadError, Pager, Table, useAction, useDebounced, useLoad, useUi } from "../ui.jsx";
import { FormModal } from "./RevendaProShared.jsx";

export function PartnerMigration({ base }) {
  const loaded = useLoad(() => api(`${base}/partner-source`), [base]);
  const [open, setOpen] = useState(null);
  if (open) return <MigrateFrom base={base} partner={open} onBack={() => { setOpen(null); loaded.reload(); }} />;
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  if (!loaded.data) return <p className="muted">Carregando…</p>;
  const rows = loaded.data.data;
  return (
    <>
      <p className="muted">
        Leve os clientes de um parceiro (painel do parceiro) para uma conta do Revenda Pro. A TV não percebe: o aparelho mantém o mesmo DNS,
        usuário e senha. Os DNS do parceiro são copiados para a conta de destino, com um código para cada DNS (o Revenda Pro usa um DNS por código).
      </p>
      {!rows.length ? <p className="muted">Nenhum parceiro com clientes para migrar.</p> : (
        <Table>
          <thead><tr><th>Parceiro</th><th>Clientes</th><th>Aparelhos</th><th>DNS</th><th>Códigos</th><th /></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id}>
              <td>{p.name}<div className="muted">{p.email}</div>{p.status !== "active" && <Badge tone="warn">{p.status}</Badge>}</td>
              <td>{p.clients}</td><td>{p.devices}</td><td>{p.providers}</td><td>{p.codes}</td>
              <td><button type="button" className="btn primary" disabled={!p.devices && !p.clients} onClick={() => setOpen(p)}>Migrar clientes</button></td>
            </tr>
          ))}</tbody>
        </Table>
      )}
    </>
  );
}

function MigrateFrom({ base, partner, onBack }) {
  const { toast } = useUi();
  const run = useAction();
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [page, setPage] = useState(1);
  const [all, setAll] = useState(true);          // true = todos os aparelhos do parceiro
  const [picked, setPicked] = useState([]);       // MACs marcados quando "todos" está desligado
  const [targetId, setTargetId] = useState("");
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [tq, setTq] = useState("");
  const dtq = useDebounced(tq);
  const targets = useLoad(() => api(`${base}/accounts`, { query: { pageSize: 100, q: dtq || undefined } }), [base, dtq]);
  const devices = useLoad(() => api(`${base}/partner-source/${partner.id}/devices`, { query: { q: dq || undefined, page, pageSize: 50 } }), [base, partner.id, dq, page]);
  useEffect(() => { setPage(1); }, [dq]);
  useEffect(() => { setPreview(null); }, [targetId, all, picked]);
  const rows = devices.data?.data ?? [];
  const toggle = (mac) => setPicked((p) => (p.includes(mac) ? p.filter((x) => x !== mac) : [...p, mac]));
  const body = () => ({ targetId, ...(all ? {} : { macs: picked }) });
  const valid = targetId && (all || picked.length > 0);
  const doPreview = async () => { const r = await run(() => api(`${base}/partner-source/${partner.id}/preview`, { method: "POST", body: body() })); if (r) setPreview(r); };
  return (
    <>
      <button type="button" className="btn" onClick={onBack}>← Voltar</button>
      <h3>Migrar clientes de {partner.name}</h3>
      <p className="muted">{partner.devices} aparelho(s) · {partner.clients} cliente(s) cadastrado(s) · {partner.providers} DNS.</p>
      <Field label="Conta de destino (Revenda Pro)">
        <input placeholder="Buscar a conta de destino por nome ou e-mail" aria-label="Buscar destino" value={tq} onChange={(e) => setTq(e.target.value)} />
        <select value={targetId} onChange={(e) => setTargetId(e.target.value)} aria-label="Conta de destino">
          <option value="">Escolha a conta…</option>
          {(targets.data?.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name} — {a.email}{a.networkName ? ` · rede ${a.networkName}` : ""}</option>)}
        </select>
        {targets.data?.data?.[0]?.networkName && <span className="muted">Como Superadmin você pode escolher uma conta de outra rede: os clientes passam para ela e o DNS é copiado para lá.</span>}
      </Field>
      <div className="toolbar">
        <label><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} style={{ width: "auto" }} /> Migrar todos os {partner.devices} aparelhos</label>
        {!all && <span className="muted">{picked.length} marcado(s)</span>}
      </div>
      {!all && (
        <>
          <input placeholder="Buscar por MAC ou nome do cliente" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
          {devices.error ? <LoadError error={devices.error} onRetry={devices.reload} /> : (
            <Table>
              <thead><tr><th>
                <input type="checkbox" aria-label="Marcar esta página" style={{ width: "auto" }}
                  checked={rows.length > 0 && rows.every((r) => picked.includes(r.mac))}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...new Set([...p, ...rows.map((r) => r.mac)])] : p.filter((m) => !rows.some((r) => r.mac === m))))} />
              </th><th>Cliente</th><th>MAC</th><th>DNS</th><th>Situação</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td><input type="checkbox" aria-label={`Marcar ${r.mac}`} style={{ width: "auto" }} checked={picked.includes(r.mac)} onChange={() => toggle(r.mac)} /></td>
                  <td>{r.clientName || "—"}</td><td className="mono">{r.mac}</td><td>{r.providerName || "—"}</td><td>{r.status}</td>
                </tr>
              ))}</tbody>
            </Table>
          )}
          <Pager meta={devices.data?.meta} onPage={setPage} />
        </>
      )}
      {preview && (
        <p className="muted"><strong>Prévia:</strong> {preview.devices} aparelho(s) e {preview.clients} cliente(s) serão movidos
          {preview.skipped > 0 && <>; {preview.skipped} ficam de fora (o MAC já existe na conta de destino)</>}.
          {preview.crossNetwork && <> <Badge tone="warn">entre redes</Badge> O destino é de outra rede.</>}</p>
      )}
      <div className="toolbar">
        <button type="button" className="btn" disabled={!valid} onClick={doPreview}>Ver prévia</button>
        <button type="button" className="btn primary" disabled={!valid} onClick={() => setConfirm(true)}>Migrar</button>
      </div>
      {confirm && (
        <FormModal title="Confirmar migração" submitLabel="Migrar agora" success="Clientes migrados." valid
          onClose={() => setConfirm(false)} onDone={() => { setConfirm(false); toast?.("Migração concluída."); onBack(); }}
          onSubmit={() => api(`${base}/partner-source/${partner.id}/migrate`, { method: "POST", body: body() })}>
          <p>Os aparelhos passam para a conta escolhida e deixam o painel do parceiro. A TV continua no mesmo DNS, sem precisar fazer nada.
            Não há como desfazer por esta tela.</p>
        </FormModal>
      )}
    </>
  );
}
