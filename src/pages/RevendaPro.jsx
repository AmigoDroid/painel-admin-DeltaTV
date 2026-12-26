/**
 * Revenda Pro: tudo do serviço fica nesta única tela (contas, primeiros Masters e regras).
 * Para levar a outro painel de admin, bastam os três arquivos RevendaPro*.jsx + uma entrada de menu.
 */
import { useEffect, useState } from "react";
import { api, getAuth } from "../api.js";
import { AccountPanel, Finance, Legacy } from "./RevendaProControl.jsx";
import { Tickets } from "./RevendaProTickets.jsx";
import { PartnerMigration } from "./RevendaProPartnerMigration.jsx";
import { Card, FormModal, LEVEL_NAME, State, TierEditor, StepRule, ruleToForm, ruleFromForm, ruleValid, brl, tiersFromForm, tiersToForm, tiersValid } from "./RevendaProShared.jsx";
import { Icon, Sprite } from "./RevendaProIcons.jsx";
import "./revenda-pro.css";
import { Badge, Empty, Field, LoadError, Pager, PasswordInput, Table, fmtDateTime, toCents, useAction, useDebounced, useList, useLoad, useUi } from "../ui.jsx";

const brand = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#668ffb"/><path d="M16 7l9 17H7z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>')}`;

export default function RevendaPro() {
  const user = getAuth()?.user;
  const isSuper = user?.role === "superadmin";
  const base = isSuper ? "/admin/revenda-pro" : "/admin/workspace/revenda-pro";
  const [tab, setTab] = useState("accounts");
  const [open, setOpen] = useState(null);
  // Cada Admin tem a própria rede e, nela, todas as funções. Dinheiro e senha: nunca por impersonação (o servidor confere).
  const owner = !getAuth()?.impersonation;
  // O visual do Revenda Pro também vale para as janelas e avisos abertos a partir desta tela.
  useEffect(() => {
    document.body.classList.add("rp-open");
    return () => document.body.classList.remove("rp-open");
  }, []);
  const tabs = [
    ["accounts", "Contas", true, "users"],
    ["tickets", "Chamados", true, "ticket"],
    ["network", "Convite e recebimento", true, "link"],
    ["orders", "Pagamentos", true, "qr-code"],
    ["finance", "Balanço", true, "wallet"],
    ["legacy", "Revendas antigas", owner, "refresh-cw"],
    ["partners", "Migrar parceiros", owner, "refresh-cw"],
    ["settings", "Configurações", true, "settings"],
  ].filter(([, , visible]) => visible);
  const can = { manage: true, money: owner, sensitive: owner };
  return (
    <div className="rp">
      <Sprite />
      <header className="rp-head">
        <img src={brand} alt="" />
        <div><h2>Revenda Pro</h2><p>Contas, pagamentos e regras do serviço de revenda.</p></div>
      </header>
      <div className="tabs rp-tabs">
        {tabs.map(([key, label, , icon]) => (
          <button type="button" key={key} className={`tab ${tab === key ? "active" : ""}`} onClick={() => { setTab(key); setOpen(null); }}><Icon name={icon} />{label}</button>
        ))}
      </div>
      {tab === "accounts" && (open
        ? <AccountPanel base={base} id={open} isSuper={isSuper} can={can} onBack={() => setOpen(null)} />
        : <Accounts base={base} isSuper={isSuper} owner={owner} onOpen={setOpen} />)}
      {tab === "tickets" && <Tickets base={base} canManage={can.manage} onOpenAccount={(id) => { setOpen(id); setTab("accounts"); }} />}
      {tab === "finance" && <Finance base={base} isSuper={isSuper} />}
      {tab === "legacy" && <Legacy base={base} />}
      {tab === "partners" && <PartnerMigration base={base} />}
      {tab === "network" && <Network base={base} isSuper={isSuper} canPay={owner} />}
      {tab === "orders" && <Orders base={base} canDecide={owner} />}
      {tab === "settings" && <Settings base={base} isSuper={isSuper} />}
    </div>
  );
}

