/** Revenda Pro — controle: ficha da conta, balanço financeiro e migração das revendas do painel antigo. */
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Badge, Empty, Field, LoadError, Pager, PasswordInput, Table, fmtDate, fmtDateTime, useAction, useDebounced, useList, useLoad, useUi, toCents } from "../ui.jsx";
import { Below, Levels } from "./RevendaProAccounts.jsx";
import { AccountIcon, LEVEL_ICON, FormModal, LEVEL_NAME, State, Stat, Stats, TierEditor, brl, tiersFromForm, tiersToForm, tiersValid, StepRule, ruleToForm, ruleFromForm, ruleValid } from "./RevendaProShared.jsx";
import { Icon } from "./RevendaProIcons.jsx";

const KIND = { topup: "Compra", panel_renewal: "Renovação de painel", transfer_in: "Recebidos", transfer_out: "Repassados", adjust: "Ajuste do admin" };
const METHOD = { pix_key: "Chave Pix", mercadopago: "Mercado Pago", infinitepay: "InfinitePay", platform: "Pix da plataforma" };

const STATUS = { pending: "Aguardando", claimed: "Disse que pagou", waiting: "Pago, falta crédito", paid: "Pago", rejected: "Recusado", cancelled: "Cancelado", expired: "Expirado" };

/* ---------------------------------------------------------------- ficha da conta */

