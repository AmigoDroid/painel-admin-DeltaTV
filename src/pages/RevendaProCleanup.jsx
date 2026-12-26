/** Configurações → Limpeza automática: apaga as revendas vencidas há mais dias do que o dono da rede escolher. */
import { useState } from "react";
import { api, getAuth } from "../api.js";
import { Field, LoadError, fmtDate, fmtDateTime, useAction, useDebounced, useLoad } from "../ui.jsx";
import { FormModal } from "./RevendaProShared.jsx";
import { Icon } from "./RevendaProIcons.jsx";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const KEEP = { credits: "tem créditos na carteira", payment: "tem pagamento em andamento", network: "tem revendas abaixo que continuam" };
const valid = (text, max) => { const n = Number(text); return Number.isInteger(n) && n >= 1 && n <= max; };
const toForm = (s) => ({ enabled: s.enabled, everyDays: String(s.everyDays), trial: s.trialDays != null, trialDays: String(s.trialDays ?? 15), paid: s.paidDays != null, paidDays: String(s.paidDays ?? 60), wipe: s.wipe });
const fromForm = (f) => ({ enabled: f.enabled, everyDays: Number(f.everyDays), trialDays: f.trial ? Number(f.trialDays) : null, paidDays: f.paid ? Number(f.paidDays) : null, wipe: f.wipe });

export function Cleanup({ base }) {
  const loaded = useLoad(() => api(`${base}/cleanup`), [base]);
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  if (!loaded.data) return null;
  return <CleanupForm base={base} initial={loaded.data} />;
}

