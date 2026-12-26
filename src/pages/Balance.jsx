import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { Empty, LoadError, Pager, Table, fmtDate, fmtDateTime, fmtMoney, useAction, useList, useLoad } from "../ui.jsx";
import "./balance.css";

/* Balanço financeiro. A mesma tela para os dois lados: o Admin vê a rede dele; o superadmin vê a DeltaTV ou escolhe um Admin. */
const CATEGORY = { credits: "Créditos", panel: "Painel Revenda Pro", plan: "Planos da rede", one_off: "Cobrança avulsa", license: "Licenças de TV", stock: "Estoque de licenças", invoice: "Faturas", admin_payment: "Pagamentos dos Admins", white_label: "White label", manual: "Vendas por fora" };
const METHOD = { mercadopago: "Pix Mercado Pago", pix_key: "Pix na chave", infinitepay: "InfinitePay", manual: "Recebido por fora", mock: "Simulado", pix: "Pix (lançado à mão)", cash: "Dinheiro", dinheiro: "Dinheiro" };
const METHOD_COLOR = { mercadopago: "var(--bl-m1)", pix_key: "var(--bl-m2)", infinitepay: "var(--bl-m3)", manual: "var(--bl-m4)" };
const methodName = (m) => METHOD[m] || String(m || "—").replace(/^./, (c) => c.toUpperCase());
const categoryName = (c) => CATEGORY[c] || c;
const plural = (n, one, many) => `${Number(n).toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
const compact = (cents) => { const v = cents / 100; return v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : v >= 1e4 ? `R$ ${Math.round(v / 1e3).toLocaleString("pt-BR")} mil` : v >= 1e3 ? `R$ ${(v / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v)}`; };
const initials = (name) => { const w = String(name || "?").trim().split(/\s+/); return ((w[0]?.[0] || "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };

/* ---------- período ---------- */
const todayBR = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const monthName = (m) => `${MONTHS[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`;
const shortMonth = (m) => MONTHS[Number(m.slice(5)) - 1].slice(0, 3);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const shift = (m, n) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
const endOf = (m) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).toISOString().slice(0, 10);
const brDay = (d) => d.split("-").reverse().join("/");
const rangeOf = (p) => (p.kind === "month" ? { from: `${p.month}-01`, to: endOf(p.month) } : p.kind === "year" ? { from: `${p.year}-01-01`, to: `${p.year}-12-31` } : { from: p.from, to: p.to });
const titleOf = (p) => (p.kind === "month" ? monthName(p.month) : p.kind === "year" ? `ano de ${p.year}` : `${brDay(p.from)} a ${brDay(p.to)}`);

function PeriodPicker({ value, onChange }) {
  const now = todayBR(); const m = now.slice(0, 7); const y = Number(now.slice(0, 4));
  const step = (n) => onChange(value.kind === "month" ? { kind: "month", month: shift(value.month, n) } : { kind: "year", year: value.year + n });
  const last = value.kind === "month" ? value.month >= m : value.year >= y;
  return <div className="bl-period">
    <div className="bl-seg" role="group" aria-label="Tipo de período">
      {[["month", "Mês", () => ({ kind: "month", month: m })], ["year", "Ano", () => ({ kind: "year", year: y })], ["custom", "Datas", () => ({ kind: "custom", ...rangeOf(value), ...(rangeOf(value).to > now ? { to: now } : {}) })]].map(([k, label, make]) =>
        <button key={k} type="button" aria-pressed={value.kind === k} onClick={() => value.kind !== k && onChange(make())}>{label}</button>)}
    </div>
    {value.kind === "custom" ? <div className="bl-dates">
      <input type="date" aria-label="De" value={value.from} max={value.to} onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value, to: e.target.value > value.to ? e.target.value : value.to })} /><span>até</span>
      <input type="date" aria-label="Até" value={value.to} min={value.from} onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value, from: e.target.value < value.from ? e.target.value : value.from })} />
    </div> : <div className="bl-step">
      <button type="button" aria-label="Período anterior" onClick={() => step(-1)}>‹</button><b aria-live="polite">{cap(value.kind === "month" ? monthName(value.month) : String(value.year))}</b>
      <button type="button" aria-label="Próximo período" disabled={last} onClick={() => step(1)}>›</button></div>}
  </div>;
}

/* ---------- gráficos ---------- */
const nice = (max) => { if (max <= 0) return 100; const p = 10 ** Math.floor(Math.log10(max)); return [1, 1.5, 2, 3, 4, 5, 8, 10].map((x) => x * p).find((x) => x >= max); };
/** Colunas (uma ou mais partes empilhadas). `items`: { key, label, title, note, parts: [{ name, color, value }] }. */
function Columns({ items, height = 190, selected, onPick, every = 1, label }) {
  const [on, setOn] = useState(null);
  const total = (i) => i.parts.reduce((n, p) => n + Math.max(0, p.value), 0);
  const top = nice(Math.max(0, ...items.map(total)));
  const tip = items.findIndex((i) => i.key === on);
  const Tag = onPick ? "button" : "div";
  return <div className="bl-chart" style={{ "--h": `${height}px` }} role="group" aria-label={label} onMouseLeave={() => setOn(null)}>
    <div className="bl-axis" aria-hidden="true">{[1, 0.5, 0].map((f) => <span key={f} style={{ bottom: `${f * 100}%` }}>{f ? compact(top * f) : "0"}</span>)}</div>
    <div className="bl-plot">
      {[1, 0.5, 0].map((f) => <i key={f} className={`bl-grid${f ? "" : " base"}`} style={{ bottom: `${f * 100}%` }} />)}
      {items.map((item, n) => <Tag key={item.key} {...(onPick ? { type: "button", onClick: () => onPick(item.key), "aria-pressed": selected === item.key } : { tabIndex: 0, role: "img" })} aria-label={`${item.title}: ${fmtMoney(total(item))}`}
        className={`bl-col${selected && selected !== item.key ? " dim" : ""}${on === item.key ? " hover" : ""}`} onMouseEnter={() => setOn(item.key)} onFocus={() => setOn(item.key)} onBlur={() => setOn(null)}>
        <span className="bl-bar" style={{ height: `calc(var(--h) * ${(total(item) / top).toFixed(4)})` }}>{item.parts.filter((p) => p.value > 0).map((p) => <i key={p.name} style={{ flexGrow: p.value, background: p.color }} />)}</span>
        <small>{n % every === 0 || n === items.length - 1 && items.length < 14 ? item.label : ""}</small></Tag>)}
      {tip >= 0 && <div className="bl-tip" style={tip > items.length / 2 ? { right: `${(1 - tip / items.length) * 100}%` } : { left: `${((tip + 1) / items.length) * 100}%` }}>
        <b>{items[tip].title}</b><strong>{fmtMoney(total(items[tip]))}</strong>
        {items[tip].parts.length > 1 && items[tip].parts.map((p) => <span key={p.name}><i style={{ background: p.color }} />{p.name}<em>{fmtMoney(p.value)}</em></span>)}
        {items[tip].note && <small>{items[tip].note}</small>}</div>}
    </div>
  </div>;
}
const Legend = ({ items }) => <div className="bl-legend">{items.map(([name, color]) => <span key={name}><i style={{ background: color }} />{name}</span>)}</div>;
/** Um todo dividido em partes, com nome, valor e porcentagem de cada uma. */
function Split({ parts, empty }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (!total) return <p className="bl-none">{empty}</p>;
  const pct = (v) => { const x = (v / total) * 100; return x > 0 && x < 1 ? "<1%" : `${Math.round(x)}%`; };
  return <><div className="bl-split" aria-hidden="true">{parts.filter((p) => p.value > 0).map((p) => <i key={p.name} title={`${p.name}: ${fmtMoney(p.value)} (${pct(p.value)})`} style={{ flexGrow: p.value, background: p.color }} />)}</div>
    <ul className="bl-rows">{parts.map((p) => <li key={p.name}><i style={{ background: p.color }} /><span>{p.name}{p.hint && <small>{p.hint}</small>}</span><b>{fmtMoney(p.value)}</b><em>{pct(p.value)}</em></li>)}</ul></>;
}
/** Lista em ordem, com barra proporcional ao maior. */
function Ranked({ rows, onPick, empty, avatar }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="bl-none">{empty}</p>;
  return <ol className="bl-rank">{rows.map((r) => { const body = <>{avatar && <span className="bl-ava" aria-hidden="true">{initials(r.name)}</span>}<span className="bl-rank__t"><span>{r.name}</span><small>{r.hint}</small><i><u style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%` }} /></i></span><b>{fmtMoney(r.value)}</b></>;
    return <li key={r.key}>{onPick ? <button type="button" onClick={() => onPick(r.key)}>{body}</button> : <div>{body}</div>}</li>; })}</ol>;
}
const Card = ({ title, sub, right, className = "", children }) => <section className={`cc-card bl-card ${className}`}><header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>{right}</header>{children}</section>;
function Delta({ now, before, against }) {
  if (!before) return <span className="bl-delta flat">Nada entrou antes para comparar</span>;
  const p = ((now - before) / before) * 100; const flat = Math.abs(p) < 0.5;
  return <span className={`bl-delta ${flat ? "flat" : p > 0 ? "up" : "down"}`}>{flat ? "Igual" : `${p > 0 ? "▲" : "▼"} ${Math.abs(p).toLocaleString("pt-BR", { maximumFractionDigits: Math.abs(p) < 10 ? 1 : 0 })}%`} <em>{against}</em></span>;
}
const Tile = ({ label, value, hint, tone, onClick }) => { const body = <><small>{label}</small><strong className={tone || ""}>{value}</strong><span>{hint}</span></>; return onClick ? <button type="button" className="cc-card bl-tile" onClick={onClick}>{body}</button> : <div className="cc-card bl-tile">{body}</div>; };
const Method = ({ m }) => <span className="bl-method"><i style={{ background: METHOD_COLOR[m] || "var(--bl-other)" }} />{methodName(m)}</span>;
const Person = ({ name, email }) => <div className="bl-person"><span className="bl-ava" aria-hidden="true">{initials(name)}</span><div><b>{name}</b>{email && <small>{email}</small>}</div></div>;
const ruleText = (r) => (!r || r.kind === "none" ? "sem regra definida" : r.kind === "percent" ? `${(r.value / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% de cada venda` : `${fmtMoney(r.value)} por venda`);
const STATUS = { open: ["Aguardando", ""], claimed: ["Cliente avisou que pagou", "warn"], review: ["Conferir", "bad"] };