export function AccountPanel({ base, id, can, isSuper, onBack, onOpen }) {
  const loaded = useLoad(() => api(`${base}/accounts/${id}`), [base, id]);
  const run = useAction();
  const { confirm } = useUi();
  const [modal, setModal] = useState(null);
  const [pickedMacs, setPickedMacs] = useState([]);
  const [view, setView] = useState("clients");
  if (loaded.error) return <><button type="button" className="btn" onClick={onBack}>← Voltar</button><LoadError error={loaded.error} onRetry={loaded.reload} /></>;
  if (!loaded.data) return <p className="muted">Carregando…</p>;
  const { account: a, finance, children, providers, codes, devices, ledger, payments, network, month, path } = loaded.data;
  const done = () => { setModal(null); loaded.reload(); };
  const post = (path, body, success) => run(() => api(`${base}/accounts/${id}/${path}`, { method: "POST", body }), success);
  const ask = async (opts, action) => {
    const answer = await confirm(opts);
    if (answer && (await action(answer))) loaded.reload();
  };
  const toggleRole = () => {
    const role = a.role === "master" ? "reseller" : "master";
    ask({ title: role === "master" ? "Permitir criar revendas" : "Bloquear criação de revendas",
      message: role === "master" ? `${a.name} volta a comprar créditos e criar as próprias revendas.` : `${a.name} deixa de criar revendas e de comprar créditos.`,
      confirmLabel: "Confirmar" }, () => post("role", { role }, "Tipo da conta alterado."));
  };
  const toggleBeta = () => run(() => api(`${base}/beta/accounts/${id}`, { method: "PUT", body: { enabled: !a.beta } }), a.beta ? "Conta tirada do beta." : "Agora é usuário beta: recebe as novidades primeiro.").then((ok) => ok && loaded.reload());
  const toggleHouse = () => ask(a.houseAccount
    ? { title: "Desmarcar como minha conta", message: `${a.name} volta a pagar a mensalidade e a comprar créditos. Ganha 30 dias para acertar.`, confirmLabel: "Desmarcar" }
    : { title: "Marcar como minha conta", message: `${a.name} fica sem mensalidade e sem créditos (renova e cria revendas de graça), com o painel sempre ativo. As revendas abaixo dela pagam pelos meios de pagamento da DeltaTV.`, confirmLabel: "Marcar como minha" },
  () => run(() => api(`${base}/accounts/${id}/house`, { method: "PUT", body: { enabled: !a.houseAccount } }), a.houseAccount ? "Conta desmarcada." : "Conta marcada como sua."));
  const deviceAction = (device, action) => ask({
    title: { block: "Bloquear aparelho", unblock: "Desbloquear aparelho", revoke: "Remover aparelho" }[action], message: device.mac,
    reason: action === "unblock" ? undefined : "required", danger: action !== "unblock", confirmLabel: "Confirmar",
  }, (answer) => post(`devices/${device.id}`, { action, reason: answer.reason }, "Aparelho atualizado."));

  return (
    <>
      <div><button type="button" className="btn" onClick={onBack}><Icon name="chevron-left" />Todas as contas</button></div>
      <div className="card rp-card rp-hero">
        <div className="rp-hero-top">
          <AccountIcon account={a} base={base} size={64} />
          <div>
            {path.length > 0 && <nav className="rp-path" aria-label="Quem está acima na rede">{path.map((x) => <span key={x.id}><button type="button" onClick={() => onOpen(x.id)}>{x.name}</button> › </span>)}<b>{a.name}</b></nav>}
            <h3>{a.name} <State account={a} />{a.houseAccount && <> <Badge tone="ok">Minha conta</Badge></>}{isSuper && a.beta && <> <Badge status="info" label="Beta" /></>}{a.isTop && a.appRenew?.enabled && <> <Badge tone="ok">{a.appRenew.addonCents ? "Renovação pelo app" : "Renovação pelo app · grátis"}</Badge></>}</h3>
            <ul className="rp-facts">
              <li><Icon name={LEVEL_ICON[a.level]} />{LEVEL_NAME[a.level]}</li>
              <li><Icon name="mail" />{a.email}</li>
              {a.phone && <li><Icon name="phone" />{a.phone}</li>}
              <li><Icon name="calendar" />Vence em {fmtDateTime(a.endsAt)}</li>
              {a.createdAt && <li><Icon name="clock" />Na rede desde {fmtDate(a.createdAt)}</li>}
            </ul>
          </div>
        </div>
        {can.manage && <Actions title="Cadastro e rede">
          <Action icon="pencil" onClick={() => setModal("edit")}>Editar cadastro</Action>
          <Action icon={a.role === "master" ? "lock" : "lock-open"} onClick={toggleRole}>{a.role === "master" ? "Bloquear criação de revendas" : "Permitir criar revendas"}</Action>
          <Action icon="network" onClick={() => setModal("move")}>Mover na rede</Action>
          <Action icon="arrow-left-right" onClick={() => { setPickedMacs([]); setModal("migrate"); }}>Migrar clientes</Action>
          {isSuper && can.sensitive && <Action icon={a.beta ? "check" : "tag"} tone={a.beta ? "primary" : ""} onClick={toggleBeta}>{a.beta ? "Usuário beta (tirar)" : "Colocar no beta"}</Action>}
        </Actions>}
        {can.money && <Actions title="Valores e créditos">
          <Action icon="tag" onClick={() => setModal("price")}>{a.isTop ? "Valores combinados" : "Valor do crédito"}</Action>
          {(a.role === "master" || a.isTop) && <Action icon="trending-up" onClick={() => setModal("networkPrice")}>Preço na rede</Action>}
          {a.isTop && <Action icon="smartphone" onClick={() => setModal("appRenew")}>Renovação pelo app</Action>}
          <Action icon="coins" onClick={() => setModal("credits")}>Injetar créditos</Action>
          <Action icon="plus" onClick={() => setModal("months")}>Liberar meses</Action>
          <Action icon="calendar" onClick={() => setModal("expiry")}>Alterar vencimento</Action>
          {a.isTop && a.role === "master" && <Action icon={a.houseAccount ? "check" : "home"} tone={a.houseAccount ? "primary" : ""} onClick={toggleHouse}>{a.houseAccount ? "Minha conta (desmarcar)" : "Marcar como minha conta"}</Action>}
        </Actions>}
        {(can.manage || can.sensitive) && <Actions title="Acesso">
          {can.sensitive && <Action icon="key-round" onClick={() => setModal("password")}>Nova senha</Action>}
          {can.manage && <Action icon={a.status === "active" ? "ban" : "circle-check"} tone={a.status === "active" ? "danger" : "primary"} onClick={() => setModal("status")}>{a.status === "active" ? "Bloquear" : "Reativar"}</Action>}
          {can.sensitive && <Action icon="trash-2" tone="danger" onClick={() => setModal("delete")}>Excluir</Action>}
        </Actions>}
      </div>
      <Stats>
        <Stat icon="coins" label="Créditos" value={a.credits} hint="saldo desta conta" />
        <Stat icon="tag" label="Valor do crédito" value={brl(a.priceCents)} hint={[a.customPriceCents != null || a.customPriceTiers ? "Combinado" : "Padrão do painel", ...(a.priceTiers ?? []).map((t) => `${t.min}+: ${brl(t.priceCents)}`)].join(" · ")} />
        {a.selling && <Stat icon="trending-up" tone="ok" label="Vende o crédito por" value={brl(a.selling.sellCents)} hint={`Lucro de ${brl(Math.max(0, a.selling.sellCents - a.selling.costCents))} · ${a.selling.markup ? "definido por ela" : "padrão da rede"}${a.selling.ownTiers?.length ? ` · faixas dela: ${a.selling.ownTiers.map((t) => `${t.min}+ por ${brl(t.priceCents)}`).join(", ")}` : ""}${a.selling.canEdit ? " · pode mudar" : ""}`} />}
        <Stat icon="shopping-cart" label="Já comprou em créditos" value={brl(finance.creditsBoughtCents)} />
        <Stat icon="calendar" label="Mensalidade" value={a.houseAccount ? "Isenta" : brl(a.monthlyFeeCents)} hint={a.houseAccount ? "Conta própria" : `${a.customFeeCents != null ? "Combinada" : "Padrão"}${a.appRenew?.addonCents ? ` · inclui ${brl(a.appRenew.addonCents)} da renovação pelo app` : ""} · já pagou ${brl(finance.feesPaidCents)}`} />
        <Stat icon="wallet" label="Mensalidade dos clientes" value={brl(finance.clientsMonthlyCents)} hint="Previsão pelo valor das fichas" />
        <Stat icon="tv" label="Clientes / aparelhos" value={`${a.clients} / ${a.devices}`} hint={a.clientLimit != null ? `Teste: até ${a.clientLimit}` : undefined} />
        <Stat icon="network" label="Revendas na rede" value={network.resellers} hint={network.resellers ? `em ${network.depth} ${network.depth === 1 ? "degrau" : "degraus"} abaixo` : "nenhuma abaixo"} />
        <Stat icon="arrow-down-left" tone="info" label="Comprou este mês" value={brl(month.boughtCents)} hint={`${month.bought} crédito(s)${month.sold ? ` · vendeu ${month.sold} por ${brl(month.soldCents)}` : ""}`} />
      </Stats>
      {network.resellers > 0 && <section className="rp-levels"><h3>Rede desta conta, degrau por degrau</h3><Levels network={network} /></section>}
      <div className="tabs rp-tabs">
        {[["clients", "Clientes", "users"], ["devices", `Aparelhos (${devices.length})`, "tv"], ["network", `Revendas abaixo (${children.length})`, "network"], ["dns", "DNS e códigos", "server"], ["ledger", "Créditos", "coins"], ["payments", "Pagamentos", "qr-code"]].map(([key, label, icon]) => (
          <button type="button" key={key} className={`tab ${view === key ? "active" : ""}`} onClick={() => setView(key)}><Icon name={icon} />{label}</button>
        ))}
      </div>
      {view === "clients" && <Clients base={base} id={id} canManage={can.manage} onChanged={loaded.reload} onMigrate={(macs) => { setPickedMacs(macs); setModal("migrate"); }} />}
      {view === "devices" && <Simple head={["MAC", "Cliente", "DNS", "Último sinal", "Situação", "Ações"]} empty="Nenhum aparelho." rows={devices.map((d) => [
        d.mac, d.client || "—", d.provider || "—", fmtDateTime(d.lastSeenAt), <Badge key="s" status={d.status} />,
        can.manage && <span key="a" style={{ display: "inline-flex", gap: 6 }}>
          <button type="button" className="btn" onClick={() => deviceAction(d, d.status === "blocked" ? "unblock" : "block")}>{d.status === "blocked" ? "Desbloquear" : "Bloquear"}</button>
          <button type="button" className="btn danger" onClick={() => deviceAction(d, "revoke")}>Remover</button>
        </span>,
      ])} />}
      {view === "network" && (children.length
        ? <Below parent={id} base={base} isSuper={isSuper} stamp={0} onOpen={onOpen} />
        : <p className="muted">Nenhuma revenda abaixo desta conta.</p>)}
      {view === "dns" && <>
        <Simple head={["DNS", "Endereço", "Situação"]} empty="Nenhum DNS." rows={providers.map((p) => [p.name, p.baseUrl, <Badge key="s" status={p.status} />])} />
        <Simple head={["Código", "Nome", "DNS", "Situação"]} empty="Nenhum código." rows={codes.map((c) => [c.code, c.label || "—", providers.find((p) => p.id === c.providerId)?.name || "—", <Badge key="s" status={c.status} />])} />
      </>}
      {view === "payments" && <Simple head={["Quando", "De → para", "Pedido", "Valor", "Forma", "Situação"]} empty="Nenhum pagamento." rows={payments.map((o) => [
        fmtDateTime(o.at), `${o.buyer} → ${o.seller || "Admin da rede"}`, o.kind === "panel_extra" ? `Painel IPTV extra (${o.credits})` : o.kind === "monthly" ? `Mensalidade (${o.credits})` : o.kind === "renewal" ? `${o.credits} mês(es)` : `${o.credits} crédito(s)`,
        brl(o.amountCents), METHOD[o.method] || o.method, STATUS[o.status] || o.status,
      ])} />}
      {view === "ledger" && <Simple head={["Quando", "Movimento", "Créditos", "Saldo", "Por"]} empty="Sem movimentações." rows={ledger.map((l) => [
        fmtDateTime(l.at), <span key="k">{KIND[l.kind] || l.kind}{l.note && <div className="muted">{l.note}</div>}</span>, l.delta > 0 ? `+${l.delta}` : l.delta, l.balanceAfter, l.actor || "—",
      ])} />}

      {modal === "edit" && <Edit account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "password" && <Password account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "move" && <Move account={a} base={base} isSuper={isSuper} onClose={() => setModal(null)} onDone={done} />}
      {modal === "migrate" && <Migrate account={a} base={base} isSuper={isSuper} initialMacs={pickedMacs} onClose={() => { setModal(null); setPickedMacs([]); }} onDone={() => { setPickedMacs([]); done(); }} />}
      {modal === "status" && <Status account={a} base={base} below={children.length} onClose={() => setModal(null)} onDone={done} />}
      {modal === "price" && <Price account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "networkPrice" && <NetworkPrice account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "appRenew" && <AppRenew account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "credits" && <Credits account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "months" && <Months account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "expiry" && <Expiry account={a} base={base} onClose={() => setModal(null)} onDone={done} />}
      {modal === "delete" && <Delete account={a} base={base} onClose={() => setModal(null)} onDone={() => { setModal(null); onBack(); }} />}
    </>
  );
}

