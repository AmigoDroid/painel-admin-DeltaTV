/** Configurações → Painel IPTV extra: valor e dia de vencimento que esta rede cobra do segundo painel em diante. */
import { useState } from "react";
import { api, getAuth } from "../api.js";
import { Badge, Field, LoadError, fmtDate, toCents, useAction, useLoad } from "../ui.jsx";
import { FormModal, brl } from "./RevendaProShared.jsx";
import { Icon } from "./RevendaProIcons.jsx";

const STATE = { active: ["ok", "Em dia"], late: ["warn", "Vencido"], suspended: ["bad", "Pausado"], pending: ["info", "Aguardando 1º pagamento"], free: ["info", "Sem cobrança"] };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const whole = (text, min, max) => { const n = Number(text); return text !== "" && Number.isInteger(n) && n >= min && n <= max; };
const toForm = (s) => ({ sell: s.priceCents != null, price: s.priceCents != null ? (s.priceCents / 100).toFixed(2).replace(".", ",") : "", dueDay: String(s.dueDay), graceDays: String(s.graceDays) });

export function ExtraPanels({ base }) {
  const loaded = useLoad(() => api(`${base}/extra-panels`), [base]);
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  if (!loaded.data) return null;
  return <ExtraForm base={base} initial={loaded.data} />;
}

function ExtraForm({ base, initial }) {
  const run = useAction();
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(() => toForm(initial));
  const [ask, setAsk] = useState(null); // "save" | o painel a liberar
  const [months, setMonths] = useState("1");
  const [busy, setBusy] = useState(false);
  const canEdit = !getAuth()?.impersonation;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const cents = toCents(form.price);
  const ok = whole(form.dueDay, 1, 28) && whole(form.graceDays, 0, 15) && (!form.sell || (cents >= 100 && cents <= 1_000_000));
  const next = { priceCents: form.sell ? cents : null, dueDay: Number(form.dueDay), graceDays: Number(form.graceDays) };
  const changed = Object.keys(next).some((key) => next[key] !== saved[key]);
  const { summary } = saved;
  const starting = next.priceCents != null && saved.priceCents == null && summary.extras > 0; // painéis que já existem passam a ser cobrados

  const apply = (settings) => { setSaved(settings); setForm(toForm(settings)); };
  const save = () => api(`${base}/extra-panels`, { method: "PUT", body: next }).then(apply);
  const submit = async (event) => {
    event.preventDefault();
    if (starting) return setAsk("save");
    setBusy(true); await run(save, "Painel extra salvo."); setBusy(false);
    return undefined;
  };
  return (
    <form className="card rp-card rp-narrow" onSubmit={submit}>
      <h3><Icon name="layers" />Painel IPTV extra</h3>
      <p className="muted">Cada revenda tem 1 painel IPTV incluído. Do segundo em diante, ela paga por mês direto para você, no seu meio de recebimento, em qualquer degrau da rede. O Master acima dela não recebe nada disso.</p>
      <fieldset className="rp-clean" disabled={!canEdit}>
        <label className="rp-check"><input type="checkbox" checked={form.sell} onChange={set("sell")} />
          <span>Vender painel extra<small className="muted">Desligado, ninguém adiciona o segundo painel. Quem já tem mais de um continua usando.</small></span></label>
        {form.sell && <>
          <Field label="Valor de cada painel extra por mês (R$)"><input inputMode="decimal" value={form.price} onChange={set("price")} placeholder="20,00" required /></Field>
          <Field label="Dia do vencimento, todo mês" hint="De 1 a 28. O primeiro pagamento é proporcional aos dias até o vencimento."><input type="number" min="1" max="28" value={form.dueDay} onChange={set("dueDay")} required /></Field>
          <Field label="Dias de tolerância depois de vencer" hint="Passou disso sem pagar, o painel extra fica pausado: não renova nem cria clientes. As TVs continuam funcionando e ele volta na hora em que pagar."><input type="number" min="0" max="15" value={form.graceDays} onChange={set("graceDays")} required /></Field>
        </>}
      </fieldset>
      {form.sell && !saved.paymentReady && <p className="rp-steps-warn">Falta configurar como você recebe. Vá na aba “Convite e recebimento” antes de salvar.</p>}
      {summary.extras > 0 && <div className="rp-clean-list">
        <strong>{plural(summary.extras, "painel extra", "painéis extras")} em {plural(summary.accounts, "revenda", "revendas")}{saved.priceCents != null && ` · ${brl(summary.monthlyCents)} por mês`}</strong>
        {(summary.late > 0 || summary.pending > 0) && <small className="muted">{[summary.late > 0 && `${summary.late} sem pagar`, summary.pending > 0 && `${summary.pending} aguardando o 1º pagamento`].filter(Boolean).join(" · ")}</small>}
        <details><summary>Ver quem</summary><ul>{saved.rows.map((r) => (
          <li key={r.id} className="rp-extra-row"><span><b>{r.partnerName}</b><small>{r.name}{r.until ? ` · ${r.state === "active" ? "vale até" : "venceu em"} ${fmtDate(r.until)}` : ""}</small></span>
            <Badge status={{ ok: "active", warn: "review", bad: "failed", info: "info" }[STATE[r.state][0]]} label={STATE[r.state][1]} />
            {canEdit && saved.priceCents != null && <button type="button" className="btn small" onClick={() => { setMonths("1"); setAsk(r); }}>Liberar</button>}</li>))}
          {summary.extras > saved.rows.length && <li><small>e mais {summary.extras - saved.rows.length}</small></li>}</ul></details>
      </div>}
      {canEdit ? <div className="actions"><button className="btn primary" disabled={busy || !ok || !changed || (form.sell && !saved.paymentReady)}>{busy ? "Salvando…" : "Salvar"}</button></div>
        : <p className="muted">Só o dono da rede, na própria conta, pode mudar estes valores.</p>}

      {ask === "save" && <FormModal title="Começar a cobrar o painel extra?" submitLabel="Salvar e avisar" valid onSubmit={save} onClose={() => setAsk(null)} onDone={() => setAsk(null)} success="Painel extra salvo.">
        <p>{plural(summary.accounts, "revenda já usa", "revendas já usam")} mais de um painel. Os extras delas continuam funcionando e passam a custar {brl(next.priceCents)} por mês cada um.</p>
        <p>Elas são avisadas no sino agora e têm pelo menos 10 dias até o primeiro vencimento, no dia {next.dueDay}.</p>
      </FormModal>}
      {ask && ask !== "save" && <FormModal title={`Liberar ${ask.name}?`} submitLabel="Liberar" valid={whole(months, 1, 12)} onClose={() => setAsk(null)} onDone={() => setAsk(null)} success="Painel liberado."
        onSubmit={async () => setSaved(await api(`${base}/extra-panels/${ask.id}/release`, { method: "POST", body: { months: Number(months) } }))}>
        <p>Use quando {ask.partnerName} pagou por fora ou como cortesia. Não entra no financeiro.</p>
        <Field label="Meses"><input type="number" min="1" max="12" value={months} onChange={(e) => setMonths(e.target.value)} autoFocus /></Field>
      </FormModal>}
    </form>
  );
}