/* ---------- visão geral ---------- */
const C1 = "var(--bl-1)"; const C2 = "var(--bl-2)";
/** Total do mês dividido em duas partes: no Admin, o que fica com ele e o que é da DeltaTV; na DeltaTV, Admins e vendas diretas. */
const partsOf = (admin, r, own) => { const second = admin ? Math.min(r.share, r.in) : r.in - r.paid; return admin ? [{ name: own ? "Fica com você" : "Fica com o Admin", color: C1, value: r.in - second }, { name: "Parte da DeltaTV", color: C2, value: second }] : [{ name: "Pagamentos dos Admins", color: C1, value: r.paid }, { name: "Vendas diretas", color: C2, value: second }]; };

function Overview({ d, months, period, setPeriod, admin, own, openPayer, goTo }) {
  const t = d.totals; const inn = t.in; const against = `${d.previous.partial ? "contra os mesmos dias de" : "contra"} ${period.kind === "month" ? MONTHS[Number(d.previous.from.slice(5, 7)) - 1] : period.kind === "year" ? d.previous.from.slice(0, 4) : "período anterior"}`;
  const end = period.kind === "month" ? period.month : period.kind === "year" ? `${period.year}-12` : period.to.slice(0, 7); const now = todayBR().slice(0, 7); const stop = end > now ? now : shift(end, 12) > now ? now : end;
  const by = new Map((months || []).map((m) => [m.month, m])); const twelve = Array.from({ length: 12 }, (_, i) => shift(stop, i - 11));
  const bars = twelve.map((m) => { const r = by.get(m) || { in: 0, share: 0, paid: 0, count: 0, payers: 0 }; return { key: m, label: shortMonth(m), title: cap(monthName(m)), parts: partsOf(admin, r, own), note: r.count ? `${plural(r.count, "pagamento", "pagamentos")} de ${plural(r.payers, "conta", "contas")}` : "Nada entrou" }; });
  const legend = partsOf(admin, { in: 0, share: 0, paid: 0 }, own).map((p) => [p.name, p.color]);
  const a = d.account; const keep = inn.amount - a.share; const who = own ? "você" : "o Admin";
  return <div className="bl-stack">
    <section className="cc-card bl-hero">
      <div className="bl-hero__n"><small>{admin ? (own ? "Entrou da sua rede" : "Entrou da rede dele") : "Entrou na DeltaTV"} em {titleOf(period)}</small><strong>{fmtMoney(inn.amount)}</strong><Delta now={inn.amount} before={d.before.in.amount} against={against} />
        <p>{inn.count ? <>{plural(inn.count, "pagamento", "pagamentos")} de {plural(inn.payers, "conta", "contas")}. Em média, {fmtMoney(Math.round(inn.amount / inn.count))} cada.</> : "Nenhum pagamento confirmado neste período."}{inn.refunded > 0 && <> Foram devolvidos {fmtMoney(inn.refunded)}, que não contam no total.</>}</p></div>
      <div className="bl-hero__c"><div className="bl-hero__h"><b>Últimos 12 meses</b><Legend items={legend} /></div>{months ? <Columns items={bars} selected={period.kind === "month" ? period.month : null} onPick={(m) => setPeriod({ kind: "month", month: m })} label="Quanto entrou em cada mês. Toque num mês para abrir." /> : <div className="bl-skel" style={{ height: 215 }} />}</div>
    </section>
    <div className="bl-tiles">
      {admin ? <>
        <Tile label={`Fica com ${who}`} value={fmtMoney(keep)} hint="o que entrou menos a parte da DeltaTV" />
        <Tile label="Parte da DeltaTV" value={fmtMoney(a.share)} hint={`Regra: ${ruleText(a.rule)}`} />
        <Tile label="Pago à DeltaTV" value={fmtMoney(a.paid)} hint="Pix confirmados no período" onClick={() => goTo("statement", { flow: "out" })} />
        <Tile label={a.balance < 0 ? "Crédito com a DeltaTV" : "Falta pagar à DeltaTV"} value={fmtMoney(Math.abs(a.balance))} tone={a.balance > 0 ? "warn" : "ok"} hint="saldo de hoje, somando todos os meses" />
      </> : <>
        <Tile label="Veio dos Admins" value={fmtMoney(inn.fromAdmins)} hint="Pix pagos à DeltaTV" onClick={() => goTo("statement", { flow: "in", category: "admin_payment" })} />
        <Tile label="Vendas diretas" value={fmtMoney(inn.amount - inn.fromAdmins)} hint={inn.credits ? `inclui ${plural(inn.credits, "crédito vendido", "créditos vendidos")}` : "créditos, painéis, licenças e faturas"} />
        <Tile label="Admins ainda devem" value={fmtMoney(a.balance)} tone={a.balance > 0 ? "warn" : "ok"} hint="saldo de hoje, somando todos os meses" onClick={() => goTo("admins")} />
        <Tile label="Aguardando pagamento" value={fmtMoney(d.pending.amount)} hint={d.pending.count ? `${plural(d.pending.count, "cobrança aberta", "cobranças abertas")}${d.pending.check ? `, ${d.pending.check} para conferir` : ""}` : "nenhuma cobrança aberta agora"} onClick={() => goTo("statement")} />
      </>}
    </div>
    <div className="bl-grid two">
      <div className="bl-colstack">
      <Card title="Quem mais pagou" sub={cap(titleOf(period))} right={d.top.length > 0 && <button type="button" className="cc-link" onClick={() => goTo("payers")}>Ver todos</button>}><Ranked avatar onPick={openPayer} empty="Ninguém pagou neste período." rows={d.top.map((x) => ({ key: x.key, name: x.name, value: x.amount, hint: [plural(x.count, "pagamento", "pagamentos"), x.credits && plural(x.credits, "crédito", "créditos")].filter(Boolean).join(" · ") }))} /></Card>
      </div>
      <div className="bl-colstack">
      <Card title="O que compraram" sub="Do maior valor para o menor"><Ranked empty="Nada foi comprado neste período." onPick={(k) => goTo("statement", { flow: "in", category: k })} rows={d.categories.map((x) => ({ key: x.category, name: categoryName(x.category), value: x.amount, hint: [plural(x.count, "pagamento", "pagamentos"), x.credits && plural(x.credits, "crédito", "créditos")].filter(Boolean).join(" · ") }))} /></Card>
      <Card title="Como pagaram" sub="Meio de pagamento"><Split empty="Nenhum pagamento neste período." parts={d.methods.map((m) => ({ name: methodName(m.method), color: METHOD_COLOR[m.method] || "var(--bl-other)", value: m.amount, hint: plural(m.count, "pagamento", "pagamentos") }))} /></Card>
      </div>
    </div>
  </div>;
}

