/** Revenda Pro — contas em árvore: tamanho da rede, degraus, clientes, TVs, créditos e movimento de cada revenda. */
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Empty, LoadError, Pager, Table, fmtDate, useDebounced, useList, useLoad } from "../ui.jsx";
import { AccountIcon, Chip, LEVEL_ICON, LEVEL_NAME, State, brl } from "./RevendaProShared.jsx";
import { Icon } from "./RevendaProIcons.jsx";

const n = (value, one, many) => `${Number(value).toLocaleString("pt-BR")} ${Number(value) === 1 ? one : many}`;
const num = (value) => Number(value).toLocaleString("pt-BR");
const STATES = [["", "Todas as situações"], ["active", "Ativas"], ["trial", "Em teste"], ["expiring", "Vencem em 7 dias"], ["late", "Vencidas"], ["blocked", "Bloqueadas"]];
const SORTS = [["network", "Maior rede"], ["recent", "Mais novas"], ["expiry", "Vence antes"], ["devices", "Mais TVs"], ["credits", "Mais créditos"], ["name", "Nome"]];

function due(a) {
  if (a.houseAccount) return "Sem vencimento";
  const days = Math.ceil((new Date(a.endsAt) - Date.now()) / 86_400_000);
  if (days <= 0) return `Venceu em ${fmtDate(a.endsAt)}`;
  return `Vence em ${n(days, "dia", "dias")} · ${fmtDate(a.endsAt)}`;
}

/** Linha pequena com ícone na frente. */
const Line = ({ icon, warn, children }) => <small className={warn ? "is-warn" : ""}><Icon name={icon} /><span>{children}</span></small>;

/** Uma conta e, quando aberta, quem está logo abaixo dela (carrega só ao abrir). */
function Node({ a, depth, base, isSuper, stamp, onOpen, inAccount }) {
  const [open, setOpen] = useState(false);
  const net = a.network;
  const has = net.resellers > 0;
  const extra = [a.parentName && depth === 0 && !inAccount && `abaixo de ${a.parentName}`, isSuper && depth === 0 && !inAccount && a.networkName !== "DeltaTV" && `rede de ${a.networkName}`, a.houseAccount && "minha conta",
    a.role !== "master" && "criação de revendas bloqueada", a.customPriceCents != null && `crédito combinado ${brl(a.customPriceCents)}`, a.customPriceTiers && "faixas combinadas", a.customFeeCents != null && `mensalidade ${brl(a.customFeeCents)}`].filter(Boolean);
  return (
    <>
      <div className={`rp-node ${depth ? "is-child" : ""}`} style={{ "--depth": Math.min(depth, 6) }}>
        <div className="rp-node-who">
          {has
            ? <button type="button" className={`rp-node-toggle ${open ? "is-open" : ""}`} aria-expanded={open} aria-label={open ? `Fechar a rede de ${a.name}` : `Ver quem está abaixo de ${a.name}`} onClick={() => setOpen(!open)}><Icon name="chevron-right" /></button>
            : <span className="rp-node-dot" aria-hidden="true" />}
          <AccountIcon account={a} base={base} />
          <div>
            <button type="button" className="rp-node-name" onClick={() => onOpen(a.id)}>{a.name}</button>
            <Line icon={LEVEL_ICON[a.level]}>{LEVEL_NAME[a.level]}</Line>
            <small className="rp-node-mail" title={a.email}><Icon name="mail" /><span>{a.email}</span></small>
            {extra.length > 0 && <Line icon="tag">{extra.join(" · ")}</Line>}
          </div>
        </div>
        <div data-label="Situação"><State account={a} /><Line icon="calendar">{due(a)}</Line></div>
        <div data-label="Rede abaixo">
          {has ? <><b><Icon name="users" />{n(net.resellers, "revenda", "revendas")}</b><Line icon="layers">{n(net.depth, "degrau", "degraus")} ({net.levels.map((l) => `${l.depth}º:\u00a0${num(l.total)}`).join(" · ")})</Line>
            {net.levels.some((l) => l.late) && <Line icon="circle-alert" warn>{n(net.levels.reduce((sum, l) => sum + l.late, 0), "vencida", "vencidas")}</Line>}</>
            : <span className="muted">Sem revendas</span>}
        </div>
        <div data-label="Clientes e TVs">
          <b><Icon name="user" />{a.clientLimit != null ? `${num(a.clients)} de ${a.clientLimit} clientes` : n(a.clients, "cliente", "clientes")}</b><Line icon="tv">{n(a.devices, "TV", "TVs")}</Line>
          {has && <Line icon="network">Rede: {n(net.clients, "cliente", "clientes")}, {n(net.devices, "TV", "TVs")}{net.online > 0 && ` (${num(net.online)} online)`}</Line>}
        </div>
        <div data-label="Créditos">
          <b><Icon name="coins" />{n(a.credits, "crédito", "créditos")}</b>
          {has && <Line icon="network">Rede: {num(net.credits)}</Line>}
          {a.priceCents != null && <Line icon="tag">Paga {brl(a.priceCents)}{a.sellCents != null && ` · vende ${brl(a.sellCents)}`}</Line>}
        </div>
        <div data-label="Este mês">
          {a.month.bought || a.month.sold ? <>
            {a.month.bought > 0 && <Line icon="arrow-down-left">Comprou <b>{num(a.month.bought)}</b> ({brl(a.month.boughtCents)})</Line>}
            {a.month.sold > 0 && <Line icon="arrow-up-right">Vendeu <b>{num(a.month.sold)}</b> ({brl(a.month.soldCents)})</Line>}
          </> : <span className="muted">—</span>}
        </div>
        <div className="rp-node-act"><button type="button" className="btn" onClick={() => onOpen(a.id)}><Icon name="settings" />Gerenciar</button></div>
      </div>
      {open && <Children parent={a.id} depth={depth + 1} base={base} isSuper={isSuper} stamp={stamp} onOpen={onOpen} />}
    </>
  );
}