function Network({ base, isSuper, canPay }) {
  const loaded = useLoad(() => api(`${base}/network`), [base]);
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  if (!loaded.data) return <p className="muted">Carregando…</p>;
  return (
    <>
      <InviteCard base={base} network={loaded.data} canInvite reload={loaded.reload} />
      <PaymentForm key={loaded.data.payment.method || "none"} base={base} isSuper={isSuper} network={loaded.data} canPay={canPay} reload={loaded.reload} />
    </>
  );
}

function InviteCard({ base, network, canInvite, reload }) {
  const run = useAction();
  const { confirm } = useUi();
  const [busy, setBusy] = useState(false);
  const change = async (method, success, warning) => {
    if (warning && !(await confirm({ title: warning[0], message: warning[1], danger: true, confirmLabel: warning[0] }))) return;
    setBusy(true);
    if (await run(() => api(`${base}/network/invite`, { method }), success)) reload();
    setBusy(false);
  };
  const copy = () => run(() => navigator.clipboard.writeText(network.inviteUrl), "Link copiado.");
  return (
    <Card icon="link" title="Link de convite para Masters" narrow>
      <p className="muted">
        Quem se cadastrar por este link vira <strong>Master da sua rede</strong>, em teste grátis de {network.trialDays} dia(s)
        com até {network.trialLimit} ativações (aparelhos e clientes). Depois paga {brl(network.masterFeeCents)} de mensalidade, além dos créditos que comprar.
      </p>
      {network.inviteUrl && <Field label="Link"><input readOnly value={network.inviteUrl} onFocus={(e) => e.target.select()} /></Field>}
      {canInvite && (
        <div className="actions">
          {network.inviteUrl ? (
            <>
              <button type="button" className="btn primary" onClick={copy}><Icon name="copy" />Copiar link</button>
              <button type="button" className="btn" disabled={busy} onClick={() => change("POST", "Novo link criado.", ["Gerar novo link", "O link atual deixa de funcionar."])}>Gerar novo link</button>
              <button type="button" className="btn danger" disabled={busy} onClick={() => change("DELETE", "Link desativado.", ["Desativar link", "Ninguém mais consegue se cadastrar por ele."])}>Desativar</button>
            </>
          ) : <button type="button" className="btn primary" disabled={busy} onClick={() => change("POST", "Link criado.")}>Criar link de convite</button>}
        </div>
      )}
    </Card>
  );
}

const KEY_LABEL = { cpf_cnpj: "CPF ou CNPJ", email: "E-mail", phone: "Celular", random: "Chave aleatória" };

