import React from "react";
import { readableHost, serverHealthLabel, serverHealthState } from "@deltatv/ui/server-health";
import "./admin-server-card.css";

const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const time = new Intl.DateTimeFormat("pt-BR", { timeStyle: "medium" });
const fullDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" });
const periods = [["24h", "24 h"], ["7d", "7 d"], ["30d", "30 d"]];
function stamp(value, format) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? format.format(date) : null;
}
function relative(value) {
  if (!stamp(value,time)) return "—";
  const mins = Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/60000));
  if (!mins) return "há instantes";
  if (mins < 60) return "há "+mins+" min";
  if (mins < 1440) return "há "+Math.floor(mins/60)+" h";
  return "há "+Math.floor(mins/1440)+" d";
}
function Metric({label, ms, at, note, code, error, waiting}) {
  const clock = stamp(at,time);
  return <div className="asc-metric"><div className="asc-metric-head"><span>{label}</span>
    {(code || error) ? <span className="asc-code" data-tone={code>=200 && code<300?"good":code>=300 && code<500?"warn":"bad"} title={error||undefined}>{code?"HTTP "+code:/timeout|tempo/i.test(error)?"Timeout":"Erro HTTP"}</span> : null}
    </div><strong className={waiting?"asc-skeleton":undefined}>{ms==null?"—":<>{number.format(ms)} <small>ms</small></>}</strong>
    <div className="asc-caption" title={[clock,note].filter(Boolean).join(" · ")}>{clock?"às "+clock:"Sem medição"}{note?" · "+note:""}</div></div>;
}
export default function AdminServerCard({server, sample, scope, onHistory}) {
  const state = serverHealthState(server);
  const waiting = state==="checking";
  const incident = state==="down" || state==="suspect";
  const fallback = state==="unknown" || server.configuredStatus!=="active" ? null : server.latencyMs;
  const note = [sample?.httpMs==null && fallback!=null?"média":null,
    sample?.queueMs>=250?"fila "+number.format(sample.queueMs)+" ms":null].filter(Boolean).join(" · ");
  const label=serverHealthLabel(server);
  return <div className="asc-shell"><article className="asc-card" data-state={state} aria-busy={waiting}>
    <header className="asc-head"><svg aria-hidden="true" width="36" height="36" viewBox="0 0 36 36" fill="none"><rect x=".5" y=".5" width="35" height="35" rx="10" fill="#2c304a" stroke="#4e526e"/><g stroke="#ccceff" strokeWidth="1.75" strokeLinecap="round"><rect x="9" y="9" width="18" height="8" rx="2"/><rect x="9" y="19" width="18" height="8" rx="2"/><path d="M13 13h1m3 0h5m-9 10h1m3 0h5"/></g></svg>
      <div className="asc-title"><h4 title={server.name}>{server.name}</h4>
        <small title={readableHost(server.baseUrl)}>{readableHost(server.baseUrl)}</small></div>
      <span className="asc-badge" aria-label={"Status: "+label}><i aria-hidden="true"/>{label}</span></header>
    {scope==="admin" && <div className="asc-owner" title={server.partnerName}>Parceria · <b>{server.partnerName||"Não identificada"}</b></div>}
    <div className="asc-probes"><Metric label="Ping ICMP" ms={sample?.pingMs} at={sample?.pingAt} note={sample?.pingAt && sample.pingMs==null?"sem resposta":null} waiting={waiting}/>
      <Metric label="Resposta HTTP" ms={sample?.httpMs??fallback} at={sample?.httpAt||server.lastCheckedAt} code={sample?.httpStatus} error={sample?.httpError} note={note} waiting={waiting}/></div>
    <section className="asc-up"><h5>Disponibilidade HTTP</h5><div className="asc-periods">{periods.map(([key,text])=>{
      const a=server.availability?.[key], p=a?.percent;
      return <div key={key}><span>{text}</span><b data-tone={p==null?"":p>=99.9?"good":p>=99?"warn":"bad"}>{p==null?"—":percent.format(p)+"%"}</b><small>{a?.samples==null?"Sem amostras":number.format(a.samples)+(Number(a.samples)===1?" teste":" testes")}</small></div>;
    })}</div></section>
    <div className="asc-facts"><span>Prioridade manual <b>{server.priority??"—"}</b></span><span title={stamp(server.lastGoodAt,fullDate)||undefined}>Último sucesso <b>{relative(server.lastGoodAt)}</b></span></div>
    <div className="asc-incident" title={incident?server.lastError:undefined}>{incident?(server.lastError||"Resposta fora do limite configurado."):""}</div>
    <footer className="asc-footer"><span title={stamp(server.lastCheckedAt,fullDate)||undefined}>Última verificação <b>{relative(server.lastCheckedAt)}</b></span>
      {onHistory && <button type="button" onClick={onHistory}>Histórico detalhado</button>}</footer>
  </article></div>;
}