/* ---------- listas ---------- */
const flowOptions = (admin, own) => (admin ? [["in", own ? "Recebi da rede" : "Recebeu da rede"], ["out", own ? "Paguei à DeltaTV" : "Pagou à DeltaTV"], ["network", "Entre revendas"]] : [["in", "Recebido pela DeltaTV"], ["admins", "Recebido pelos Admins"], ["network", "Entre revendas"]]);
const Select = ({ label, value, onChange, all, options }) => <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}><option value="">{all}</option>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
function Search({ value, onChange, placeholder }) {
  const [text, setText] = useState(value || ""); const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return undefined; } const t = setTimeout(() => onChange(text.trim()), 350); return () => clearTimeout(t); }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input type="search" aria-label="Buscar" placeholder={placeholder} maxLength={80} value={text} onChange={(e) => setText(e.target.value)} />;
}

/* ---------- extrato ---------- */
const months = (n) => plural(n, "mês", "meses"); const credits = (n) => plural(Math.abs(n), "crédito", "créditos");
/** O que aconteceu, em uma frase: "Loja X [renovou o painel por 1 mês]". */
function action(x) {
  const d = x.description || "";
  switch (x.category) {
    case "credits": return `comprou ${credits(x.credits)}`;
    case "panel": return `renovou o painel por ${months(x.quantity)}`;
    case "admin_payment": return "pagou a DeltaTV";
    case "plan": return `pagou: ${d.charAt(0).toLowerCase()}${d.slice(1)}`;
    case "manual": return `comprou: ${d}`;
    case "invoice": return `pagou a ${d.toLowerCase()}`;
    case "one_off": return "pagou uma cobrança avulsa";
    case "white_label": return `pagou o ${d.replace(/^App/, "app")}`;
    case "license": case "stock": return `comprou ${d.toLowerCase()}`;
    case "renew": return `renovou o painel de ${x.toName} por ${months(x.quantity)}`;
    case "transfer": return `repassou ${credits(x.credits)} para ${x.toName}`;
    case "adjust": return x.credits > 0 ? `adicionou ${credits(x.credits)} para ${x.toName}` : `retirou ${credits(x.credits)} de ${x.toName}`;
    default: return d.toLowerCase();
  }
}
const dayTitle = (d) => { const t = todayBR(); const y = new Date(Date.parse(t) - 86_400_000).toISOString().slice(0, 10); const long = new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }); return d === t ? `Hoje, ${long.split(", ")[1]}` : d === y ? `Ontem, ${long.split(", ")[1]}` : cap(long); };
const hour = (v) => new Date(v).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function Line({ x, own, admin, person, open }) {
  const money = x.kind === "money"; const back = x.status === "refunded"; const mine = own && x.flow === "in"; const paidOut = admin && x.flow === "out" && !person;
  const tone = !money || back ? "" : person ? (x.toKey === person ? "in" : "out") : x.flow === "in" ? "in" : paidOut ? "out" : "";
  const sign = tone === "out" ? "−" : "+"; const to = mine ? "você" : x.toName; const who = own && x.flow === "out" ? "Você" : x.fromName;
  const facts = [["Data e hora", fmtDateTime(x.at)], ["Quem fez", [x.fromName, x.fromEmail].filter(Boolean).join(" · ")], [money ? "Quem recebeu" : "Para quem", `${x.toName}${x.toLayer === "admin" ? " (Admin da rede)" : x.toLayer === "reseller" && money ? " (revenda que vendeu)" : ""}`],
    money && ["Valor", fmtMoney(x.amountCents)], money && x.credits > 0 && ["Preço de cada crédito", fmtMoney(Math.round(x.amountCents / x.credits))], x.until && ["Painel válido até", fmtDate(x.until)], !money && x.credits !== 0 && ["Créditos", String(x.credits)], x.category === "renew" && x.credits === 0 && ["Créditos", "Não gastou (conta própria)"],
    x.method && ["Meio de pagamento", methodName(x.method)], money && ["Confirmado por", x.confirmedBy || (x.method === "manual" ? "Lançado à mão" : "Confirmação automática")], x.description && x.category === "adjust" && ["Motivo", x.description], x.category === "admin_payment" && x.description && ["Observação", x.description], x.reference && ["Número", x.reference], ["Rede", x.network || "DeltaTV"]].filter(Boolean);
  const name = x.fromKey && x.fromKey !== person ? <button type="button" className="bl-namebtn" onClick={(e) => { e.preventDefault(); open(x.fromKey); }}>{who}</button> : <b>{who}</b>;
  return <li><details className={`bx-line ${tone}${back ? " back" : ""}`}><summary>
    <span className="bl-ava" aria-hidden="true">{initials(x.fromName)}</span>
    <span className="bx-what"><span>{name} {action(x)}</span><small>{hour(x.at)}{x.method && <> · {methodName(x.method)}</>}{!money && (x.category === "adjust" ? " · ajuste de saldo" : " · com créditos")}{!admin && x.network && <> · {/^rede/i.test(x.network) ? x.network : `rede ${x.network}`}</>}{x.until && <> · válido até {fmtDate(x.until)}</>}</small></span>
    <span className="bx-value">{money ? <><b>{back ? "" : `${sign} `}{fmtMoney(x.amountCents)}</b><small>{back ? "devolvido" : <>para {x.toKey?.startsWith("p:") && x.toKey !== person ? <button type="button" className="bl-namebtn" onClick={(e) => { e.preventDefault(); open(x.toKey); }}>{to}</button> : to}</>}</small></> : <><b>{x.credits === 0 ? "sem custo" : credits(x.credits)}</b><small>{x.category === "renew" ? `do saldo de ${x.fromName}` : x.category === "transfer" ? `saiu de ${x.fromName}` : x.credits > 0 ? "entrou no saldo" : "saiu do saldo"}</small></>}</span>
  </summary><dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></details></li>;
}

