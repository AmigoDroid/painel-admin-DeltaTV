/** Comunicado geral (superadmin): mensagem instantânea para as TVs de TODAS as redes (ex.: manutenção da plataforma). */
import { useMemo, useState } from "react";
import { api } from "../api.js";
import { Badge, LoadError, Table, useLoad, useUi } from "../ui.jsx";
import { FormModal } from "./RevendaProShared.jsx";

const TTL = [[10, "Só TVs ligadas agora (10 min)"], [60, "Até 1 hora"], [360, "Até 6 horas"], [1440, "Até 24 horas"]];
const when = (v) => (v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

export default function BroadcastAll() {
  const { toast } = useUi();
  const preview = useLoad(() => api("/admin/broadcast/preview"), []);
  const history = useLoad(() => api("/admin/broadcast"), []);
  const [text, setText] = useState("");
  const [ttl, setTtl] = useState(60);
  const [confirm, setConfirm] = useState(false);
  const requestId = useMemo(() => crypto.randomUUID(), [history.data]);
  const total = preview.data?.total ?? 0;
  const valid = text.trim().length >= 3 && text.trim().length <= 180 && total > 0;
  const cancel = async (h) => {
    try { await api(`/admin/broadcast/${h.id}/cancel`, { method: "POST" }); toast?.("Envio cancelado para as TVs pendentes."); history.reload(); }
    catch (e) { toast?.(e.message, "bad"); }
  };
  return (
    <section>
      <h3>Comunicado geral</h3>
      <p className="muted">Envia uma mensagem na tela de <strong>todas as TVs de todas as redes</strong>, por exemplo um aviso de manutenção.
        TVs desligadas recebem ao ligar, dentro do prazo escolhido.</p>
      {preview.error ? <LoadError error={preview.error} onRetry={preview.reload} /> : (
        <p><strong>Alcance atual:</strong> {preview.data ? `${total.toLocaleString("pt-BR")} TV(s)` : "calculando…"}</p>
      )}
      <label className="field"><span>Mensagem (3 a 180 caracteres) — {text.trim().length}/180</span>
        <textarea rows={3} maxLength={180} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Ex.: Manutenção programada hoje às 22h. O serviço pode ficar instável por alguns minutos." /></label>
      <label className="field"><span>Prazo para entregar</span>
        <select value={ttl} onChange={(e) => setTtl(Number(e.target.value))}>{TTL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <div className="toolbar"><button type="button" className="btn primary" disabled={!valid} onClick={() => setConfirm(true)}>Enviar para todas as redes</button></div>
      {confirm && (
        <FormModal title="Confirmar comunicado geral" submitLabel={`Enviar para ${total} TV(s)`} success="Comunicado enviado." valid
          onClose={() => setConfirm(false)} onDone={() => { setConfirm(false); setText(""); history.reload(); }}
          onSubmit={() => api("/admin/broadcast", { method: "POST", body: { text: text.trim(), ttlMinutes: ttl, requestId } })}>
          <p>A mensagem abaixo aparece em <strong>{total}</strong> TV(s) de todas as redes:</p>
          <blockquote>{text.trim()}</blockquote>
        </FormModal>
      )}
      <h4>Envios recentes</h4>
      {history.error ? <LoadError error={history.error} onRetry={history.reload} /> : !history.data ? <p className="muted">Carregando…</p> : !history.data.data.length ? <p className="muted">Nenhum comunicado enviado.</p> : (
        <Table>
          <thead><tr><th>Quando</th><th>Mensagem</th><th>TVs</th><th>Exibidas</th><th>Aguardando</th><th /></tr></thead>
          <tbody>{history.data.data.map((h) => (
            <tr key={h.id}><td>{when(h.createdAt)}</td><td>{h.text}</td><td>{h.total}</td>
              <td><Badge tone={h.shown ? "ok" : "muted"}>{h.shown}</Badge></td>
              <td>{h.waiting ? <Badge tone="warn">{h.waiting}</Badge> : "—"}</td>
              <td>{h.waiting ? <button type="button" className="btn" onClick={() => cancel(h)}>Cancelar pendentes</button> : null}</td></tr>
          ))}</tbody>
        </Table>
      )}
    </section>
  );
}
