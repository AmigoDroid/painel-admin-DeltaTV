import { useEffect, useMemo, useState } from "react";
import { api, getAuth } from "../api.js";
import EasyStart from "@deltatv/ui/EasyStart";
import AllFunctions from "../AllFunctions.jsx";
import { Table, fmtDate, fmtDateTime, fmtMoney } from "../ui.jsx";
import { useInsights } from "../insights.js";
import "./dashboard-cc.css";

/* ===== Início (Central de comando) =====
   Junta o resumo de /admin/dashboard (licenças, cobranças, alertas) com /admin/dashboard/insights
   (gráficos, saúde, funil do WhatsApp e o que está acontecendo agora). */

const I = {
  tv: <><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  money: <path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
  gift: <><path d="M5 19c4-1 6-4 7-8M20 4l-6 2 4 4z" /><path d="M4 20 9 15" /></>,
  alert: <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /></>,
  user: <><circle cx="9" cy="8" r="4" /><path d="M2 21c0-4 3-7 7-7s7 3 7 7M19 8v6M16 11h6" /></>,
  card: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /></>,
  shield: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
  link: <><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" /></>,
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l3 3" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
};
const Ico = ({ k, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[k]}</svg>
);

const nf = new Intl.NumberFormat("pt-BR");
const num = (v) => (v == null ? "—" : nf.format(v));
const pct = (v) => (v == null ? "—" : `${String(v).replace(".", ",")}%`);
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEK = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const dayOf = (iso) => new Date(`${iso}T12:00:00`);
const shortDay = (iso) => { const d = dayOf(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const compactMoney = (cents) => {
  const v = (cents || 0) / 100;
  if (v >= 1000) return `R$ ${nf.format(Math.round(v / 100) / 10)} mil`;
  return fmtMoney(cents || 0);
};
const PLATFORM = {
  roku: ["Roku", "#8b7bff"], android: ["Android TV", "#3ddc97"], androidtv: ["Android TV", "#3ddc97"],
  windows: ["Windows", "#5aa8ff"], linux: ["Linux", "#f5b942"], web: ["Player Web", "#ff8c9a"],
  tizen: ["Samsung", "#4fd1e8"], webos: ["LG", "#c86bff"], ios: ["iPhone", "#e8e8f0"],
};
const AVATAR = [
  "linear-gradient(135deg,#8b7bff,#5f7dff)", "linear-gradient(135deg,#ff9a6b,#ff6b9d)",
  "linear-gradient(135deg,#3ddc97,#2aa8a0)", "linear-gradient(135deg,#f5b942,#ff8f4a)",
  "linear-gradient(135deg,#5aa8ff,#4f6bff)", "linear-gradient(135deg,#c86bff,#8b7bff)",
];

function Sparkline({ values, color = "#8b7bff", height = 40 }) {
  if (!values?.length) return null;
  const max = Math.max(...values, 1); const min = Math.min(...values, 0);
  const span = max - min || 1; const w = 200;
  const pts = values.map((v, i) => [values.length === 1 ? w : (i / (values.length - 1)) * w, height - 4 - ((v - min) / span) * (height - 8)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const id = `sp${color.replace("#", "")}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden="true" className="cc-spark">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".4" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} L${w} ${height} L0 ${height}Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MiniBars({ values, color = "#3ddc97", height = 40 }) {
  if (!values?.length) return null;
  const max = Math.max(...values, 1);
  return (
    <div className="cc-minibars" style={{ height }} aria-hidden="true">
      {values.map((v, i) => <i key={i} style={{ height: `${Math.max(6, (v / max) * 100)}%`, background: color, opacity: i === values.length - 1 ? 1 : 0.38 }} />)}
    </div>
  );
}

function GrowthChart({ series }) {
  const [hover, setHover] = useState(null);
  if (!series?.length) return <p className="muted">Sem dados ainda.</p>;
  const W = 760; const H = 260; const L = 46; const B = 236; const T = 16;
  const maxActive = Math.max(...series.map((s) => s.active), 1);
  const top = Math.ceil((maxActive * 1.1) / 10) * 10 || 10;
  const maxAct = Math.max(...series.map((s) => s.activations), 1);
  const x = (i) => L + (i / (series.length - 1 || 1)) * (W - L - 10);
  const y = (v) => B - (v / top) * (B - T);
  const line = series.map((s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(s.active).toFixed(1)}`).join(" ");
  const bw = Math.max(4, ((W - L) / series.length) * 0.5);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(top * f));
  const h = hover == null ? null : series[hover];
  return (
    <div className="cc-chart">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="TVs com ativação e novas ativações nos últimos 30 dias" onMouseLeave={() => setHover(null)}>
        <defs><linearGradient id="ccGrowth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b7bff" stopOpacity=".42" /><stop offset="1" stopColor="#8b7bff" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="#20264d" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="cc-axis">{nf.format(t)}</text></g>)}
        {series.map((s, i) => <rect key={`b${i}`} x={x(i) - bw / 2} y={B - (s.activations / maxAct) * 60} width={bw} height={(s.activations / maxAct) * 60} rx="3" fill="#5aa8ff" opacity={hover === i ? 0.95 : 0.5} />)}
        <path d={`${line} L${x(series.length - 1)} ${B} L${x(0)} ${B}Z`} fill="url(#ccGrowth)" />
        <path d={line} fill="none" stroke="#8b7bff" strokeWidth="2.6" strokeLinejoin="round" />
        {[0, 7, 14, 21, series.length - 1].filter((i) => series[i]).map((i) => <text key={`d${i}`} x={x(i)} y={H - 4} textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"} className="cc-axis">{i === series.length - 1 ? "hoje" : shortDay(series[i].day)}</text>)}
        {h && <>
          <line x1={x(hover)} x2={x(hover)} y1={T} y2={B} stroke="#8b7bff" strokeDasharray="3 4" opacity=".7" />
          <circle cx={x(hover)} cy={y(h.active)} r="5" fill="#0a0c19" stroke="#8b7bff" strokeWidth="2.5" />
        </>}
        {series.map((s, i) => <rect key={`h${i}`} x={x(i) - (W - L) / series.length / 2} y={T} width={(W - L) / series.length} height={B - T} fill="transparent" onMouseEnter={() => setHover(i)} />)}
      </svg>
      {h && (
        <div className="cc-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{WEEK[dayOf(h.day).getDay()]}, {shortDay(h.day)}</b>
          <span><i style={{ background: "#8b7bff" }} />{num(h.active)} TVs com ativação</span>
          <span><i style={{ background: "#5aa8ff" }} />{num(h.activations)} ativações no dia</span>
        </div>
      )}
    </div>
  );
}

function RevenueBars({ months }) {
  if (!months?.length) return null;
  const max = Math.max(...months.map((m) => m.cents), 1);
  return (
    <div className="cc-revbars" role="img" aria-label="Faturamento dos últimos 12 meses">
      {months.map((m, i) => {
        const last = i === months.length - 1;
        return (
          <div key={m.month} className={`cc-revbar ${last ? "now" : ""}`} title={`${MONTHS[Number(m.month.slice(5)) - 1]}/${m.month.slice(2, 4)}: ${fmtMoney(m.cents)}`}>
            <span className="cc-revbar__val">{m.cents ? compactMoney(m.cents).replace("R$ ", "") : ""}</span>
            <i style={{ height: `${Math.max(3, (m.cents / max) * 100)}%` }} />
            <small>{MONTHS[Number(m.month.slice(5)) - 1]}</small>
          </div>
        );
      })}
    </div>
  );
}

function Donut({ parts, total }) {
  const r = 60; const c = 2 * Math.PI * r; let off = 0;
  const top = parts[0];
  return (
    <svg viewBox="0 0 160 160" width="168" height="168" role="img" aria-label="Aparelhos por sistema">
      <circle cx="80" cy="80" r={r} fill="none" stroke="#232951" strokeWidth="20" />
      <g transform="rotate(-90 80 80)" fill="none" strokeWidth="20">
        {parts.map((p) => {
          const len = total ? (p.total / total) * c : 0;
          const el = <circle key={p.key} cx="80" cy="80" r={r} stroke={p.color} strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-off} />;
          off += len; return el;
        })}
      </g>
      <text x="80" y="78" textAnchor="middle" className="cc-donut-big">{top && total ? `${Math.round((top.total / total) * 100)}%` : "—"}</text>
      <text x="80" y="97" textAnchor="middle" className="cc-axis">{top ? `são ${top.label}` : "sem TVs"}</text>
    </svg>
  );
}

const timeLabel = (at) => {
  const d = new Date(at); const now = new Date();
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};
function feedText(e) {
  const who = e.who ? <> · <b>{e.who}</b></> : null;
  switch (e.type) {
    case "activation": return [<span className="ok">●</span>, <>TV <b>…{String(e.mac || "").slice(-5)}</b> ativada{who}</>];
    case "payment": return [<span className="info">$</span>, <>Pagamento de <b>{fmtMoney(e.cents)}</b>{who}</>];
    case "pix": return [<span className="info">$</span>, <>Pix de <b>{fmtMoney(e.cents)}</b> recebido{who}</>];
    case "trial": return [<span className="warn">★</span>, <>Teste grátis gerado {e.source === "whatsapp" ? "no WhatsApp" : "pelo QR code"}{who}</>];
    case "trial-failed": return [<span className="bad">!</span>, <>Teste não saiu {e.source === "whatsapp" ? "no WhatsApp" : ""}{who}</>];
    case "block": return [<span className="bad">⛨</span>, <>Escudo bloqueou <b>{e.ip}</b></>];
    case "dns-down": return [<span className="bad">●</span>, <>DNS <b>{e.name}</b> parou de responder</>];
    case "dns-up": return [<span className="ok">●</span>, <>DNS <b>{e.name}</b> voltou a responder</>];
    case "partner": return [<span className="brand">+</span>, <>Novo cadastro: <b>{e.who}</b></>];
    default: return [<span>•</span>, e.type];
  }
}

function networkPill(n) {
  if (n.status === "suspended" && /aguardando/i.test(n.statusReason || "")) return ["Aguardando", "in"];
  if (n.status !== "active") return ["Suspensa", "bad"];
  if (n.overdue) return ["Cobrança vencida", "bad"];
  if (n.dnsDown) return [`${n.dnsDown} DNS fora`, "warn"];
  if (n.endsAt && new Date(n.endsAt) - Date.now() < 7 * 86400000) return ["Vence em breve", "warn"];
  return ["Em dia", "ok"];
}

export default function Dashboard({ menu, onNavigate }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [presence, setPresence] = useState(null);
  const { data: ins } = useInsights();
  const user = getAuth()?.user;
  const go = (id) => (onNavigate ? onNavigate(id) : (window.location.hash = id));

  useEffect(() => {
    let timer;
    const refresh = () => {
      if (document.hidden) return;
      api("/admin/dashboard").then((v) => { setD(v); setError(""); }).catch((e) => setError(e.message));
      // A contagem online é entregue pelo WebSocket; a consulta é só para carga inicial/reconexão.
      api("/admin/devices/presence").then(setPresence).catch(() => {});
    };
    const changed = (event) => {
      const msg = event?.detail;
      // Não refaz todas as requisições quando muda apenas a presença.
      if (msg?.type === "device-presence" || msg?.type === "partner-presence" || msg?.topic === "server-health" || msg?.topic === "system-metrics") return;
      clearTimeout(timer);
      timer = setTimeout(refresh, 300);
    };
    refresh();
    const polling = setInterval(refresh, 60000); // recuperação quando o socket está indisponível
    window.addEventListener("realtime-change", changed);
    window.addEventListener("realtime-ready", changed);
    document.addEventListener("visibilitychange", changed);
    return () => {
      clearTimeout(timer); clearInterval(polling);
      window.removeEventListener("realtime-change", changed);
      window.removeEventListener("realtime-ready", changed);
      document.removeEventListener("visibilitychange", changed);
    };
  }, []);
  // Atualização imediata: o evento transporta a contagem calculada no backend.
  useEffect(() => {
    const received = (ev) => {
      const msg = ev?.detail;
      if (msg?.type === "device-presence" && Number.isInteger(msg.online) && msg.online >= 0) {
        setPresence({ online: msg.online, windowSeconds: msg.windowSeconds });
      }
    };
    window.addEventListener("realtime-change", received);
    return () => window.removeEventListener("realtime-change", received);
  }, []);

  const platforms = useMemo(() => {
    const list = (ins?.platforms || []).map((p) => {
      const [label, color] = PLATFORM[p.platform] || [p.platform === "outro" ? "Outros" : p.platform, "#6c7399"];
      return { key: p.platform, label, color, total: p.total };
    });
    return list.sort((a, b) => b.total - a.total);
  }, [ins]);

  if (error) return <p className="error">{error}</p>;
  if (!d) return <p className="muted">Carregando…</p>;

  const breakdown = d.partnerBreakdown;
  const pendingSignups = breakdown?.pendingSignups ?? 0;
  const overdue = d.billing.pending.overdueCount;
  const tr = ins?.trials || {};
  const dns = ins?.dns;
  const sec = ins?.services?.security;

  const inbox = [
    dns?.down > 0 && { key: "dns", tone: "bad", icon: "globe", title: `${dns.down} DNS fora do ar`, text: dns.problems.filter((p) => p.state === "down").slice(0, 2).map((p) => `${p.name}${p.network ? ` (${p.network})` : ""}`).join(", ") || "TVs dessas DNS podem ficar sem canais", action: "Migrar TVs", page: "emergencydns" },
    pendingSignups > 0 && { key: "signup", tone: "warn", icon: "user", title: `${pendingSignups} cadastro(s) aguardando aprovação`, text: "Revendas novas esperando liberar o acesso", action: "Revisar", page: "resellers" },
    overdue > 0 && { key: "overdue", tone: "bad", icon: "card", title: `${overdue} cobrança(s) vencida(s)`, text: `${fmtMoney(d.billing.pending.amountCents)} em aberto no total`, action: "Cobrar", page: "billing" },
    sec?.last6h > 0 && { key: "sec", tone: "info", icon: "shield", title: `${sec.last6h} IP(s) bloqueado(s) pelo escudo`, text: `nas últimas 6 h · ${sec.active} bloqueio(s) ativo(s)`, action: "Ver", page: "security" },
    d.devices.unlinked > 0 && { key: "unlinked", tone: "warn", icon: "link", title: `${d.devices.unlinked} TV(s) sem configuração`, text: "Instalaram o app e esperam ser vinculadas", action: "Vincular", page: "unlinked" },
    tr.failedNetworkLimit > 0 && { key: "trial", tone: "warn", icon: "gift", title: `${tr.failedNetworkLimit} teste(s) barrados pelo painel IPTV`, text: `${tr.panelsLimiting} painel(is) limitam testes por IP — peça para liberar o IP do servidor`, action: "Ver", page: "revendapro" },
    tr.waitingAttendant > 0 && { key: "attendant", tone: "info", icon: "chat", title: `${tr.waitingAttendant} cliente(s) chamaram atendente no WhatsApp`, text: "nas últimas 24 h, nos bots das revendas", action: null },
    d.alerts.expiringLicenses.length > 0 && { key: "lic", tone: "info", icon: "key", title: `${d.alerts.expiringLicenses.length} licença(s) vencem em 7 dias`, text: "Avise antes para não perder o cliente", action: "Ver", page: "licenses" },
    d.alerts.endingPartners.length > 0 && { key: "ending", tone: "info", icon: "user", title: `${d.alerts.endingPartners.length} parceria(s) terminam em 15 dias`, text: d.alerts.endingPartners.slice(0, 2).map((p) => p.name).join(", "), action: "Ver", page: "partners" },
  ].filter(Boolean);

  const first = (user?.name || "").trim().split(/\s+/)[0];
  const now = new Date();
  const hour = Number(now.toLocaleString("pt-BR", { hour: "2-digit", hour12: false, timeZone: "America/Sao_Paulo" }));
  const greet = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const today = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });
  const clock = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

  const s30 = ins?.series30 || [];
  const activeNow = d.devices.active;
  const active30 = s30.length ? s30[0].active : null;
  const added30 = s30.reduce((sum, s) => sum + s.activations, 0);
  const growth = active30 ? Math.round(((s30[s30.length - 1].active - active30) / active30) * 1000) / 10 : null;
  const months = ins?.revenue?.months || [];
  const prevMonth = months.length > 1 ? months[months.length - 2].cents : 0;
  const received = d.billing.receivedThisMonthCents;
  const revDelta = prevMonth ? Math.round(((received - prevMonth) / prevMonth) * 1000) / 10 : null;
  const goal = d.billing.mrrCents || 0;
  const goalPct = goal ? Math.min(100, Math.round((received / goal) * 100)) : null;
  const conv = tr.generated ? Math.round((tr.converted / tr.generated) * 100) : null;
  const exp = ins?.expiring7 || [];
  const expTotal = exp.reduce((sum, e) => sum + e.total, 0);
  const expMax = Math.max(1, ...exp.map((e) => e.total));
  const platTotal = platforms.reduce((sum, p) => sum + p.total, 0);
  const methods = ins?.revenue?.methods || [];
  const methodsTotal = methods.reduce((sum, m) => sum + m.cents, 0);
  const total12 = months.reduce((sum, m) => sum + m.cents, 0);
  const funnelMax = Math.max(1, tr.chats || 0, tr.waAsked || 0);
  const funnel = [
    ["Conversas", tr.chats, "linear-gradient(90deg,#5f7dff,#8b7bff)"],
    ["Pediram teste", tr.waAsked, "linear-gradient(90deg,#5f7dff,#8b7bff)"],
    ["Teste gerado", tr.waGenerated, "linear-gradient(90deg,#f5b942,#ffcf6b)"],
    ["Virou cliente", tr.waConverted, "linear-gradient(90deg,#2fb47b,#3ddc97)"],
  ];

  return (
    <div className="cc-home">
      <div className="cc-hero">
        <div>
          <div className="cc-muted cc-date">{today} · {clock}</div>
          <h2 className="cc-title">{first ? `${greet}, ${first}` : "Central de comando"} <span aria-hidden="true">👋</span></h2>
          <p className="cc-sub">{inbox.length ? <>Tudo rodando. <b className="bad">{inbox.length} {inbox.length === 1 ? "coisa precisa" : "coisas precisam"}</b> de você agora.</> : "Tudo em dia: nada pendente agora."}</p>
        </div>
        <div className="cc-hero__actions">
          <span className="cc-pill ok"><i className="cc-dot" />Ao vivo</span>
          <button type="button" className="btn" onClick={() => go("devices")}>Ver TVs</button>
          <button type="button" className="btn primary" onClick={() => go("ativar-tv")}><Ico k="plus" /> Ativar TV</button>
        </div>
      </div>

      {user?.role !== "superadmin" && <>
        <AllFunctions groups={menu} onNavigate={onNavigate} />
        <EasyStart role="admin" onNavigate={(id) => { window.location.hash = id; }} />
      </>}

      <div className="cc-kpis">
        <button type="button" className="cc-card cc-kpi" onClick={() => go("devices")}>
          <span className="cc-kpi__lbl"><span className="cc-ic brand"><Ico k="tv" /></span>TVs ativas</span>
          <b className="cc-kpi__v">{num(activeNow)}</b>
          <span>{growth != null && <span className={growth >= 0 ? "up" : "dn"}>{growth >= 0 ? "▲" : "▼"} {pct(Math.abs(growth))}</span>} <span className="cc-muted">+{num(added30)} em 30 dias</span></span>
          <Sparkline values={s30.map((s) => s.active)} />
        </button>
        <button type="button" className="cc-card cc-kpi" onClick={() => go("devices")}>
          <span className="cc-kpi__lbl"><span className="cc-ic ok"><i className="cc-dot" /></span>Online agora</span>
          <b className="cc-kpi__v ok">{presence ? num(presence.online) : "—"}</b>
          <span className="cc-muted">{presence && activeNow ? `${Math.round((presence.online / activeNow) * 100)}% das TVs` : "atividade em tempo real"}</span>
          <MiniBars values={s30.slice(-20).map((s) => s.activations)} />
        </button>
        <button type="button" className="cc-card cc-kpi" onClick={() => go("billing")}>
          <span className="cc-kpi__lbl"><span className="cc-ic info"><Ico k="money" /></span>Recebido no mês</span>
          <b className="cc-kpi__v">{fmtMoney(received)}</b>
          <span>{revDelta != null && <span className={revDelta >= 0 ? "up" : "dn"}>{revDelta >= 0 ? "▲" : "▼"} {pct(Math.abs(revDelta))}</span>} <span className="cc-muted">{goalPct != null ? `prevista ${compactMoney(goal)} · ${goalPct}%` : "vs mês passado"}</span></span>
          {goalPct != null && <div className="cc-bar thick"><i style={{ width: `${goalPct}%`, background: "linear-gradient(90deg,#5aa8ff,#8b7bff)" }} /></div>}
        </button>
        <button type="button" className="cc-card cc-kpi" onClick={() => go("revendapro")}>
          <span className="cc-kpi__lbl"><span className="cc-ic warn"><Ico k="gift" /></span>Testes grátis (30 dias)</span>
          <b className="cc-kpi__v">{num(tr.generated ?? 0)}</b>
          <span className="cc-muted">{conv != null ? <>viraram clientes: <b className="ok">{conv}%</b></> : "nenhum teste ainda"}</span>
          {tr.generated > 0 && <>
            <div className="cc-split"><i style={{ flex: tr.generated - tr.converted, background: "#f5b942" }} /><i style={{ flex: tr.converted || 0.0001, background: "#3ddc97" }} /></div>
            <div className="cc-row cc-muted cc-xs"><span>{num(tr.generated - tr.converted)} só teste</span><span className="ok">{num(tr.converted)} pagaram</span></div>
          </>}
        </button>
        <button type="button" className="cc-card cc-kpi" onClick={() => go("licenses")}>
          <span className="cc-kpi__lbl"><span className="cc-ic bad"><Ico k="alert" /></span>Vencem em 7 dias</span>
          <b className="cc-kpi__v">{num(expTotal)}</b>
          <span className="cc-muted">licenças e clientes das revendas</span>
          <div className="cc-week">
            {exp.map((e) => <div key={e.day} title={`${shortDay(e.day)}: ${e.total}`}><i style={{ background: `rgba(255,107,125,${0.12 + (e.total / expMax) * 0.7})` }} />{WEEK[dayOf(e.day).getDay()]}</div>)}
          </div>
        </button>
      </div>

      <div className="cc-grid cc-grid--main">
        <section className="cc-card">
          <div className="cc-ct">
            <div><h3>Crescimento da base</h3><span className="cc-muted">TVs com ativação e novas ativações por dia · 30 dias</span></div>
            <div className="cc-legend"><span><i style={{ background: "#8b7bff" }} />TVs com ativação</span><span><i style={{ background: "#5aa8ff" }} />Ativações no dia</span></div>
          </div>
          {ins ? <GrowthChart series={s30} /> : <p className="cc-muted">Carregando gráfico…</p>}
        </section>

        <section className="cc-card cc-inbox">
          <div className="cc-ct"><h3>Precisa de você</h3><span className={`cc-pill ${inbox.length ? "bad" : "ok"}`}>{inbox.length ? `${inbox.length} pendente(s)` : "Tudo em dia"}</span></div>
          {inbox.length ? (
            <div className="cc-tasks">
              {inbox.slice(0, 6).map((t, i) => (
                <div key={t.key} className={`cc-task ${i === 0 && t.tone === "bad" ? "hot" : ""}`}>
                  <span className={`cc-task__ic ${t.tone}`}><Ico k={t.icon} size={18} /></span>
                  <div className="cc-task__body"><b>{t.title}</b><span className="cc-muted">{t.text}</span></div>
                  {t.action && <button type="button" className={`btn sm ${i === 0 && t.tone === "bad" ? "primary" : ""}`} onClick={() => go(t.page)}>{t.action}</button>}
                </div>
              ))}
            </div>
          ) : (
            <div className="cc-empty"><span className="cc-empty__ic">✓</span><b>Nada pendente</b><span className="cc-muted">Sem DNS fora, cobranças vencidas, cadastros ou TVs esperando.</span></div>
          )}
          <div className="cc-foot"><span className="cc-muted">Cobranças pendentes: {d.billing.pending.count} · {fmtMoney(d.billing.pending.amountCents)}</span></div>
        </section>
      </div>

      <div className="cc-grid cc-grid--three">
        <section className="cc-card">
          <div className="cc-ct">
            <div><h3>Faturamento</h3><span className="cc-muted">Últimos 12 meses · faturas e vendas Pix</span></div>
            <b className="cc-big">{compactMoney(total12)}</b>
          </div>
          <RevenueBars months={months} />
          <div className="cc-methods">
            <div><span className="cc-muted">Receita recorrente prevista</span><b>{fmtMoney(goal)}</b></div>
            {methods.slice(0, 2).map((m) => (
              <div key={m.method}><span className="cc-muted">{m.method === "pix" ? "Pix" : m.method === "card" || m.method === "cartao" ? "Cartão" : m.method[0].toUpperCase() + m.method.slice(1)} no mês</span><b>{fmtMoney(m.cents)}</b>
                <div className="cc-bar"><i style={{ width: `${methodsTotal ? (m.cents / methodsTotal) * 100 : 0}%`, background: m.method === "pix" ? "#3ddc97" : "#5aa8ff" }} /></div></div>
            ))}
          </div>
        </section>

        <section className="cc-card">
          <div className="cc-ct"><h3>Aparelhos</h3><span className="cc-muted">{num(platTotal)} TVs</span></div>
          <div className="cc-center"><Donut parts={platforms} total={platTotal} /></div>
          <div className="cc-plist">
            {platforms.slice(0, 6).map((p) => (
              <div key={p.key}><i style={{ background: p.color }} />{p.label}<b>{num(p.total)}</b><span className="cc-muted">{platTotal ? Math.round((p.total / platTotal) * 100) : 0}%</span></div>
            ))}
            {!platforms.length && <span className="cc-muted">Nenhuma TV ativa ainda.</span>}
          </div>
        </section>

        <section className="cc-card">
          <div className="cc-ct">
            <div><h3>Saúde das DNS</h3><span className="cc-muted">{num(dns?.total ?? 0)} endereços monitorados</span></div>
            {dns && <span className={`cc-pill ${dns.down ? "bad" : dns.slow ? "warn" : "ok"}`}>{dns.down + dns.slow ? `${dns.down + dns.slow} com problema` : "Todas no ar"}</span>}
          </div>
          <div className="cc-dnsgrid" role="img" aria-label={`${dns?.healthy ?? 0} no ar, ${dns?.slow ?? 0} lentas, ${dns?.down ?? 0} fora`}>
            {(dns?.cells || []).map((c, i) => <i key={i} className={c} />)}
          </div>
          <div className="cc-dnslist">
            {(dns?.problems || []).slice(0, 4).map((p) => (
              <button type="button" key={p.id} onClick={() => go(p.state === "down" ? "emergencydns" : "servermonitor")}>
                <i className={p.state} /><b>{p.name}</b><span className="cc-muted">{p.network || p.host}</span>
                <span className="cc-muted cc-right">{p.state === "down" ? (p.lastGoodAt ? `fora desde ${timeLabel(p.lastGoodAt)}` : "fora") : `lenta · ${p.latencyMs != null ? `${(p.latencyMs / 1000).toFixed(1).replace(".", ",")} s` : ""}`}</span>
              </button>
            ))}
            {dns && !dns.problems.length && <span className="cc-muted">Nenhuma DNS lenta ou fora do ar.</span>}
          </div>
          <div className="cc-row cc-muted cc-xs cc-mt"><span>Tempo médio <b className="cc-text">{dns?.avgLatencyMs != null ? `${dns.avgLatencyMs} ms` : "—"}</b></span><span>No ar <b className="ok">{pct(dns?.upPercent)}</b></span></div>
        </section>
      </div>

      <div className="cc-grid cc-grid--bottom">
        <section className="cc-card">
          <div className="cc-ct"><h3>Redes com mais TVs</h3><button type="button" className="cc-link" onClick={() => go("partners")}>Ver todas →</button></div>
          <table className="cc-table">
            <thead><tr><th>REDE</th><th className="r">TVS</th><th>30 DIAS</th><th className="r">RECEITA 30 D</th><th>SITUAÇÃO</th></tr></thead>
            <tbody>
              {(ins?.topNetworks || []).map((n, i) => {
                const [label, tone] = networkPill(n);
                return (
                  <tr key={n.id}>
                    <td><div className="cc-net"><span style={{ background: AVATAR[i % AVATAR.length] }}>{(n.name || "?").trim()[0]?.toUpperCase()}</span><div><b>{n.name}</b><small className="cc-muted">{n.children ? `${n.children} revenda(s)` : n.kind === "content" ? "parceiro de conteúdo" : "rede"}</small></div></div></td>
                    <td className="r" data-label="TVs"><b>{num(n.tvs)}</b></td>
                    <td data-label="30 dias"><div className="cc-growth"><div className="cc-bar"><i style={{ width: `${Math.min(100, n.growthPercent)}%`, background: n.new30 ? "#3ddc97" : "#343b74" }} /></div><span className={n.new30 ? "up" : "cc-muted"}>+{num(n.new30)}</span></div></td>
                    <td className="r" data-label="Receita 30 d">{fmtMoney(n.revenue30Cents)}</td>
                    <td data-label="Situação"><span className={`cc-pill ${tone}`}>{label}</span></td>
                  </tr>
                );
              })}
              {ins && !ins.topNetworks.length && <tr><td colSpan={5} className="cc-muted">Nenhuma rede cadastrada.</td></tr>}
            </tbody>
          </table>
        </section>

        <section className="cc-card">
          <div className="cc-ct"><h3>Funil do WhatsApp</h3><span className={`cc-pill ${tr.botsConnected ? "ok" : ""}`}>{num(tr.botsConnected ?? 0)} bot(s) on</span></div>
          <div className="cc-funnel">
            {funnel.map(([label, value, bg]) => (
              <div key={label}>
                <div className="cc-row"><span>{label}</span><b className={label === "Virou cliente" ? "ok" : ""}>{num(value ?? 0)}</b></div>
                <div className="cc-bar fat"><i style={{ width: `${Math.max(value ? 4 : 0, ((value || 0) / funnelMax) * 100)}%`, background: bg }} /></div>
              </div>
            ))}
          </div>
          {tr.failedNetworkLimit > 0 && (
            <div className="cc-note warn"><b>{num(tr.failedNetworkLimit)} teste(s) não saíram</b> — {num(tr.panelsLimiting)} painel(is) IPTV limitam por IP.</div>
          )}
          <span className="cc-muted cc-xs">Últimos 30 dias, somando os bots de todas as revendas.</span>
        </section>

        <section className="cc-card">
          <div className="cc-ct"><h3>Acontecendo agora</h3><span className="cc-pill ok"><i className="cc-dot" />ao vivo</span></div>
          <div className="cc-feed">
            {(ins?.feed || []).map((e, i) => {
              const [icon, text] = feedText(e);
              return <div key={i}><span className="cc-feed__t">{timeLabel(e.at)}</span><span className="cc-feed__i">{icon}</span><span>{text}</span></div>;
            })}
            {ins && !ins.feed.length && <span className="cc-muted">Nada aconteceu ainda.</span>}
          </div>
        </section>
      </div>

      <div className="cc-grid cc-grid--two">
        <section className="cc-card">
          <div className="cc-ct"><h3>Vencimentos e cobranças</h3></div>
          <div className="cc-lists">
            <div><h4>Licenças que vencem em 7 dias <span className="cc-pill warn">{d.alerts.expiringLicenses.length}</span></h4>
              {d.alerts.expiringLicenses.slice(0, 5).map((l) => <div key={l.id} className="cc-li"><span className="mono">••••{l.codeLast4}</span><span className="cc-muted">{fmtDate(l.expiresAt)}</span></div>)}</div>
            <div><h4>Parcerias que terminam em 15 dias <span className="cc-pill warn">{d.alerts.endingPartners.length}</span></h4>
              {d.alerts.endingPartners.slice(0, 5).map((p) => <div key={p.id} className="cc-li"><span>{p.name}</span><span className="cc-muted">{fmtDate(p.endsAt)}</span></div>)}</div>
            <div><h4>Cobranças vencidas <span className="cc-pill bad">{d.alerts.overdueInvoices.length}</span></h4>
              {d.alerts.overdueInvoices.slice(0, 5).map((v) => <div key={v.id} className="cc-li"><span>{v.Partner?.name} · {v.competence}</span><span className="cc-muted">{fmtMoney(v.amountCents - v.paidCents)} · {fmtDate(v.dueDate)}</span></div>)}</div>
          </div>
        </section>
        <section className="cc-card">
          <div className="cc-ct"><h3>Ativações recentes</h3><button type="button" className="cc-link" onClick={() => go("devices")}>Ver todas as TVs →</button></div>
          <Table>
            <thead><tr><th>MAC</th><th>Origem</th><th>Quando</th></tr></thead>
            <tbody>
              {d.recentActivations.slice(0, 6).map((a) => <tr key={a.id}><td className="mono">{a.mac || "—"}</td><td>{a.licenseId ? "Licença individual" : "Parceria / revenda"}</td><td>{fmtDateTime(a.activatedAt)}</td></tr>)}
              {!d.recentActivations.length && <tr><td colSpan={3} className="muted">Nenhuma ativação ainda.</td></tr>}
            </tbody>
          </Table>
        </section>
      </div>
    </div>
  );
}