/** Botões da ficha, separados por assunto; cada um com o ícone do que faz. */
const Actions = ({ title, children }) => <div className="rp-actions"><span>{title}</span><div>{children}</div></div>;
const Action = ({ icon, tone = "", onClick, children }) => <button type="button" className={`btn ${tone}`} onClick={onClick}><Icon name={icon} />{children}</button>;

function Simple({ head, rows, empty }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <Table>
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((cells, i) => <tr key={i}>{cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </Table>
  );
}

function Clients({ base, id, canManage, onChanged, onMigrate }) {
  const [picked, setPicked] = useState([]);
  const toggle = (mac) => setPicked((p) => (p.includes(mac) ? p.filter((x) => x !== mac) : [...p, mac]));
  const list = useList(`${base}/accounts/${id}/clients`);
  const run = useAction();
  const { confirm } = useUi();
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  useEffect(() => { list.filter({ q: dq || undefined }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async (c) => {
    if (!(await confirm({ title: "Excluir ficha do cliente", message: `${c.name} (${c.mac}). O aparelho continua ativo.`, danger: true, confirmLabel: "Excluir" }))) return;
    if (await run(() => api(`${base}/accounts/${id}/clients/${c.clientId}`, { method: "DELETE" }), "Ficha excluída.")) { list.reload(); onChanged(); }
  };
  return (
    <>
      <div className="toolbar rp-toolbar">
        <input placeholder="Buscar cliente por nome ou MAC" aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} />
        {canManage && <button type="button" className="btn primary" disabled={!picked.length} onClick={() => onMigrate(picked)}>Migrar selecionados{picked.length ? ` (${picked.length})` : ""}</button>}
      </div>
      <Table>
        <thead><tr>{canManage && <th>Marcar</th>}<th>Cliente</th><th>MAC</th><th>Valor</th><th>Vencimento</th><th>Ações</th></tr></thead>
        <tbody>
          {list.data.map((c) => (
            <tr key={c.mac}>
              {canManage && <td><input type="checkbox" aria-label={`Marcar ${c.mac}`} style={{ width: "auto" }} checked={picked.includes(c.mac)} onChange={() => toggle(c.mac)} /></td>}
              <td>{c.name || <span className="muted">sem ficha</span>}{c.phone && <div className="muted">{c.phone}</div>}</td>
              <td>{c.mac}</td>
              <td>{c.priceCents != null ? brl(c.priceCents) : "—"}</td>
              <td>{c.dueDate ? fmtDate(`${c.dueDate}T12:00:00Z`) : "—"}</td>
              <td>{canManage && c.clientId && <button type="button" className="btn danger" onClick={() => remove(c)}>Excluir ficha</button>}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Empty loading={list.loading} error={list.error} count={list.data.length} />
      <Pager meta={list.meta} onPage={list.setPage} />
    </>
  );
}

const send = (base, account, path, body, method = "POST") => api(`${base}/accounts/${account.id}${path ? `/${path}` : ""}`, { method, body });

function Edit({ base, account, ...modal }) {
  const [form, setForm] = useState({ name: account.name, email: account.email || "", phone: account.phone || "" });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  return (
    <FormModal title={`Editar · ${account.name}`} submitLabel="Salvar" success="Cadastro salvo." {...modal}
      valid={form.name.trim().length >= 2 && form.email.includes("@")}
      onSubmit={() => send(base, account, "", { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() }, "PATCH")}>
      <Field label="Nome"><input value={form.name} onChange={set("name")} maxLength={160} /></Field>
      <Field label="E-mail de acesso"><input type="email" value={form.email} onChange={set("email")} /></Field>
      <Field label="WhatsApp"><input value={form.phone} onChange={set("phone")} maxLength={40} /></Field>
    </FormModal>
  );
}

function Password({ base, account, ...modal }) {
  const [password, setPassword] = useState("");
  return (
    <FormModal title={`Nova senha · ${account.name}`} submitLabel="Trocar senha" success="Senha alterada." {...modal} valid={password.length >= 8}
      onSubmit={() => send(base, account, "password", { password })}>
      <p className="muted">A conta é desconectada de todos os aparelhos onde o painel estiver aberto.</p>
      <Field label="Nova senha (mínimo 8 caracteres)"><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
    </FormModal>
  );
}

/** Destinos possíveis (contas ativas da mesma rede). */
const useTargets = (base, account, all = false) => useLoad(() => api(`${base}/accounts/${account.id}/targets`, { query: all ? { all: 1 } : undefined }), [account.id, all]).data?.data ?? [];

function Move({ base, account, isSuper, ...modal }) {
  const targets = useTargets(base, account).filter((t) => t.role === "master" && !t.below);
  const networks = useLoad(() => (isSuper ? api("/admin/revenda-pro/networks") : Promise.resolve({ data: [] })), [isSuper]).data?.data ?? [];
  const current = account.networkId || "00000000-0000-0000-0000-000000000000";
  const [parentId, setParentId] = useState(account.parent?.id || "");
  const [networkId, setNetworkId] = useState(current);
  const otherNetwork = networkId !== current;
  return (
    <FormModal title={`Mover · ${account.name}`} submitLabel="Mover" success="Conta movida." {...modal}
      valid={otherNetwork || parentId !== (account.parent?.id || "")}
      onSubmit={() => send(base, account, "move", otherNetwork ? { parentId: null, networkId } : { parentId: parentId || null })}>
      <p className="muted">A rede abaixo desta conta vai junto. No topo, a conta vira Master.</p>
      {isSuper && (
        <Field label="Rede" hint="Trocar de rede muda quem recebe os pagamentos; pedidos em aberto são cancelados.">
          <select value={networkId} onChange={(e) => setNetworkId(e.target.value)}>
            {networks.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        </Field>
      )}
      {!otherNetwork && (
        <Field label="Fica abaixo de">
          <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
            <option value="">Ninguém (topo da rede)</option>
            {targets.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.email}</option>)}
          </select>
        </Field>
      )}
    </FormModal>
  );
}

/** Aceita AA:BB:..., AA-BB-..., AABB... ou misturado; devolve AA:BB:CC:DD:EE:FF ou null. */
const toMac = (t) => {
  const hex = String(t).replace(/[^0-9a-f]/gi, "").toUpperCase();
  return hex.length === 12 ? hex.match(/../g).join(":") : null;
};

/** Campo de MACs: digite com ou sem ":" e escolha uma sugestão dos clientes da conta; cola vários de uma vez. */
function MacPicker({ base, account, value, onChange }) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState("");
  const dq = useDebounced(text);
  const hex = dq.replace(/[^0-9a-f]/gi, "");
  const found = useLoad(() => (hex.length >= 3 ? api(`${base}/accounts/${account.id}/clients`, { query: { q: dq.trim(), pageSize: 8 } }) : Promise.resolve(null)), [hex, account.id]);
  const options = (found.data?.data ?? []).filter((c) => !value.includes(c.mac));
  const add = (list) => onChange([...new Set([...value, ...list])]);
  const commit = (raw) => {
    const parts = raw.split(/[\s,;]+/).filter(Boolean);
    const ok = parts.map(toMac).filter(Boolean);
    const wrong = parts.filter((p) => !toMac(p));
    if (ok.length) add(ok);
    setBad(wrong.join(", "));
    setText(wrong.join(" "));
  };
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
        {value.map((m) => <button key={m} type="button" className="btn" title="Tirar da lista" onClick={() => onChange(value.filter((x) => x !== m))}>{m} ✕</button>)}
      </div>
      <input value={text} placeholder="Digite o MAC (com ou sem :) ou o nome do cliente" autoComplete="off"
        onChange={(e) => { setText(e.target.value); setBad(""); }}
        onPaste={(e) => { const t = e.clipboardData.getData("text"); if (/[\s,;]/.test(t.trim())) { e.preventDefault(); commit(t); } }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); if (text.trim()) commit(text); } }}
        onBlur={() => { if (toMac(text)) commit(text); }} />
      {bad && <span className="muted" role="alert">MAC inválido: {bad} (precisa de 12 letras/números)</span>}
      {options.length > 0 && (
        <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, border: "1px solid var(--border, #444)", borderRadius: 8, maxHeight: 220, overflow: "auto" }}>
          {options.map((c) => (
            <li key={c.mac}><button type="button" className="btn" style={{ width: "100%", textAlign: "left", border: 0 }} onClick={() => { add([c.mac]); setText(""); setBad(""); }}>
              <b>{c.mac}</b>{c.name ? ` — ${c.name}` : ""}
            </button></li>
          ))}
        </ul>
      )}
      <span className="muted">{value.length} MAC(s) na lista. Enter adiciona; pode colar vários de uma vez.</span>
    </>
  );
}