function PaymentForm({ base, isSuper, network, canPay, reload }) {
  const run = useAction();
  const [busy, setBusy] = useState(false);
  const p = network.payment;
  const [form, setForm] = useState({
    method: p.method || "pix_key", pixKeyType: p.pixKeyType, pixKey: p.pixKey, pixName: p.pixName, pixCity: p.pixCity,
    accessToken: "", handle: p.infinitePayHandle, apiKey: "", contact: p.contact,
  });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const save = async (event) => {
    event.preventDefault();
    const { method, contact } = form;
    const body = { method, contact: contact.trim() };
    if (method === "pix_key") Object.assign(body, { pixKeyType: form.pixKeyType, pixKey: form.pixKey.trim(), pixName: form.pixName.trim(), pixCity: form.pixCity.trim() });
    if (method === "mercadopago" && form.accessToken.trim()) body.accessToken = form.accessToken.trim();
    if (method === "infinitepay") {
      body.handle = form.handle.trim();
      if (form.apiKey.trim()) body.apiKey = form.apiKey.trim();
    }
    setBusy(true);
    if (await run(() => api(`${base}/network/payment`, { method: "PUT", body }), "Recebimento salvo.")) reload();
    setBusy(false);
  };
  return (
    <form className="card rp-card rp-narrow" onSubmit={save}>
      <h3><Icon name="wallet" />Forma de recebimento</h3>
      <p className="muted">Os Masters e revendas da sua rede pagam os créditos para você por aqui.</p>
      {!p.ready && <p className="muted"><strong>Ainda não configurada:</strong> ninguém da rede consegue comprar créditos.</p>}
      <fieldset disabled={!canPay} style={{ border: 0, padding: 0, margin: 0 }}>
        <Field label="Como receber">
          <select value={form.method} onChange={set("method")}>
            {isSuper && <option value="platform">Pix da plataforma DeltaTV</option>}
            <option value="pix_key">Minha chave Pix (eu confirmo o pagamento)</option>
            <option value="mercadopago">Mercado Pago (confirma sozinho)</option>
            <option value="infinitepay">InfinitePay (Pix ou cartão, confirma sozinho)</option>
          </select>
        </Field>
        {form.method === "platform" && !network.platformAvailable && <p className="muted">O Pix da plataforma não está ativo no servidor.</p>}
        {form.method === "pix_key" && (
          <>
            <Field label="Tipo de chave">
              <select value={form.pixKeyType} onChange={set("pixKeyType")}>
                {Object.entries(KEY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
            <Field label="Chave Pix"><input value={form.pixKey} onChange={set("pixKey")} maxLength={120} minLength={5} required /></Field>
            <Field label="Nome do recebedor"><input value={form.pixName} onChange={set("pixName")} maxLength={60} minLength={2} required /></Field>
            <Field label="Cidade"><input value={form.pixCity} onChange={set("pixCity")} maxLength={40} minLength={2} required /></Field>
          </>
        )}
        {form.method === "mercadopago" && (
          <Field label="Access Token de produção" hint={p.mercadoPagoConfigured ? "Já salvo. Preencha só para trocar." : "Mercado Pago › Seu negócio › Configurações › Credenciais."}>
            <input type="password" autoComplete="off" value={form.accessToken} onChange={set("accessToken")} required={!p.mercadoPagoConfigured} maxLength={600} />
          </Field>
        )}
        {form.method === "infinitepay" && (
          <>
            <Field label="InfiniteTag (handle)" hint="O nome de usuário da conta InfinitePay, sem o $. O Checkout Integrado precisa estar ativado nela."><input value={form.handle} onChange={set("handle")} maxLength={41} required /></Field>
            <Field label="API Key (opcional)" hint={p.infinitePayKeyConfigured ? "Já salva. Preencha só para trocar." : "Só se a sua conta InfinitePay fornecer uma."}>
              <input type="password" autoComplete="off" value={form.apiKey} onChange={set("apiKey")} maxLength={600} />
            </Field>
          </>
        )}
        <Field label="Contato do suporte da sua rede (opcional)" hint="Aparece no painel dos seus Masters e revendas."><input value={form.contact} onChange={set("contact")} maxLength={200} /></Field>
      </fieldset>
      {canPay
        ? <div className="actions"><button className="btn primary" disabled={busy}>{busy ? "Salvando…" : "Salvar recebimento"}</button></div>
        : <p className="muted">Seu acesso não permite alterar o recebimento.</p>}
    </form>
  );
}

const ORDER = { pending: ["pending", "Aguardando"], claimed: ["review", "Disse que pagou"], paid: ["paid", "Pago"], rejected: ["failed", "Recusado"], cancelled: ["cancelled", "Cancelado"], expired: ["expired", "Expirado"] };

function Orders({ base, canDecide }) {
  const run = useAction();
  const { confirm } = useUi();
  const list = useList(`${base}/orders`);
  const decide = async (order, approve) => {
    const answer = await confirm({
      title: approve ? "Confirmar pagamento" : "Recusar pedido",
      message: approve
        ? `Confira na sua conta se entraram ${brl(order.amountCents)} de ${order.partnerName}. ${order.kind === "monthly" ? "O painel é renovado" : `Os ${order.credits} crédito(s) são liberados`} na hora.`
        : `O pedido de ${order.partnerName} não libera créditos.`,
      reason: approve ? undefined : "required", danger: !approve, confirmLabel: approve ? "Recebi o pagamento" : "Recusar",
    });
    if (!answer) return;
    const ok = await run(() => api(`${base}/orders/${order.id}/${approve ? "confirm" : "reject"}`, { method: "POST", body: approve ? undefined : { reason: answer.reason } }),
      approve ? "Créditos liberados." : "Pedido recusado.");
    if (ok) list.reload();
  };
  return (
    <>
      <p className="muted">
        Pedidos pagos direto para você, pelas contas do topo da rede. Cada Master confirma os da própria rede. Pix na chave: confira no banco e confirme. Mercado Pago e InfinitePay confirmam sozinhos (se a InfinitePay não avisar, confira no app dela e confirme aqui).
        Vendas pelo Pix da plataforma aparecem no financeiro da DeltaTV.
        {list.meta?.waiting > 0 && <> <strong>{list.meta.waiting} aguardando sua confirmação.</strong></>}
      </p>
      <Table>
        <thead><tr><th>Quando</th><th>Conta</th><th>Créditos</th><th>Valor</th><th>Forma</th><th>Situação</th><th>Ações</th></tr></thead>
        <tbody>
          {list.data.map((o) => (
            <tr key={o.id}>
              <td>{fmtDateTime(o.createdAt)}</td>
              <td>{o.partnerName}<div className="muted">{o.partnerEmail}</div></td>
              <td>{o.kind === "monthly" ? `Mensalidade (${o.credits} mês/meses)` : o.credits}</td>
              <td>{brl(o.amountCents)}</td>
              <td>{{ pix_key: "Chave Pix", mercadopago: "Mercado Pago", infinitepay: "InfinitePay" }[o.method]}</td>
              <td><Badge status={ORDER[o.status]?.[0] || o.status} label={ORDER[o.status]?.[1]} />{o.note && <div className="muted">{o.note}</div>}</td>
              <td className="actions">
                {canDecide && o.method !== "mercadopago" && ["pending", "claimed"].includes(o.status) && (
                  <>
                    <button type="button" className="btn primary" onClick={() => decide(o, true)}>Confirmar</button>
                    <button type="button" className="btn" onClick={() => decide(o, false)}>Recusar</button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Empty loading={list.loading} error={list.error} count={list.data.length} />
      <Pager meta={list.meta} onPage={list.setPage} />
    </>
  );
}


function Accounts({ base, isSuper, owner, onOpen }) {
  const list = useList(`${base}/accounts`);
  const { filter } = list;
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [creating, setCreating] = useState(false);
  const dq = useDebounced(q);
  useEffect(() => { filter({ q: dq || undefined, role: role || undefined }); }, [dq, role]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <p className="muted">
        Serviço separado, com painel próprio{list.meta?.panelUrl && <>: <a href={list.meta.panelUrl} target="_blank" rel="noopener noreferrer">{list.meta.panelUrl}</a></>}.
        Crie o primeiro Master aqui ou envie o link de convite. Use Gerenciar para controlar cada conta.
      </p>
      <div className="toolbar rp-toolbar">
        <label className="rp-search"><Icon name="search" /><input placeholder="Buscar por nome ou e-mail" aria-label="Buscar conta" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="Tipo de conta" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Todas as contas</option>
          <option value="master">Podem criar revendas</option>
          <option value="reseller">Criação bloqueada</option>
        </select>
        <button type="button" className="btn primary" onClick={() => setCreating(true)}><Icon name="user-plus" />Criar Master</button>
      </div>
      <Table>
        <thead><tr><th>Conta</th><th>Tipo</th><th>Situação</th><th>Vence em</th><th>Créditos</th><th>Clientes</th><th>Aparelhos</th><th>Ações</th></tr></thead>
        <tbody>
          {list.data.map((a) => (
            <tr key={a.id}>
              <td>{a.name}<div className="muted">{a.email}</div></td>
              <td>{LEVEL_NAME[a.level]}{a.parentName && <div className="muted">de {a.parentName}</div>}{a.role !== "master" && <div className="muted">criação bloqueada</div>}</td>
              <td><State account={a} /></td>
              <td>{fmtDateTime(a.endsAt)}</td>
              <td>{a.credits}{a.customPriceCents != null && <div className="muted">crédito a {brl(a.customPriceCents)}</div>}{a.customPriceTiers && <div className="muted">faixas próprias</div>}{a.customFeeCents != null && <div className="muted">mensalidade {brl(a.customFeeCents)}</div>}</td>
              <td>{a.clients}{a.clientLimit != null && `/${a.clientLimit}`}</td>
              <td>{a.devices}</td>
              <td className="actions"><button type="button" className="btn" onClick={() => onOpen(a.id)}>Gerenciar</button></td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Empty loading={list.loading} error={list.error} count={list.data.length} />
      <Pager meta={list.meta} onPage={list.setPage} />
      {creating && <NewMaster base={base} canGrant={isSuper || owner} onClose={() => setCreating(false)} onDone={() => { setCreating(false); list.reload(); }} />}
    </>
  );
}

function NewMaster({ base, canGrant, onClose, onDone }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "", months: "1" });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const months = canGrant ? Number(form.months) : 0;
  const valid = form.name.trim().length >= 2 && form.email.includes("@") && form.password.length >= 8 &&
    (!form.phone.trim() || form.phone.trim().length >= 8) && Number.isInteger(months) && months >= 0 && months <= 36;
  return (
    <FormModal title="Criar Master do Revenda Pro" submitLabel="Criar Master" valid={valid} success="Master criado." onClose={onClose} onDone={onDone}
      onSubmit={() => api(`${base}/masters`, { method: "POST", body: {
        name: form.name.trim(), email: form.email.trim(), password: form.password, months, phone: form.phone.trim() || undefined,
      } })}>
      <Field label="Nome"><input value={form.name} onChange={set("name")} maxLength={160} required /></Field>
      <Field label="E-mail de acesso" hint="Precisa ser um e-mail que ainda não tem conta."><input type="email" value={form.email} onChange={set("email")} required /></Field>
      <Field label="Senha (mínimo 8 caracteres)"><PasswordInput value={form.password} onChange={set("password")} autoComplete="new-password" minLength={8} required /></Field>
      <Field label="WhatsApp (opcional)"><input value={form.phone} onChange={set("phone")} maxLength={40} /></Field>
      {canGrant
        ? <Field label="Meses liberados" hint="0 cria em teste grátis. Para o Master já criar revendas, libere pelo menos 1 mês."><input type="number" min="0" max="36" value={form.months} onChange={set("months")} /></Field>
        : <p className="muted">A conta começa em teste grátis. Para liberar meses, abra a conta depois de criar.</p>}
    </FormModal>
  );
}

function Settings({ base, isSuper }) {
  const loaded = useLoad(() => api(`${base}/settings`), [base]);
  if (loaded.error) return <LoadError error={loaded.error} onRetry={loaded.reload} />;
  if (!loaded.data) return <p className="muted">Carregando…</p>;
  return <SettingsForm base={base} isSuper={isSuper} initial={loaded.data} />;
}

function SettingsForm({ base, isSuper, initial }) {
  const run = useAction();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    price: (initial.priceCents / 100).toFixed(2).replace(".", ","), fee: (initial.masterFeeCents / 100).toFixed(2).replace(".", ","), trialDays: initial.trialDays,
    minCredits: initial.minCredits ?? 1, trialClientLimit: initial.trialClientLimit, graceDays: initial.graceDays, supportContact: initial.supportContact,
  });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const [tiers, setTiers] = useState(() => tiersToForm(initial.priceTiers));
  const [rule, setRule] = useState(() => ruleToForm({ mode: initial.stepMode, value: initial.stepValue, maxCents: initial.maxPriceCents }));
  const [free, setFree] = useState(Boolean(initial.resellerPricing));
  const priceCents = toCents(form.price) || 0;
  const ruleOk = ruleValid(rule, toCents, priceCents, free);
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    const step = ruleFromForm(rule, toCents);
    await run(() => api(`${base}/settings`, { method: "PUT", body: {
      priceCents: toCents(form.price), masterFeeCents: toCents(form.fee), priceTiers: tiersFromForm(tiers, toCents),
      stepMode: step.mode, stepValue: step.value, maxPriceCents: step.maxCents, resellerPricing: free, trialDays: Number(form.trialDays), trialClientLimit: Number(form.trialClientLimit), minCredits: Number(form.minCredits),
      graceDays: Number(form.graceDays), supportContact: form.supportContact.trim(),
    } }), "Regras salvas.");
    setBusy(false);
  };
  return (
    <form className="card rp-card rp-narrow" onSubmit={save}>
      <h3><Icon name="settings" />{isSuper ? "Regras da rede DeltaTV" : "Regras da sua rede"}</h3>
      <p className="muted">{isSuper
        ? "Valem para a rede DeltaTV e para as redes de Admin que ainda não salvaram as próprias."
        : "Preços e regras só da sua rede, separados da rede DeltaTV. Até você salvar, ela segue os valores mostrados."}</p>
      <Field label="Valor do crédito (R$)" hint={rule.mode === "off" ? "Quanto uma revenda paga por 1 crédito de quem está acima. 1 crédito = 1 mês do painel de uma revenda abaixo dela." : "Quanto o Master principal paga a você por 1 crédito. Para baixo, sobe conforme os degraus."}><input inputMode="decimal" value={form.price} onChange={set("price")} required /></Field>
      <TierEditor rows={tiers} onChange={setTiers} toCents={toCents} base={priceCents} was={initial.priceCents} />
      <div className="rp-tiers">
        <strong>Preço na rede, degrau por degrau</strong>
        <p className="muted">Você vende por um valor e ele sobe em cada degrau: a diferença é o lucro de quem vende.{tiers.length > 0 ? " As faixas por quantidade sobem junto." : ""}</p>
        <StepRule form={rule} onChange={setRule} toCents={toCents} base={priceCents} tiers={tiersFromForm(tiers, toCents)} fee={toCents(form.fee)} needsCap={free} />
        <label className="rp-check"><input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
          <span>Liberar todas as revendas para definir os próprios preços<small className="muted">Cada uma define o lucro e as faixas por quantidade dela. Desligado, você ainda pode liberar uma por uma, em Contas. Ninguém passa do preço máximo.</small></span></label>
      </div>
      <Field label="Compra mínima de créditos" hint="Vale para toda a rede, em qualquer nível, na compra e no repasse de créditos. 1 = sem mínimo. Não vale para mensalidade nem renovação."><input type="number" min="1" max="1000" value={form.minCredits} onChange={set("minCredits")} required /></Field>
      <Field label="Mensalidade do painel (R$)" hint="Valor que toda revenda paga a quem está acima para manter o próprio painel (o Master principal paga a você). Os créditos têm outro valor."><input inputMode="decimal" value={form.fee} onChange={set("fee")} required /></Field>
      <Field label="Dias de teste grátis"><input type="number" min="1" max="30" value={form.trialDays} onChange={set("trialDays")} required /></Field>
      <Field label="Ativações no teste" hint="Limite de aparelhos e de clientes de quem está em teste."><input type="number" min="1" max="1000" value={form.trialClientLimit} onChange={set("trialClientLimit")} required /></Field>
      <Field label="Dias de carência depois de vencer"><input type="number" min="0" max="27" value={form.graceDays} onChange={set("graceDays")} required /></Field>
      <Field label="Contato do suporte" hint="Aparece na ajuda do painel Revenda Pro (WhatsApp, e-mail ou link)."><input value={form.supportContact} onChange={set("supportContact")} maxLength={200} /></Field>
      <div className="actions"><button className="btn primary" disabled={busy || !tiersValid(tiers, toCents) || !ruleOk}>{busy ? "Salvando…" : "Salvar"}</button></div>
    </form>
  );
}