function CleanupForm({ base, initial }) {
  const run = useAction();
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(() => toForm(initial));
  const [ask, setAsk] = useState(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const canEdit = !getAuth()?.impersonation;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const ok = valid(form.everyDays, 365) && (!form.trial || valid(form.trialDays, 730)) && (!form.paid || valid(form.paidDays, 730)) && (form.trial || form.paid || !form.enabled);
  const next = fromForm(form);
  const changed = Object.keys(next).some((key) => next[key] !== saved[key]);

  // Mostra quem sairia com os números que estão na tela, antes de salvar.
  const query = useDebounced(ok ? `${next.trialDays ? `trialDays=${next.trialDays}&` : ""}${next.paidDays ? `paidDays=${next.paidDays}` : ""}` : null, 400);
  const live = useLoad(() => (query == null ? Promise.resolve(null) : api(`${base}/cleanup/preview?${query}`)), [base, query, saved]);
  const preview = live.data;

  const apply = (settings) => { setSaved(settings); setForm(toForm(settings)); };
  const save = () => api(`${base}/cleanup`, { method: "PUT", body: next }).then(apply);
  const submit = async (event) => {
    event.preventDefault();
    if (next.enabled) return setAsk("save");
    setBusy(true); await run(save, "Limpeza automática salva."); setBusy(false);
    return undefined;
  };
  const close = () => { setAsk(null); setTyped(""); };
  const fate = (wipe) => (wipe
    ? "Os clientes e as TVs dessas revendas são apagados de vez e não voltam, nem restaurando a revenda."
    : "Elas vão para a Lixeira com os clientes e as TVs, e você pode restaurar.");
  const cost = (p, wipe) => (wipe && (p.clients || p.devices) ? ` Junto vão ${plural(p.clients, "cliente", "clientes")} e ${plural(p.devices, "TV", "TVs")}.` : "");

  return (
    <form className="card rp-card rp-narrow" onSubmit={submit}>
      <h3><Icon name="trash-2" />Limpeza automática</h3>
      <p className="muted">Apaga sozinha as revendas vencidas há mais dias do que você escolher. {fate(form.wipe)}</p>
      <fieldset className="rp-clean" disabled={!canEdit}>
        <label className="rp-check"><input type="checkbox" checked={form.enabled} onChange={set("enabled")} />
          <span>Ligar a limpeza automática<small className="muted">{saved.enabled && saved.nextRunDay && !changed ? `Próxima limpeza: ${fmtDate(`${saved.nextRunDay}T12:00:00-03:00`)}, depois das 4h da manhã.` : "Roda de madrugada, depois das 4h. A primeira é só no dia seguinte ao que você salvar."}</small></span></label>
        <Field label="Fazer a limpeza a cada quantos dias" hint="1 = todo dia."><input type="number" min="1" max="365" value={form.everyDays} onChange={set("everyDays")} required /></Field>
        <div className="rp-clean-rule">
          <label className="rp-check"><input type="checkbox" checked={form.trial} onChange={set("trial")} /><span>Apagar testes vencidos</span></label>
          {form.trial && <label>há mais de<input type="number" min="1" max="730" value={form.trialDays} onChange={set("trialDays")} aria-label="Dias para apagar testes vencidos" required />dias</label>}
        </div>
        <div className="rp-clean-rule">
          <label className="rp-check"><input type="checkbox" checked={form.paid} onChange={set("paid")} /><span>Apagar revendas pagas vencidas</span></label>
          {form.paid && <label>há mais de<input type="number" min="1" max="730" value={form.paidDays} onChange={set("paidDays")} aria-label="Dias para apagar revendas pagas vencidas" required />dias</label>}
        </div>
        <label className="rp-check"><input type="checkbox" checked={form.wipe} onChange={set("wipe")} />
          <span>Apagar também os clientes e as TVs, de vez<small className="muted">Desligado, tudo vai para a Lixeira e dá para restaurar.</small></span></label>
      </fieldset>
      {form.enabled && !form.trial && !form.paid && <p className="rp-steps-warn">Marque pelo menos um tipo de revenda para apagar.</p>}

      {preview && <div className="rp-clean-list">
        <strong>{preview.total ? `${plural(preview.total, "revenda seria apagada", "revendas seriam apagadas")} hoje` : "Nenhuma revenda seria apagada hoje"}</strong>
        {preview.total > 0 && <details><summary>Ver quem</summary><ul>{preview.due.map((r) => (
          <li key={r.id}><b>{r.name}</b><small>{r.plan === "trial" ? "Teste" : "Paga"}, vencida há {plural(r.days, "dia", "dias")}{r.clients ? ` · ${plural(r.clients, "cliente", "clientes")}` : ""}</small></li>))}
          {preview.total > preview.due.length && <li><small>e mais {preview.total - preview.due.length}</small></li>}</ul></details>}
        {preview.keptTotal > 0 && <details><summary>{plural(preview.keptTotal, "vencida fica protegida", "vencidas ficam protegidas")}</summary><ul>{preview.kept.map((r) => (
          <li key={r.id}><b>{r.name}</b><small>{KEEP[r.keep]}</small></li>))}</ul></details>}
        <small className="muted">Nunca são apagadas: revendas com créditos, com pagamento em andamento ou com revendas ativas abaixo.</small>
      </div>}

      {canEdit
        ? <div className="actions">
          <button type="button" className="btn danger" disabled={busy || changed || !saved.preview || !preview?.total} title={changed ? "Salve antes de limpar" : undefined} onClick={() => setAsk("run")}>Limpar agora</button>
          <button className="btn primary" disabled={busy || !ok || !changed}>{busy ? "Salvando…" : "Salvar"}</button></div>
        : <p className="muted">Só o dono da rede, na própria conta, pode mudar a limpeza.</p>}

      {saved.history.length > 0 && <details className="rp-clean-history"><summary>Últimas limpezas</summary><ul>{saved.history.map((h) => (
        <li key={h.at}><b>{fmtDateTime(h.at)}{h.manual ? " · manual" : ""}</b>
          <small>{h.deleted ? `${plural(h.deleted, "apagada", "apagadas")}: ${h.names.join(", ")}${h.deleted > h.names.length ? "…" : ""}` : "Nenhuma apagada"}{h.failed ? ` · ${plural(h.failed, "falhou", "falharam")}` : ""}</small></li>))}</ul></details>}

      {ask === "save" && <FormModal title="Ligar a limpeza automática?" submitLabel="Ligar e salvar" valid onSubmit={save} onClose={close} onDone={close} success="Limpeza automática salva.">
        <p>{next.everyDays === 1 ? "Todo dia" : `A cada ${next.everyDays} dias`}, de madrugada, o sistema apaga {[next.trialDays && `testes vencidos há mais de ${plural(next.trialDays, "dia", "dias")}`, next.paidDays && `revendas pagas vencidas há mais de ${plural(next.paidDays, "dia", "dias")}`].filter(Boolean).join(" e ")}.</p>
        <p>{fate(next.wipe)}</p>
        {preview?.total > 0 && <p><b>Na primeira limpeza, amanhã, {plural(preview.total, "revenda já entra", "revendas já entram")}.</b>{cost(preview, next.wipe)}</p>}
      </FormModal>}
      {ask === "run" && <FormModal title={`Apagar ${plural(preview?.total ?? 0, "revenda", "revendas")} agora?`} submitLabel="Apagar agora" danger valid={typed.trim().toUpperCase() === "APAGAR"} onClose={close} onDone={close} success="Limpeza feita."
        onSubmit={async () => { const r = await api(`${base}/cleanup/run`, { method: "POST", body: { confirm: "APAGAR" } }); apply(r.settings); }}>
        <p>{fate(saved.wipe)}{preview && cost(preview, saved.wipe)}</p>
        <Field label="Digite APAGAR para confirmar"><input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus /></Field>
      </FormModal>}
    </form>
  );
}