function Migrate({ base, account, isSuper, initialMacs = [], ...modal }) {
  const targets = useTargets(base, account, Boolean(isSuper));
  const [targetId, setTargetId] = useState("");
  const [mode, setMode] = useState(initialMacs.length ? "some" : "all");
  const [macs, setMacs] = useState(initialMacs);
  const chosen = targets.find((t) => t.id === targetId);
  return (
    <FormModal title={`Migrar clientes · ${account.name}`} submitLabel="Migrar" success="Clientes migrados." {...modal}
      valid={Boolean(targetId) && (mode === "all" || macs.length > 0)}
      onSubmit={() => send(base, account, "migrate-clients", { targetId, ...(mode === "all" ? {} : { macs }) })}>
      <p className="muted">
        Clientes e aparelhos passam para outra conta{isSuper ? " (da mesma rede ou de outra rede)" : " da rede"}. A TV não muda: segue no mesmo DNS e usuário.
        Quem já existe no destino é mantido onde está. O DNS é reaproveitado se o destino já tiver o mesmo endereço; senão é criado.
      </p>
      <Field label="Para qual conta">
        <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
          <option value="">Escolha…</option>
          {targets.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.email}{t.otherNetwork ? ` · rede ${t.networkName}` : ""}</option>)}
        </select>
        {chosen?.otherNetwork && <span className="muted">Destino em outra rede ({chosen.networkName}): os clientes saem desta rede e o DNS é copiado para lá.</span>}
      </Field>
      <Field label="Quais">
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="all">Todos ({account.clients} fichas, {account.devices} aparelhos)</option>
          <option value="some">Somente alguns MACs</option>
        </select>
      </Field>
      {mode === "some" && <Field label="MACs"><MacPicker base={base} account={account} value={macs} onChange={setMacs} /></Field>}
    </FormModal>
  );
}