function Statement({ base, scope, range, preset, admin, own, title }) {
  const [f, setF] = useState({ kind: "", flow: "", category: "", method: "", status: "", person: "", q: "", ...preset }); const [page, setPage] = useState(1);
  const [state, setState] = useState({ rows: [], days: {}, head: null, loading: true, error: "" }); const [again, setAgain] = useState(0); const seq = useRef(0); const [more, setMore] = useState(false);
  const change = (c) => { setPage(1); setF((v) => ({ ...v, ...c })); }; const key = JSON.stringify(f);
  useEffect(() => {
    const n = ++seq.current; setState((s) => ({ ...s, loading: true, error: "" }));
    api(`${base}/statement`, { query: { ...scope, ...range, ...f, page, pageSize: 40 } }).then((d) => { if (n === seq.current) setState((s) => ({ rows: page === 1 ? d.data : [...s.rows, ...d.data.filter((x) => !s.rows.some((y) => y.id === x.id))], days: page === 1 ? d.days : { ...s.days, ...d.days }, head: page === 1 ? d : { ...s.head, meta: d.meta }, loading: false, error: "" })); })
      .catch((e) => { if (n === seq.current) setState((s) => ({ ...s, loading: false, error: e.message })); });
  }, [key, page, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const { rows, days, head } = state; const t = head?.totals; const groups = []; for (const x of rows) { if (groups.at(-1)?.day !== x.day) groups.push({ day: x.day, items: [] }); groups.at(-1).items.push(x); }
  const open = (person) => { change({ person, flow: "", category: "", q: "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }; const wait = head?.pending; const active = [f.category, f.method, f.status, f.kind].filter(Boolean).length;
  const sums = !t ? [] : f.person ? [["Pagou", t.personPaid], ["Recebeu", t.personGot]] : admin ? [[own ? "Entrou para você" : "Entrou para o Admin", t.in, "in"], [own ? "Você pagou à DeltaTV" : "Pagou à DeltaTV", t.out, "out"], ["Entre revendas", t.network]] : [["Entrou na DeltaTV", t.in, "in"], ["Entrou para os Admins", t.admins], ["Entre revendas", t.network]];
  return <section className="bx">
    <div className="bx-tools"><Search key={f.person} value={f.q} onChange={(q) => change({ q })} placeholder="Buscar revenda, e-mail ou número" />
      <Select label="Quem recebeu" all="Todo o movimento" value={f.flow} onChange={(flow) => change({ flow })} options={flowOptions(admin, own)} /><button type="button" className="btn" aria-expanded={more} onClick={() => setMore((v) => !v)}>Filtros{active ? ` (${active})` : ""}</button></div>
    {more && <div className="bx-tools"><Select label="Dinheiro ou créditos" all="Dinheiro e créditos" value={f.kind} onChange={(kind) => change({ kind })} options={[["money", "Só dinheiro"], ["credit", "Só créditos"]]} /><Select label="O que foi" all="Tudo" value={f.category} onChange={(category) => change({ category })} options={[...Object.entries(CATEGORY), ["renew", "Renovação com créditos"], ["transfer", "Repasse de créditos"], ["adjust", "Ajuste de créditos"]]} />
      <Select label="Meio de pagamento" all="Todos os meios" value={f.method} onChange={(method) => change({ method })} options={Object.entries(METHOD).slice(0, 4)} /><Select label="Situação" all="Pagos e devolvidos" value={f.status} onChange={(status) => change({ status })} options={[["paid", "Só pagos"], ["refunded", "Só devolvidos"]]} /></div>}
    {f.person && <div className="bx-person"><Person name={head?.person?.name || "…"} email="Tudo que esta conta pagou e recebeu" /><button type="button" className="btn sm" onClick={() => change({ person: "" })}>Voltar ao extrato completo</button></div>}
    <div className="bx-sums" aria-live="polite"><p>{cap(title)}</p>{sums.map(([l, v, tone]) => <div key={l}><small>{l}</small><b className={v ? tone || "" : ""}>{fmtMoney(v)}</b></div>)}</div>
    {wait?.count > 0 && <details className="bx-wait"><summary><b>{plural(wait.count, "pagamento aguardando", "pagamentos aguardando")}</b><span>{fmtMoney(wait.amount + wait.reviewAmount)}{wait.check > 0 && ` · ${wait.check} para conferir`}</span></summary><ul>{wait.items.map((x) => <li key={x.source + x.id}><span><b>{x.payer}</b> {x.description}<small>{methodName(x.method)} · {fmtDateTime(x.at)}</small></span><span className={`cc-pill ${STATUS[x.status][1]}`}>{STATUS[x.status][0]}</span><b>{fmtMoney(x.amountCents)}</b></li>)}</ul></details>}
    {state.error && <LoadError error={state.error} onRetry={() => setAgain((n) => n + 1)} />}
    {groups.map((g) => <div key={g.day} className={`bx-day${state.loading && page === 1 ? " bl-busy" : ""}`}><header><h3>{dayTitle(g.day)}</h3><span>{days[g.day]?.count ? `${plural(days[g.day].count, "pagamento", "pagamentos")} · ${fmtMoney(days[g.day].amount)}` : "só créditos"}</span></header><ul>{g.items.map((x) => <Line key={x.id} x={x} own={own} admin={admin} person={f.person} open={open} />)}</ul></div>)}
    {!rows.length && (state.loading ? <div className="bl-skel" style={{ height: 320 }} /> : !state.error && <p className="bl-none">Nada aconteceu neste período{f.q || active || f.flow || f.person ? " com esses filtros" : ""}.</p>)}
    {head && rows.length < head.meta.total && <button type="button" className="btn bx-more" disabled={state.loading} onClick={() => setPage((n) => n + 1)}>{state.loading ? "Carregando…" : `Mostrar mais (${(head.meta.total - rows.length).toLocaleString("pt-BR")})`}</button>}
  </section>;
}
function Payers({ base, scope, range, admin, own, openPayer }) {
  const list = useList(`${base}/payers`, { ...scope, ...range, flow: "in", q: "", pageSize: 25 });
  return <><div className="toolbar"><Search value="" onChange={(q) => list.filter({ q })} placeholder="Buscar por nome ou e-mail" /><Select label="Quem recebeu" all="Todo o movimento" value={list.params.flow} onChange={(flow) => list.filter({ flow })} options={flowOptions(admin, own)} /></div>
    <Table><thead><tr><th>Quem pagou</th><th>O que comprou</th><th>Como pagou</th><th className="bl-money">Pagamentos</th><th className="bl-money">Créditos</th><th>Último</th><th className="bl-money">Total</th><th /></tr></thead>
      <tbody>{list.data.map((r) => <tr key={r.key}><td><Person name={r.name} email={r.email} /></td><td>{r.categories.map(categoryName).join(", ")}</td><td>{r.methods.map((m) => <div key={m}><Method m={m} /></div>)}</td><td className="bl-money">{r.count}</td><td className="bl-money">{r.credits || "—"}</td><td>{fmtDate(r.lastAt)}</td><td className="bl-money"><b>{fmtMoney(r.amount)}</b></td>
        <td className="actions"><button type="button" className="btn sm" onClick={() => openPayer(r.key)}>Ver extrato</button></td></tr>)}</tbody></Table><Empty loading={list.loading} error={list.error} count={list.data.length} /><Pager meta={list.meta} onPage={list.setPage} /></>;
}
function Credits({ base, scope, range, admin }) {
  const list = useList(`${base}/credits`, { ...scope, ...range, q: "", pageSize: 25 });
  return <><p className="muted">Quantos créditos cada conta comprou, quanto pagou por eles e o que fez com eles no período. O saldo é o de hoje.</p><div className="toolbar"><Search value="" onChange={(q) => list.filter({ q })} placeholder="Buscar conta por nome ou e-mail" /></div>
    <Table><thead><tr><th>Conta</th><th className="bl-money">Comprou</th><th className="bl-money">Pagou</th><th className="bl-money">Entraram</th><th className="bl-money">Repassou</th><th className="bl-money">Usou em renovações</th><th className="bl-money">Ajustes</th><th className="bl-money">Saldo hoje</th></tr></thead>
      <tbody>{list.data.map((r) => <tr key={r.id}><td><Person name={r.name} email={[r.deleted && "Conta excluída", r.upline ? `abaixo de ${r.upline}` : !admin && (r.network ? `rede: ${r.network}` : "rede: DeltaTV")].filter(Boolean).join(" · ") || r.email} /></td><td className="bl-money">{r.bought || "—"}</td><td className="bl-money"><b>{r.boughtCents ? fmtMoney(r.boughtCents) : "—"}</b></td><td className="bl-money">{r.received || "—"}</td><td className="bl-money">{r.passed || "—"}</td><td className="bl-money">{r.used || "—"}</td><td className="bl-money">{r.adjusted ? `${r.adjusted > 0 ? "+" : ""}${r.adjusted}` : "—"}</td><td className="bl-money"><b>{r.balance}</b></td></tr>)}</tbody></Table>
    <Empty loading={list.loading} error={list.error} count={list.data.length} /><Pager meta={list.meta} onPage={list.setPage} /></>;
}
function Months({ rows, admin, own, open }) {
  if (!rows) return <div className="bl-skel" style={{ height: 260 }} />;
  const now = todayBR().slice(0, 7); const M = (v) => <td className="bl-money">{v ? fmtMoney(v) : "—"}</td>;
  return <><p className="muted">{admin ? "Cada mês com o que entrou, a parte da DeltaTV, o que foi pago e quanto ficou faltando no fim dele." : "Cada mês com o que a DeltaTV recebeu e, à parte, o que os Admins receberam das redes deles."} O histórico fica guardado mesmo se uma conta for excluída.</p>
    <Table><thead><tr><th>Mês</th><th className="bl-money">{admin ? "Entrou da rede" : "Entrou na DeltaTV"}</th><th className="bl-money">Pagamentos</th>{!admin && <th className="bl-money">Dos Admins</th>}{!admin && <th className="bl-money">Vendas diretas</th>}{!admin && <th className="bl-money">Admins receberam</th>}<th className="bl-money">Parte da DeltaTV</th>{admin && <th className="bl-money">{own ? "Fica com você" : "Fica com o Admin"}</th>}{admin && <th className="bl-money">Pago à DeltaTV</th>}<th className="bl-money">Saldo no fim do mês</th><th /></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.month}><td><b>{cap(monthName(r.month))}</b>{r.month === now && <div className="muted">em andamento</div>}{r.refunded > 0 && <div className="muted">{fmtMoney(r.refunded)} devolvidos</div>}</td><td className="bl-money"><b>{fmtMoney(r.in)}</b></td><td className="bl-money">{r.count || "—"}{r.payers > 0 && <div className="muted">{plural(r.payers, "conta", "contas")}</div>}</td>
        {!admin && M(r.paid)}{!admin && M(r.in - r.paid)}{!admin && M(r.admins)}{M(r.share)}{admin && M(r.in - r.share)}{admin && M(r.paid)}<td className="bl-money">{r.balance < 0 ? `${fmtMoney(-r.balance)} de crédito` : fmtMoney(r.balance)}</td><td className="actions"><button type="button" className="btn sm" onClick={() => open(r.month)}>Abrir mês</button></td></tr>)}</tbody></Table></>;
}
function Admins({ range, see }) {
  const load = useLoad(() => api("/admin/balance/admins", { query: range }), [range.from, range.to]); const rows = load.data?.data ?? []; const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  return <>{load.error && <LoadError error={load.error} onRetry={load.reload} />}<Table><thead><tr><th>Admin</th><th className="bl-money">Recebeu da rede</th><th className="bl-money">Contas que pagaram</th><th>Regra atual</th><th className="bl-money">Parte da DeltaTV</th><th className="bl-money">Pagou à DeltaTV</th><th className="bl-money">Saldo hoje</th><th /></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id}><td><Person name={r.name} email={r.email} /></td><td className="bl-money"><b>{fmtMoney(r.received)}</b><div className="muted">{plural(r.count, "pagamento", "pagamentos")}</div></td><td className="bl-money">{r.payers || "—"}</td><td>{ruleText(r.rule)}</td><td className="bl-money">{fmtMoney(r.share)}</td><td className="bl-money">{fmtMoney(r.paid)}</td><td className="bl-money">{r.balance < 0 ? `${fmtMoney(-r.balance)} de crédito` : <span className={r.balance > 0 ? "bl-due" : ""}>{fmtMoney(r.balance)}</span>}</td>
      <td className="actions"><button type="button" className="btn sm" onClick={() => see(r.id)}>Ver balanço</button></td></tr>)}</tbody></Table>
    <Empty loading={!load.data && !load.error} count={rows.length} />{rows.length > 1 && <p className="muted">No período: recebido {fmtMoney(sum("received"))}, parte da DeltaTV {fmtMoney(sum("share"))}, pago {fmtMoney(sum("paid"))}.</p>}</>;
}
/* ---------- planilha ---------- */
const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = `'${s}`; return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCsv(rows) {
  const head = ["Data", "Quem fez", "O que fez", "Para quem", "Valor (R$)", "Créditos", "Meio de pagamento", "Situação", "Rede", "E-mail", "Número", "Confirmado por"];
  const lines = rows.map((x) => [new Date(x.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }).replace(",", ""), x.fromName, action(x), x.toName, x.kind === "money" ? (x.amountCents / 100).toFixed(2).replace(".", ",") : "", x.credits || "", x.method ? methodName(x.method) : "Créditos", x.status === "refunded" ? "Devolvido" : "Pago", x.network || "DeltaTV", x.fromEmail, x.reference, x.confirmedBy]);
  return "\uFEFF" + [head, ...lines].map((l) => l.map(cell).join(";")).join("\r\n");
}