function Children({ parent, depth, stamp, base, ...props }) {
  const [size, setSize] = useState(50);
  const load = useLoad(() => api(`${base}/accounts`, { query: { parent, sort: "network", pageSize: size } }), [base, parent, size, stamp]);
  const style = { "--depth": Math.min(depth, 6) };
  if (load.error) return <div className="rp-node-note" style={style}><LoadError error={load.error} onRetry={load.reload} /></div>;
  if (!load.data) return <p className="rp-node-note muted" style={style}>Carregando…</p>;
  const left = load.data.meta.total - load.data.data.length;
  return <>
    {load.data.data.map((a) => <Node key={a.id} a={a} depth={depth} base={base} stamp={stamp} {...props} />)}
    {left > 0 && size < 100 && <div className="rp-node-note" style={style}><button type="button" className="btn" onClick={() => setSize(100)}>Mostrar mais</button></div>}
    {left > 0 && size >= 100 && <p className="rp-node-note muted" style={style}>Mostrando as 100 maiores. Para achar outra, use a busca por nome.</p>}
  </>;
}

const Head = () => <div className="rp-node-head" aria-hidden="true">{[["briefcase", "Conta"], ["shield-check", "Situação"], ["network", "Rede abaixo"], ["tv", "Clientes e TVs"], ["coins", "Créditos"], ["trending-up", "Este mês"]].map(([icon, label]) => <span key={label}><Icon name={icon} />{label}</span>)}<span /></div>;

/** Quem está abaixo de uma conta (usado na ficha). */
export const Below = ({ parent, ...props }) => <div className="card rp-tree"><Head /><Children parent={parent} depth={0} inAccount {...props} /></div>;

/** A rede de uma conta, degrau por degrau. */
export function Levels({ network }) {
  if (!network.resellers) return <p className="muted">Nenhuma revenda abaixo desta conta.</p>;
  const sum = (key) => network.levels.reduce((total, l) => total + l[key], 0);
  const cells = (l) => [l.total, l.active, l.trial, l.late, l.blocked, l.clients, l.devices, l.online, l.credits].map((v, i) => <td key={i}>{v ? num(v) : <span className="muted">0</span>}</td>);
  const keys = ["total", "active", "trial", "late", "blocked", "clients", "devices", "online", "credits"];
  return (
    <Table>
      <thead><tr><th>Degrau</th><th>Revendas</th><th>Ativas</th><th>Em teste</th><th>Vencidas</th><th>Bloqueadas</th><th>Clientes</th><th>TVs</th><th>Online</th><th>Créditos</th></tr></thead>
      <tbody>
        {network.levels.map((l) => <tr key={l.depth}><td><span className="rp-step"><Icon name={LEVEL_ICON[Math.min(l.depth, 2)]} /><b>{l.depth}º degrau</b></span></td>{cells(l)}</tr>)}
        {network.levels.length > 1 && <tr className="rp-total"><td><span className="rp-step"><Icon name="network" /><b>Rede toda</b></span></td>{cells(Object.fromEntries(keys.map((k) => [k, sum(k)])))}</tr>}
      </tbody>
    </Table>
  );
}