function Status({ base, account, below, ...modal }) {
  const block = account.status === "active";
  const [reason, setReason] = useState("");
  const [includeNetwork, setIncludeNetwork] = useState(false);
  return (
    <FormModal title={`${block ? "Bloquear" : "Reativar"} · ${account.name}`} submitLabel={block ? "Bloquear" : "Reativar"} danger={block}
      success={block ? "Conta bloqueada." : "Conta reativada."} {...modal} valid={!block || reason.trim().length >= 3}
      onSubmit={() => send(base, account, "status", { action: block ? "block" : "reactivate", includeNetwork, ...(reason.trim() ? { reason: reason.trim() } : {}) })}>
      <p className="muted">{block ? "A conta e os clientes dela ficam sem acesso na hora." : "A conta e os clientes dela voltam a ter acesso."}</p>
      {below > 0 && (
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
          <input type="checkbox" checked={includeNetwork} onChange={(e) => setIncludeNetwork(e.target.checked)} style={{ width: "auto" }} />
          Incluir toda a rede abaixo desta conta
        </label>
      )}
      <Field label={block ? "Motivo" : "Motivo (opcional)"}><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
    </FormModal>
  );
}

/**
 * Renovação pelo app na rede deste Master principal: o cliente renova o pacote na tela da TV (Pix na conta da revenda dona
 * da TV). Vale para a árvore toda e soma "valor × contas" na mensalidade do Master principal.
 */