/* ---------- tela ---------- */
function Balance({ superadmin }) {
  const base = superadmin ? "/admin/balance" : "/admin/workspace/balance";
  const [viewed, setViewed] = useState(""); const admin = !superadmin || Boolean(viewed); const own = !superadmin;
  const scope = useMemo(() => (viewed ? { adminId: viewed } : {}), [viewed]);
  const [period, setPeriod] = useState(() => ({ kind: "month", month: todayBR().slice(0, 7) })); const range = rangeOf(period);
  const [tab, setTab] = useState({ id: "statement", preset: {} }); const [busy, setBusy] = useState(false);
  const people = useLoad(() => (superadmin ? api("/admin/balance/admins", { query: rangeOf({ kind: "month", month: todayBR().slice(0, 7) }) }) : Promise.resolve(null)), [superadmin]);
  // Cada resposta leva de quem é e de qual período: ao trocar de Admin, os números do anterior nunca aparecem com o nome do novo.
  const data = useLoad(async () => ({ viewed, period, d: await api(`${base}/overview`, { query: { ...scope, ...range } }) }), [base, viewed, range.from, range.to]);
  const months = useLoad(async () => ({ viewed, rows: (await api(`${base}/months`, { query: scope })).data }), [base, viewed]); const monthRows = months.data?.viewed === viewed ? months.data.rows : null;
  const kept = useRef(null); if (data.data) kept.current = data.data; const shown = kept.current?.viewed === viewed ? kept.current : null; // troca de mês sem a tela piscar
  const run = useAction(); const goTo = (id, preset = {}) => { setTab({ id, preset }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const see = (id) => { setViewed(id); setTab({ id: "statement", preset: {} }); };
  const exportCsv = async () => {
    setBusy(true);
    await run(async () => {
      const r = await api(`${base}/export`, { query: { ...scope, ...range } });
      const url = URL.createObjectURL(new Blob([toCsv(r.data)], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = `balanco-${range.from}-a-${range.to}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
      if (r.truncated) throw new Error(`A planilha traz os ${r.data.length} lançamentos mais recentes de ${r.total}. Escolha um período menor para baixar todos.`);
    }, "Planilha baixada.");
    setBusy(false);
  };
  const tabs = [["statement", "Extrato"], ["home", "Resumo"], ["payers", "Quem pagou"], ["credits", "Créditos"], ...(superadmin && !viewed ? [["admins", "Admins"]] : []), ["months", "Mês a mês"]];
  const key = `${viewed}|${range.from}|${range.to}|${JSON.stringify(tab.preset)}`; const props = { base, scope, range, admin, own, openPayer: (person) => goTo("statement", { person }) };
  return <div className="bl">
    <div className="page-head bl-head"><div><h2>Balanço financeiro</h2><p className="muted">{own ? "Quem pagou, o que comprou e para quem foi o dinheiro, na sua rede inteira." : viewed ? "É exatamente a tela que este Admin vê." : "Quem pagou, o que comprou e para quem foi o dinheiro, em todas as redes."}</p></div>
      <button type="button" className="btn" disabled={busy} onClick={exportCsv}>{busy ? "Gerando…" : "Baixar planilha"}</button></div>
    <div className="bl-bar-top"><PeriodPicker value={period} onChange={setPeriod} />{superadmin && <label className="bl-who">Ver <select value={viewed} onChange={(e) => see(e.target.value)}><option value="">DeltaTV (geral)</option>{(people.data?.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}</div>
    <div className="tabs" role="tablist" aria-label="Partes do balanço">{tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab.id === k} className={`tab ${tab.id === k ? "active" : ""}`} onClick={() => setTab({ id: k, preset: {} })}>{l}</button>)}</div>
    {tab.id === "home" && <>{data.error && <LoadError error={data.error} onRetry={data.reload} />}{shown ? <div className={data.data ? "" : "bl-busy"}><Overview d={shown.d} period={shown.period} months={monthRows} setPeriod={setPeriod} admin={admin} own={own} openPayer={(person) => goTo("statement", { person })} goTo={goTo} /></div> : !data.error && <div className="bl-stack" aria-label="Carregando"><div className="bl-skel" style={{ height: 270 }} /><div className="bl-skel" style={{ height: 110 }} /><div className="bl-skel" style={{ height: 260 }} /></div>}</>}
    {tab.id === "statement" && <Statement key={key} preset={tab.preset} title={titleOf(period)} {...props} />}{tab.id === "payers" && <Payers key={key} {...props} />}{tab.id === "credits" && <Credits key={key} {...props} />}{tab.id === "admins" && <Admins range={range} see={see} />}
    {tab.id === "months" && (months.error ? <LoadError error={months.error} onRetry={months.reload} /> : <Months rows={monthRows} admin={admin} own={own} open={(m) => { setPeriod({ kind: "month", month: m }); goTo("statement"); }} />)}
  </div>;
}
export default function SuperadminBalance() { return <Balance superadmin />; }
export function AdminBalance() { return <Balance superadmin={false} />; }