function Summary({ data: s, state, onState }) {
  const cell = (icon, tone, label, value, hint, key) => {
    const inside = <><span><Chip icon={icon} tone={tone} />{label}</span><b>{num(value)}</b><small>{hint || "\u00a0"}</small></>;
    return key ? <button type="button" key={label} className={state === key ? "is-on" : ""} aria-pressed={state === key} title="Mostrar só estas" onClick={() => onState(state === key ? "" : key)}>{inside}</button> : <div key={label}>{inside}</div>;
  };
  return (
    <div className="card rp-sum">
      {cell("network", "", "Revendas", s.total, `${n(s.masters, "Master", "Masters")} no topo · até ${n(s.depth, "degrau", "degraus")}`)}
      {cell("circle-check", "ok", "Ativas", s.active, "painel em dia", "active")}
      {cell("hourglass", "info", "Em teste", s.trial, "teste grátis", "trial")}
      {cell("calendar", "warn", "Vencem em 7 dias", s.expiring, "hora de cobrar", "expiring")}
      {cell("circle-alert", "bad", "Vencidas", s.late, s.blocked ? `e ${n(s.blocked, "bloqueada", "bloqueadas")}` : "carência ou desativadas", "late")}
      {cell("users", "", "Clientes", s.clients, "de todas as revendas")}
      {cell("tv", "", "TVs", s.devices, `${num(s.online)} online agora`)}
      {cell("coins", "", "Créditos na rede", s.credits, "saldo de todas as contas")}
    </div>
  );
}

export function Accounts({ base, isSuper, visible, onOpen, renderNew }) {
  const list = useList(`${base}/accounts`, { parent: "top", sort: "network" });
  const { filter, reload } = list;
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [state, setState] = useState("");
  const [sort, setSort] = useState("network");
  const [all, setAll] = useState(false);
  const [network, setNetwork] = useState("");
  const [creating, setCreating] = useState(false);
  const [stamp, setStamp] = useState(0);
  const dq = useDebounced(q);
  const searching = Boolean(dq || state || role); // busca e filtros olham todos os degraus, não só o topo
  const summary = useLoad(() => api(`${base}/summary`, { query: { network: network || undefined } }), [base, network, stamp]);
  const networks = useLoad(() => (isSuper ? api(`${base}/networks`) : Promise.resolve({ data: [] })), [base, isSuper]);
  useEffect(() => { filter({ q: dq || undefined, role: role || undefined, state: state || undefined, sort, parent: all || searching ? undefined : "top", network: network || undefined }); }, [dq, role, state, sort, all, searching, network]); // eslint-disable-line react-hooks/exhaustive-deps
  // Voltou da ficha de uma conta: atualiza os números sem fechar o que estava aberto.
  const [seen, setSeen] = useState(visible);
  useEffect(() => { if (visible && !seen) { reload(); setStamp((x) => x + 1); } setSeen(visible); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div hidden={!visible}>
      {summary.data && <Summary data={summary.data} state={state} onState={setState} />}
      <div className="toolbar rp-toolbar">
        <label className="rp-search"><Icon name="search" /><input placeholder="Buscar por nome, e-mail ou WhatsApp" aria-label="Buscar conta" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="Mostrar" value={all ? "all" : ""} onChange={(e) => setAll(e.target.value === "all")}>
          <option value="">Redes (do topo para baixo)</option>
          <option value="all">Todas as contas</option>
        </select>
        <select aria-label="Situação" value={state} onChange={(e) => setState(e.target.value)}>{STATES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        <select aria-label="Tipo de conta" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Todos os tipos</option>
          <option value="master">Podem criar revendas</option>
          <option value="reseller">Criação bloqueada</option>
        </select>
        <select aria-label="Ordenar por" value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
        {isSuper && networks.data?.data.length > 1 && <select aria-label="Rede de qual admin" value={network} onChange={(e) => setNetwork(e.target.value)}>
          <option value="">Redes de todos os admins</option>
          {networks.data.data.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>}
        <button type="button" className="btn primary" onClick={() => setCreating(true)}><Icon name="user-plus" />Criar Master</button>
      </div>
      <p className="muted rp-tip">
        {searching ? "Mostrando contas de todos os degraus." : all ? "Todas as contas, de qualquer degrau." : "Toque na seta para ver quem está abaixo de cada revenda."}
        {list.meta?.panelUrl && <> Painel das revendas: <a href={list.meta.panelUrl} target="_blank" rel="noopener noreferrer">{list.meta.panelUrl}</a></>}
      </p>
      {list.data.length > 0 && <div className="card rp-tree"><Head />{list.data.map((a) => <Node key={a.id} a={a} depth={0} base={base} isSuper={isSuper} stamp={stamp} onOpen={onOpen} />)}</div>}
      <Empty loading={list.loading} error={list.error} count={list.data.length} />
      <Pager meta={list.meta} onPage={list.setPage} />
      {creating && renderNew({ onClose: () => setCreating(false), onDone: () => { setCreating(false); reload(); setStamp((x) => x + 1); } })}
    </div>
  );
}