function AppRenew({ base, account, ...modal }) {
  const loaded = useLoad(() => api(`${base}/accounts/${account.id}/app-renew`), [base, account.id]);
  const [on, setOn] = useState(null);
  const [fee, setFee] = useState(null);
  const [freeChoice, setFree] = useState(null);
  const d = loaded.data;
  const enabled = on ?? !!d?.enabled;
  // "Sem cobrança": liga a função sem somar nada na mensalidade (grava valor 0).
  const free = freeChoice ?? (d ? d.enabled && !d.feeCents : false);
  const feeText = fee ?? (d?.feeCents ? (d.feeCents / 100).toFixed(2).replace(".", ",") : "");
  const typed = feeText.trim() ? toCents(feeText) : null;
  const feeCents = free ? 0 : typed;
  const validFee = free || (feeCents != null && feeCents > 0 && feeCents <= 100_000);
  const total = enabled && validFee ? feeCents * (d?.accounts || 0) : 0;
  return (
    <FormModal title={`Renovação pelo app · ${account.name}`} submitLabel="Salvar" success={enabled ? "Renovação pelo app ligada na rede." : "Renovação pelo app desligada."} {...modal}
      valid={!!d && (!enabled || validFee)}
      onSubmit={() => api(`${base}/accounts/${account.id}/app-renew`, { method: "PUT", body: { enabled, ...(validFee ? { feeCents } : {}) } })}>
      {loaded.error && <LoadError error={loaded.error} onRetry={loaded.reload} />}
      {!d && !loaded.error && <p className="muted">Carregando…</p>}
      {d && <>
        <p className="muted">O cliente final recebe na TV a pergunta <b>“Deseja renovar seu pacote hoje?”</b> perto do vencimento, escolhe o plano e paga com Pix na hora, direto para a revenda dona da TV. Vale para <b>toda a árvore</b> deste Master.</p>
        <label className="checkline"><input type="checkbox" checked={enabled} onChange={(e) => setOn(e.target.checked)} /> Ligar a renovação pelo app nesta rede</label>
        <div style={{ display: "grid", gap: 6, margin: "4px 0 8px" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}><input type="radio" name="appRenewCharge" style={{ width: 16, height: 16, margin: 0, flex: "none" }} checked={!free} onChange={() => setFree(false)} /> Cobrar um valor a mais por conta</label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}><input type="radio" name="appRenewCharge" style={{ width: 16, height: 16, margin: 0, flex: "none" }} checked={free} onChange={() => setFree(true)} /> Liberar sem cobrança (não soma nada na mensalidade)</label>
        </div>
        {!free && <Field label="Valor por conta (R$ por mês)" hint="Somado à mensalidade do Master principal para cada conta da árvore (ele e as revendas com painel pago abaixo dele).">
          <input inputMode="decimal" value={feeText} onChange={(e) => setFee(e.target.value)} placeholder="Ex.: 5,00" />
        </Field>}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: "4px 0 12px" }}>
          {[["Contas na árvore", d.accounts, "o Master e as revendas abaixo"],
            ["A mais na mensalidade", !enabled ? "—" : free ? "Grátis" : validFee ? brl(total) : "—", !enabled ? "Desligada" : free ? "Sem cobrança para esta rede" : validFee ? `${d.accounts} × ${brl(feeCents)} por mês` : "Informe o valor"]].map(([label, value, hint]) => (
            <div key={label} style={{ border: "1px solid var(--border, #2a3350)", borderRadius: 10, padding: "10px 14px" }}>
              <div className="muted" style={{ fontSize: 12 }}>{label}</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
              <div className="muted" style={{ fontSize: 12 }}>{hint}</div>
            </div>
          ))}
        </div>
        <p className="muted">Para funcionar numa revenda, ela precisa conectar o Mercado Pago ou a InfinitePay em <b>WhatsApp → Renovação</b> no painel dela (lá também ficam os preços de 3, 6 e 12 meses). O 1º plano mostrado na TV é sempre o valor do cadastro do cliente.</p>
      </>}
    </FormModal>
  );
}

function Price({ base, account, ...modal }) {
  const text = (cents) => (cents != null ? (cents / 100).toFixed(2).replace(".", ",") : "");
  const [value, setValue] = useState(text(account.customPriceCents));
  const [fee, setFee] = useState(text(account.customFeeCents));
  const [tiers, setTiers] = useState(() => tiersToForm(account.customPriceTiers));
  const master = account.role === "master";
  const cents = (v) => (v.trim() ? toCents(v) : null);
  const ok = (v) => !v.trim() || (toCents(v) >= 100 && toCents(v) <= 1_000_000);
  return (
    <FormModal title={`Valores combinados · ${account.name}`} submitLabel="Salvar" success="Valores salvos." {...modal} valid={ok(value) && ok(fee) && tiersValid(tiers, toCents)}
      onSubmit={() => api(`${base}/accounts/${account.id}/price`, { method: "PUT", body: {
        priceCents: cents(value), feeCents: cents(fee), ...(master ? { priceTiers: tiers.length ? tiersFromForm(tiers, toCents) : null } : {}),
      } })}>
      <Field label="Mensalidade do painel (R$)" hint="O que esta conta paga a quem está acima para renovar o painel. Em branco usa o padrão.">
        <input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="Padrão do painel" />
      </Field>
      <Field label="Valor do crédito (R$)" hint="Em branco usa o padrão. Mínimo R$ 1,00.">
        <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Padrão do painel" />
      </Field>
      {master && <>
        <TierEditor rows={tiers} onChange={setTiers} toCents={toCents} base={cents(value) ?? account.priceCents} was={account.customPriceCents ?? 0} />
        {!account.isTop && <p className="muted">Com o preço em degraus ligado, o valor combinado nunca faz a revenda de cima vender por menos do que pagou.</p>}
        <p className="muted">Com preço ou faixa combinados, as faixas padrão deixam de valer para esta conta.</p>
      </>}
      <p className="muted">É o que esta conta paga a quem está acima dela. Pedidos já gerados mantêm o valor antigo.</p>
    </FormModal>
  );
}

