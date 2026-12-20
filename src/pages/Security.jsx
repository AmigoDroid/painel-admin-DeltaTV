import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { Table, fmtDateTime, useAction, useUi } from "../ui.jsx";
import "../security.css";

const REASON = {
  scan: "Varredura de vulnerabilidades",
  login: "Força bruta no login",
  token: "Tentativas de adivinhar convite/código",
  notfound: "Muitas rotas inexistentes",
  ratelimit: "Ignorando o limite de requisições",
  flood: "Enxurrada de requisições",
  manual: "Bloqueio manual",
};
const PERMANENT_YEAR = 9000;

function until(iso) {
  const d = new Date(iso);
  if (d.getFullYear() >= PERMANENT_YEAR) return "Permanente";
  const min = Math.round((d - Date.now()) / 60000);
  if (min <= 0) return "Expirando";
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} dias`;
}
const reasonOf = (b) => b.details?.label || REASON[b.reason] || b.reason;

export default function Security() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("active");
  const [form, setForm] = useState({ ip: "", hours: "24", note: "" });
  const [allow, setAllow] = useState({ cidr: "", note: "" });
  const { confirm } = useUi();
  const run = useAction();

  const load = useCallback(async () => {
    try { setData(await api("/admin/security")); setError(""); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 20000);
    return () => clearInterval(t);
  }, [load]);

  const unblock = async (b, trust = false) => {
    const ok = await confirm({
      title: trust ? "Desbloquear e confiar" : "Desbloquear IP",
      message: trust
        ? `${b.ip} será liberado agora e entrará na lista de confiança (nunca mais será bloqueado automaticamente).`
        : `${b.ip} volta a acessar agora. Se o ataque continuar, o escudo bloqueia de novo.`,
      confirmLabel: "Desbloquear",
      reason: "none",
    });
    if (!ok) return;
    if (await run(() => api(`/admin/security/blocks/${b.id}/unblock`, { method: "POST", body: { trust } }), `${b.ip} desbloqueado.`)) load();
  };
  const unblockAll = async () => {
    const ok = await confirm({ title: "Desbloquear todos", message: "Todos os IPs bloqueados voltam a acessar agora.", danger: true, confirmLabel: "Desbloquear todos", reason: "none" });
    if (!ok) return;
    if (await run(() => api("/admin/security/unblock-all", { method: "POST", body: {} }), "Todos os bloqueios foram liberados.")) load();
  };
  const blockNow = async (e) => {
    e.preventDefault();
    const r = await run(() => api("/admin/security/blocks", { method: "POST", body: { ip: form.ip.trim(), hours: Number(form.hours), note: form.note.trim() || undefined } }), "IP bloqueado.");
    if (r) { setForm({ ip: "", hours: "24", note: "" }); load(); }
  };
  const blockSuspect = async (s) => {
    const ok = await confirm({ title: "Bloquear IP", message: `Bloquear ${s.ip} por 24 horas?`, danger: true, confirmLabel: "Bloquear", reason: "none" });
    if (!ok) return;
    if (await run(() => api("/admin/security/blocks", { method: "POST", body: { ip: s.ip, hours: 24, note: "Bloqueado pela lista de suspeitos" } }), "IP bloqueado.")) load();
  };
  const addAllow = async (e) => {
    e.preventDefault();
    const r = await run(() => api("/admin/security/allowlist", { method: "POST", body: { cidr: allow.cidr.trim(), note: allow.note.trim() || undefined } }), "Adicionado à lista de confiança.");
    if (r) { setAllow({ cidr: "", note: "" }); load(); }
  };
  const removeAllow = async (a) => {
    const ok = await confirm({ title: "Remover da confiança", message: `${a.cidr} volta a ser vigiado pelo escudo.`, confirmLabel: "Remover", reason: "none" });
    if (!ok) return;
    if (await run(() => api(`/admin/security/allowlist/${a.id}`, { method: "DELETE" }), "Removido.")) load();
  };
  const toggleAuto = async () => {
    const next = !data.autoBlock;
    if (!next) {
      const ok = await confirm({ title: "Desligar bloqueio automático", message: "O escudo continua observando e mostra os suspeitos, mas não bloqueia mais sozinho. Os bloqueios atuais continuam.", danger: true, confirmLabel: "Desligar", reason: "none" });
      if (!ok) return;
    }
    if (await run(() => api("/admin/security/settings", { method: "PUT", body: { autoBlock: next } }), next ? "Bloqueio automático ligado." : "Bloqueio automático desligado.")) load();
  };

  if (error && !data) return <div className="card"><p className="error">{error}</p><button className="btn" onClick={load}>Tentar de novo</button></div>;
  if (!data) return <p className="muted">Carregando…</p>;

  const blocks = tab === "active" ? data.active : data.history;
  return (
    <div className="sec">
      <div className="page-head"><h2>Segurança</h2></div>

      <section className={`card sec-status ${data.envDisabled ? "off" : data.autoBlock ? "on" : "watch"}`}>
        <div>
          <strong>
            {data.envDisabled ? "Escudo desligado no servidor (SECURITY_SHIELD=off)"
              : data.autoBlock ? "Escudo ativo: bloqueando ataques automaticamente"
                : "Modo observação: detecta, mas não bloqueia sozinho"}
          </strong>
          <p className="muted">
            As TVs e apps dos clientes nunca são bloqueados (reprodução, MSX, espelho Xtream e ativação ficam de fora).
            Seu IP agora: <b>{data.yourIp || "—"}</b> — IPs de onde você usa o painel nunca são bloqueados.
          </p>
        </div>
        {!data.envDisabled && <button className={`btn ${data.autoBlock ? "" : "primary"}`} onClick={toggleAuto}>{data.autoBlock ? "Desligar bloqueio automático" : "Ligar bloqueio automático"}</button>}
      </section>

      <div className="grid cards sec-stats">
        <div className="card stat"><small className="muted">Bloqueados agora</small><b>{data.active.length}</b></div>
        <div className="card stat"><small className="muted">Suspeitos (6 h)</small><b>{data.suspects.filter((s) => !s.blocked).length}</b></div>
        <div className="card stat"><small className="muted">IPs de confiança</small><b>{data.allowlist.length}</b></div>
      </div>

      <section className="card">
        <header className="sec-head">
          <div className="sec-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "active"} className={tab === "active" ? "on" : ""} onClick={() => setTab("active")}>Bloqueados ({data.active.length})</button>
            <button role="tab" aria-selected={tab === "history"} className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>Histórico</button>
          </div>
          {tab === "active" && data.active.length > 1 && <button className="btn sm danger" onClick={unblockAll}>Desbloquear todos</button>}
        </header>
        {!blocks.length ? <p className="muted sec-empty">{tab === "active" ? "Nenhum IP bloqueado agora." : "Nenhum bloqueio anterior."}</p> : (
          <Table>
            <thead><tr><th>IP</th><th>Motivo</th><th>Quando</th><th>{tab === "active" ? "Libera em" : "Situação"}</th><th></th></tr></thead>
            <tbody>
              {blocks.map((b) => (
                <tr key={b.id}>
                  <td><code>{b.ip}</code>{b.source === "manual" && <span className="badge info sec-tag">manual</span>}</td>
                  <td>
                    <div>{reasonOf(b)}{b.details?.repeat ? <span className="badge warn sec-tag">reincidente</span> : null}</div>
                    {b.details?.count ? <div className="muted sec-path">{b.details.count} ocorrências em {b.details.window} min</div> : null}
                    {b.details?.lastPath && <div className="muted sec-path">{b.details.lastPath}</div>}
                    {b.details?.note && <div className="muted sec-path">{b.details.note}</div>}
                  </td>
                  <td>{fmtDateTime(b.createdAt)}</td>
                  <td>{tab === "active" ? until(b.expiresAt) : b.unblockedAt ? <span className="badge ok">desbloqueado {fmtDateTime(b.unblockedAt)}</span> : <span className="badge muted">expirou</span>}</td>
                  <td className="actions">
                    {tab === "active" && <>
                      <button className="btn sm primary" onClick={() => unblock(b)}>Desbloquear</button>
                      <button className="btn sm" onClick={() => unblock(b, true)} title="Desbloqueia e coloca na lista de confiança (nunca mais é bloqueado)">Confiar</button>
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      <section className="card">
        <h3>Suspeitos recentes</h3>
        <p className="muted">IPs com comportamento estranho nas últimas 6 horas (ainda abaixo do limite, ou que seriam bloqueados com o modo observação).</p>
        {!data.suspects.length ? <p className="muted sec-empty">Nada suspeito por enquanto.</p> : (
          <Table>
            <thead><tr><th>IP</th><th>O que fez</th><th>Último acesso</th><th>Situação</th><th></th></tr></thead>
            <tbody>
              {data.suspects.map((s) => (
                <tr key={s.ip}>
                  <td><code>{s.ip}</code></td>
                  <td>
                    {Object.entries(s.counts).map(([k, n]) => <div key={k}>{data.rules[k]?.label || k}: <b>{n}</b> <span className="muted">(limite {data.rules[k]?.limit} em {data.rules[k]?.windowMin} min)</span></div>)}
                    {s.lastPath && <div className="muted sec-path">{s.lastPath}</div>}
                  </td>
                  <td>{fmtDateTime(s.lastAt)}</td>
                  <td>{s.blocked ? <span className="badge bad">bloqueado</span> : s.protected ? <span className="badge ok">confiança</span> : s.wouldBlock ? <span className="badge warn">seria bloqueado</span> : <span className="badge muted">observando</span>}</td>
                  <td className="actions">{!s.blocked && !s.protected && <button className="btn sm danger" onClick={() => blockSuspect(s)}>Bloquear</button>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      <div className="grid two">
        <section className="card">
          <h3>Bloquear manualmente</h3>
          <form className="sec-form" onSubmit={blockNow}>
            <label>IP ou faixa<input value={form.ip} onChange={(e) => setForm({ ...form, ip: e.target.value })} placeholder="203.0.113.7 ou 203.0.113.0/24" required /></label>
            <label>Duração
              <select value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })}>
                <option value="1">1 hora</option><option value="24">24 horas</option><option value="168">7 dias</option><option value="720">30 dias</option><option value="0">Permanente</option>
              </select>
            </label>
            <label>Observação<input value={form.note} maxLength={160} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Opcional" /></label>
            <button className="btn danger">Bloquear</button>
          </form>
        </section>

        <section className="card">
          <h3>IPs de confiança</h3>
          <p className="muted">Nunca são bloqueados (escritório, servidor de monitoramento…).</p>
          <form className="sec-form" onSubmit={addAllow}>
            <label>IP ou faixa<input value={allow.cidr} onChange={(e) => setAllow({ ...allow, cidr: e.target.value })} placeholder={data.yourIp || "203.0.113.7"} required /></label>
            <label>Observação<input value={allow.note} maxLength={160} onChange={(e) => setAllow({ ...allow, note: e.target.value })} placeholder="Ex.: escritório" /></label>
            <button className="btn primary">Adicionar</button>
          </form>
          {data.allowlist.length > 0 && <ul className="sec-allow">
            {data.allowlist.map((a) => <li key={a.id}><code>{a.cidr}</code><span className="muted">{a.note}</span><button className="btn sm" onClick={() => removeAllow(a)}>Remover</button></li>)}
          </ul>}
        </section>
      </div>

      <details className="card sec-rules">
        <summary>Como o escudo decide</summary>
        <ul>
          {Object.entries(data.rules).map(([k, r]) => <li key={k}><b>{r.label}</b>: {r.limit} ocorrências em {r.windowMin} min → bloqueia {r.blockMin >= 60 ? `${r.blockMin / 60} h` : `${r.blockMin} min`}</li>)}
          <li>Reincidente em 7 dias fica o dobro do tempo a cada vez (até 7 dias).</li>
          <li>IPv6: o bloqueio automático vale para a faixa /64 do atacante.</li>
          <li>Ficou trancado fora? No terminal da VPS: <code>npm run security:unblock -- all</code></li>
        </ul>
        {data.trusted.length > 0 && <p className="muted">IPs de onde a equipe DeltaTV usou o painel (protegidos por 30 dias): {data.trusted.map((t) => t.ip).join(", ")}</p>}
      </details>
    </div>
  );
}