/** Quem pode mudar o próprio lucro e, na conta do topo, a regra de degraus da árvore dela. */
function NetworkPrice({ base, account, ...modal }) {
  const settings = useLoad(() => api(`${base}/settings`), [base]);
  const s = settings.data;
  const [can, setCan] = useState(account.networkPrice?.canPrice == null ? "" : String(account.networkPrice.canPrice));
  const [own, setOwn] = useState(Boolean(account.networkPrice?.rule));
  const [rule, setRule] = useState(() => ruleToForm(account.networkPrice?.rule ?? { mode: "fixed", value: 0, maxCents: null }));
  const [reset, setReset] = useState(false);
  const allowed = can === "" ? Boolean(s?.resellerPricing) : can === "true";
  const markup = account.selling?.markup, ownTiers = account.selling?.ownTiers ?? [];
  const describe = (r) => (r.stepMode === "off" ? "mesmo preço para todos" : `+ ${r.stepMode === "fixed" ? brl(r.stepValue) : `${(r.stepValue / 100).toLocaleString("pt-BR")}%`} por degrau, no máximo ${brl(r.maxPriceCents)}`);
  return (
    <FormModal title={`Preço na rede · ${account.name}`} submitLabel="Salvar" success="Preço da rede salvo." {...modal}
      valid={Boolean(s) && (!own || !account.isTop || ruleValid(rule, toCents, account.priceCents, allowed))}
      onSubmit={() => api(`${base}/accounts/${account.id}/network-price`, { method: "PUT", body: {
        canPrice: can === "" ? null : can === "true", ...(account.isTop ? { rule: own ? ruleFromForm(rule, toCents) : null } : {}), ...(reset ? { resetMarkup: true } : {}),
      } })}>
      {settings.error ? <LoadError error={settings.error} onRetry={settings.reload} /> : !s ? <p className="muted">Carregando…</p> : <>
        <p className="muted">Esta conta paga <b>{brl(account.priceCents)}</b> por crédito{account.selling ? <> e vende por <b>{brl(account.selling.sellCents)}</b></> : null}.</p>
        <Field label="Esta revenda pode mudar os próprios preços?" hint="Ela define o lucro e as faixas por quantidade só para quem está logo abaixo, entre o que paga e o preço máximo.">
          <select value={can} onChange={(e) => setCan(e.target.value)}>
            <option value="">Seguir a regra da rede ({s.resellerPricing ? "liberado" : "bloqueado"})</option>
            <option value="true">Sim, liberar</option>
            <option value="false">Não, bloquear</option>
          </select>
        </Field>
        {(markup || ownTiers.length > 0) && <label className="rp-check"><input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} />
          <span>Apagar os preços que ela definiu ({[markup && `lucro de ${markup.mode === "fixed" ? brl(markup.value) : `${(markup.value / 100).toLocaleString("pt-BR")}%`}`, ...ownTiers.map((t) => `${t.min}+ por ${brl(t.priceCents)}`)].filter(Boolean).join(" · ")})<small className="muted">Volta ao padrão da rede.</small></span></label>}
        {account.isTop && <>
          <Field label="Degraus desta rede" hint="Vale para todas as revendas abaixo deste Master, em qualquer nível.">
            <select value={own ? "own" : ""} onChange={(e) => setOwn(e.target.value === "own")}>
              <option value="">Usar a regra geral ({describe(s)})</option>
              <option value="own">Regra só para esta rede</option>
            </select>
          </Field>
          {own && <StepRule form={rule} onChange={setRule} toCents={toCents} base={account.priceCents} tiers={account.priceTiers ?? []} fee={s.masterFeeCents} needsCap={allowed} />}
        </>}
        <p className="muted">Pedidos já gerados mantêm o valor antigo.</p>
      </>}
    </FormModal>
  );
}

function Credits({ base, account, ...modal }) {
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const amount = Number(delta);
  return (
    <FormModal title={`Créditos · ${account.name}`} submitLabel="Aplicar" success="Saldo ajustado." {...modal}
      valid={Number.isInteger(amount) && amount !== 0 && note.trim().length >= 3}
      onSubmit={() => send(base, account, "credits", { delta: amount, note: note.trim() })}>
      <p className="muted">Saldo atual: <strong>{account.credits}</strong>. 1 crédito = 1 revenda por 1 mês.</p>
      <Field label="Créditos" hint="Positivo adiciona; negativo remove."><input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} /></Field>
      <Field label="Motivo"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
    </FormModal>
  );
}

function Months({ base, account, ...modal }) {
  const [value, setValue] = useState("1");
  const months = Number(value);
  return (
    <FormModal title={`Liberar meses · ${account.name}`} submitLabel="Liberar" success="Prazo liberado." {...modal}
      valid={Number.isInteger(months) && months >= 1 && months <= 36} onSubmit={() => send(base, account, "grant-months", { months })}>
      <p className="muted">Renova o painel sem gastar crédito (cortesia ou pagamento por fora).</p>
      <Field label="Meses"><input type="number" min="1" max="36" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
    </FormModal>
  );
}

function Expiry({ base, account, ...modal }) {
  const [date, setDate] = useState(new Date(account.endsAt).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }));
  return (
    <FormModal title={`Vencimento · ${account.name}`} submitLabel="Salvar" success="Vencimento alterado." {...modal} valid={Boolean(date)}
      onSubmit={() => send(base, account, "expiry", { endsAt: new Date(`${date}T23:59:59-03:00`).toISOString() })}>
      <p className="muted">Pode aumentar ou reduzir o prazo. Uma data passada vence o painel.</p>
      <Field label="Novo vencimento"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
    </FormModal>
  );
}

function Delete({ base, account, ...modal }) {
  // Popup simples (sim/não): nome de confirmação e motivo vão preenchidos automaticamente.
  return (
    <FormModal title="Apagar conta?" submitLabel="Sim, apagar" cancelLabel="Não" danger success="Conta movida para a Lixeira." {...modal}
      valid onSubmit={() => send(base, account, "delete", { confirmation: account.name, reason: "Exclusão confirmada no painel" })}>
      <p>Vai apagar <b>{account.name}</b>: a conta, os {account.clients} cliente(s) e os {account.devices} aparelho(s) dela vão para a Lixeira. Para manter os clientes, migre antes.</p>
    </FormModal>
  );
}

/* ---------------------------------------------------------------- balanço financeiro */

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function downloadCsv(name, rows) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`; // sem fórmulas ao abrir no Excel
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export function Finance({ base, isSuper }) {
  const [from, setFrom] = useState(`${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today());
  const [network, setNetwork] = useState("");
  const networks = useLoad(() => (isSuper ? api("/admin/revenda-pro/networks") : Promise.resolve({ data: [] })), [isSuper]).data?.data ?? [];
  const loaded = useLoad(() => api(`${base}/finance?from=${from}&to=${to}${network ? `&network=${network}` : ""}`), [base, from, to, network]);
  const d = loaded.data;
  const exportCsv = () => downloadCsv(`revenda-pro-${d.from}-a-${d.to}.csv`, [
    ["Data", "Conta", "Créditos", "Valor (R$)", "Forma"],
    ...d.statement.map((r) => [fmtDateTime(r.at), r.account, r.kind === "panel_extra" ? "Painel IPTV extra" : r.kind === "monthly" ? "Mensalidade" : r.credits, (r.amountCents / 100).toFixed(2).replace(".", ","), METHOD[r.method] || r.method]),
  ]);
  return (
    <>
      <div className="toolbar">
        {isSuper && (
          <select aria-label="Rede" value={network} onChange={(e) => setNetwork(e.target.value)}>
            {networks.map((n, i) => <option key={n.id} value={i === 0 ? "" : n.id}>Rede {n.name}</option>)}
          </select>
        )}
        <label>De <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
        <label>Até <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        {d && <button type="button" className="btn" onClick={exportCsv} disabled={!d.statement.length}>Exportar CSV</button>}
      </div>
      {loaded.error && <LoadError error={loaded.error} onRetry={loaded.reload} />}
      {!d ? <p className="muted">Carregando…</p> : (
        <>
          <Stats>
            <Stat icon="wallet" tone="ok" label="Recebido no período" value={brl(d.sales.amountCents)} hint={`${d.sales.count} venda(s), ${d.sales.credits} crédito(s)`} />
            <Stat icon="hourglass" tone="warn" label="Aguardando pagamento" value={brl(d.open.amountCents)} hint={`${d.open.count} pedido(s), ${d.open.claimed} para conferir`} />
            <Stat icon="refresh-cw" label="Créditos gastos em painéis" value={d.credits.used} />
            <Stat icon="plus" label="Créditos dados pelo admin" value={d.credits.added} hint={d.credits.removed ? `${d.credits.removed} retirado(s)` : "Sem venda registrada"} />
          </Stats>
          <Stats>
            <Stat icon="users" label="Contas" value={d.network.accounts} hint={`${d.network.masters} Master`} />
            <Stat icon="circle-check" tone="ok" label="Ativas / teste" value={`${d.network.active} / ${d.network.trial}`} hint={`${d.network.expired} vencida(s), ${d.network.blocked} bloqueada(s)`} />
            <Stat icon="tv" label="Clientes / aparelhos" value={`${d.network.clients} / ${d.network.devices}`} />
            <Stat icon="wallet" label="Mensalidade dos clientes" value={brl(d.network.clientsMonthlyCents)} hint="Previsão das revendas, não é seu caixa" />
            <Stat icon="coins" label="Créditos em carteiras" value={d.network.creditsInWallets} />
          </Stats>
          <h3>Vendas no período</h3>
          <Simple head={["Quando", "Conta", "Créditos", "Valor", "Forma"]} empty="Nenhuma venda no período." rows={d.statement.map((r) => [fmtDateTime(r.at), r.account, r.kind === "panel_extra" ? "Painel IPTV extra" : r.kind === "monthly" ? "Mensalidade" : r.credits, brl(r.amountCents), METHOD[r.method] || r.method])} />
          <h3>Últimos 12 meses</h3>
          <Simple head={["Mês", "Créditos", "Recebido"]} empty="Sem vendas ainda." rows={d.months.map((m) => [m.month.split("-").reverse().join("/"), m.credits, brl(m.amountCents)])} />
        </>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- revendas do painel antigo */

export function Legacy({ base }) {
  const loaded = useLoad(() => api(`${base}/legacy`), [base]);
  const [picked, setPicked] = useState([]);
  const [modal, setModal] = useState(false);
  const rows = loaded.data?.data ?? [];
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  return (
    <>
      <p className="muted">
        Revendas do painel antigo. Ao migrar, cada uma entra no novo painel com o <strong>mesmo e-mail e senha</strong>, levando
        a rede abaixo dela, os clientes, os aparelhos e os códigos. Ela deixa de usar o painel antigo.
      </p>
      <div className="toolbar">
        <button type="button" className="btn" onClick={() => setPicked(picked.length === rows.length ? [] : rows.map((r) => r.id))} disabled={!rows.length}>
          {picked.length === rows.length && rows.length ? "Desmarcar todas" : "Marcar todas"}
        </button>
        <button type="button" className="btn primary" disabled={!picked.length} onClick={() => setModal(true)}>Migrar {picked.length || ""} selecionada(s)</button>
      </div>
      {!loaded.data ? <p className="muted">Carregando…</p> : (
        <Simple head={["", "Revenda", "Acima dela", "Vence em", "Clientes", "Aparelhos", "Licenças em estoque"]} empty="Nenhuma revenda antiga para migrar."
          rows={rows.map((r) => [
            <input key="c" type="checkbox" aria-label={`Selecionar ${r.name}`} checked={picked.includes(r.id)} onChange={() => toggle(r.id)} style={{ width: "auto" }} />,
            <span key="n">{r.name}<div className="muted">{r.email}</div></span>, r.parentName || "—", fmtDate(r.endsAt), r.clients, r.devices, r.stock,
          ])} />
      )}
      {modal && <Import base={base} ids={picked} stock={rows.filter((r) => picked.includes(r.id)).reduce((s, r) => s + r.stock, 0)}
        onClose={() => setModal(false)} onDone={() => { setModal(false); setPicked([]); loaded.reload(); }} />}
    </>
  );
}

function Import({ base, ids, stock, onClose, onDone }) {
  const [value, setValue] = useState("0");
  const months = Number(value);
  return (
    <FormModal title={`Migrar ${ids.length} revenda(s)`} submitLabel="Migrar" success="Revendas migradas." onClose={onClose} onDone={onDone}
      valid={Number.isInteger(months) && months >= 0 && months <= 36}
      onSubmit={() => api(`${base}/legacy/import`, { method: "POST", body: { ids, months } })}>
      <p className="muted">Não há como desfazer por esta tela.{stock > 0 && <strong> Há {stock} licença(s) em estoque que o Revenda Pro não usa.</strong>}</p>
      <Field label="Meses a liberar" hint="0 mantém o vencimento atual de cada uma."><input type="number" min="0" max="36" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
    </FormModal>
  );
}
