import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { downloadBackup, fmtSize, joinParts, setRestore, uploadBackup, waitJob } from "../backup-api.js";
import { Badge, Field, LoadError, Modal, PasswordInput, fmtDateTime, useAction, useUi } from "../ui.jsx";
import "../backup.css";

const KIND = { auto: "Automático", manual: "Feito por você", enviado: "Enviado", antes: "Cópia de antes da restauração" };
const DONE = { backup: "Backup pronto.", mail: "E-mail enviado.", drive: "Backup guardado no Google Drive." };
const DOING = { backup: "Fazendo o backup", mail: "Enviando por e-mail", drive: "Enviando ao Google Drive", check: "Conferindo o arquivo", restore: "Restaurando o servidor" };
const MISSING = {
  old: "Atualize o código do script para o backup ir inteiro e cada dia ter a sua pasta.",
  api: "Backup grande ainda vai dividido: no editor do script, em Serviços, adicione o Drive API. Depois clique em Conferir.",
  permission: "Backup grande ainda vai dividido: falta uma permissão no Google. Clique em Atualizar script e siga os passos.",
  link: "Backup grande ainda vai dividido: falta uma permissão no Google. Clique em Dar permissão, marque todas as caixinhas e depois em Conferir. Se abrir uma página de erro, há mais de uma conta Google aberta: clique em Atualizar script e veja como fazer.",
};
const WAY = { mail: "E-mail", drive: "Google Drive" };
const fmtSecs = (n) => (n < 60 ? `${n} s` : `${Math.floor(n / 60)} min ${n % 60} s`);
const madeAt = (name) => { const m = /^deltatv-(\d{4})-(\d\d)-(\d\d)-(\d\d)-(\d\d)/.exec(name); return m ? `${m[3]}/${m[2]}/${m[1]}, ${m[4]}:${m[5]}` : name; };
const num = (n) => Number(n || 0).toLocaleString("pt-BR"); const DAY = 86_400_000;
const Account = ({ value, onChange }) => <Field label="Senha da sua conta neste painel"><input type="password" autoComplete="current-password" value={value} onChange={(e) => onChange(e.target.value)} /></Field>;

/** Criar ou trocar a senha que tranca os backups. */
function PasswordForm({ first, onSaved, submit }) {
  const [v, setV] = useState({ a: "", b: "", account: "", noted: false }); const [busy, setBusy] = useState(false); const run = useAction(); const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const differ = v.b && v.a !== v.b; const ready = v.a.length >= 10 && v.a === v.b && v.account && v.noted;
  const save = async (e) => { e.preventDefault(); setBusy(true); const r = await run(() => api("/admin/backup/config", { method: "PUT", body: { password: v.a, accountPassword: v.account } }), "Senha do backup salva."); setBusy(false); if (r) onSaved(r); };
  return (
    <form className="bk-form" onSubmit={save}>
      <Field label="Senha do backup" hint="Pelo menos 10 caracteres."><PasswordInput value={v.a} onChange={(e) => set("a")(e.target.value)} aria-label="Senha do backup" /></Field>
      <Field label="Repita a senha do backup" hint={differ ? "As senhas estão diferentes." : undefined}><PasswordInput value={v.b} onChange={(e) => set("b")(e.target.value)} aria-label="Repita a senha do backup" /></Field>
      <Account value={v.account} onChange={set("account")} />
      <label className="bk-check"><input type="checkbox" checked={v.noted} onChange={(e) => set("noted")(e.target.checked)} /><span>Anotei a senha do backup fora desta VPS. Sem ela ninguém abre o arquivo.</span></label>
      {!first && <p className="muted">Os backups já feitos continuam com a senha antiga.</p>}
      <button className="btn primary" disabled={!ready || busy}>{busy ? "Salvando…" : submit}</button>
    </form>
  );
}

function AccountModal({ title, text, button, danger, action, onClose }) {
  const [account, setAccount] = useState(""); const [busy, setBusy] = useState(false); const run = useAction();
  const go = async (e) => { e.preventDefault(); setBusy(true); const r = await run(() => action(account)); setBusy(false); if (r) onClose(r); };
  return <Modal title={title} onClose={() => onClose(null)}><form className="bk-form" onSubmit={go}><p>{text}</p><Account value={account} onChange={setAccount} /><button className={`btn ${danger ? "danger" : "primary"}`} disabled={!account || busy}>{busy ? "Aguarde…" : button}</button></form></Modal>;
}

/** Liga o Google Drive sem conta no Google Cloud: um script na conta do dono recebe o arquivo e guarda na pasta dele. */
function DriveModal({ update, onClose }) {
  const [code, setCode] = useState(""); const [copied, setCopied] = useState(false); const [v, setV] = useState({ url: "", account: "" }); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const box = useRef(null);
  useEffect(() => { let live = true; api("/admin/backup/drive").then((r) => live && setCode(r.code), (e) => live && setError(e.message)); return () => { live = false; }; }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(code); } catch { box.current?.select(); document.execCommand?.("copy"); } setCopied(true); };
  const save = async (e) => { e.preventDefault(); setError(""); setBusy(true); try { onClose(await api("/admin/backup/drive", { method: "PUT", body: { url: v.url.trim(), accountPassword: v.account } })); } catch (x) { setError(x.message); setBusy(false); } };
  return (
    <Modal title={update ? "Atualizar o Google Drive" : "Ligar o Google Drive"} onClose={() => onClose(null)}>
      <form className="bk-form" onSubmit={save}>
        <p>{update ? "Faça pelo computador, na mesma conta Google de antes." : "Faça pelo computador, entrando na conta Google que vai guardar os backups."}</p>
        <p className="bk-alert">Tem mais de uma conta Google aberta no navegador? Faça a parte do Google numa <b>janela anônima</b>, só com essa conta. Com duas abertas, o Google não mostra o pedido de permissão.</p>
        <ol className="bk-steps">
          <li><button type="button" className="btn sm" disabled={!code} onClick={copy}>{copied ? "Código copiado" : "Copiar código"}</button><textarea ref={box} className="bk-code" readOnly value={code} aria-label="Código do script" onFocus={(e) => e.target.select()} /></li>
          <li>{update ? <>Abra <a href="https://script.google.com/home" target="_blank" rel="noopener noreferrer">script.google.com</a> e entre no projeto que você já criou. Apague todo o código, cole o novo e salve.</> : <>Abra <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">script.google.com</a>, apague o que estiver no editor, cole o código e salve.</>}</li>
          <li>Na lateral esquerda, em <b>Serviços</b>, clique no <b>+</b>, escolha <b>Drive API</b> e clique em <b>Adicionar</b>.</li>
          <li>Clique em <b>Implantar → Nova implantação</b>. Na engrenagem, escolha <b>App da Web</b>.</li>
          <li>Em <b>Executar como</b>, deixe <b>Eu</b>. Em <b>Quem pode acessar</b>, escolha <b>Qualquer pessoa</b>. Clique em <b>Implantar</b>. Se aparecer <b>Autorizar acesso</b>, clique em <b>Avançado</b>, <b>Acessar</b> e marque <b>todas as caixinhas</b>.</li>
          <li>Copie o endereço {update ? "novo, " : ""}que termina em <b>/exec</b>{update ? "," : ""} e cole aqui.</li>
        </ol>
        <Field label="Endereço do script"><input value={v.url} inputMode="url" autoComplete="off" placeholder="https://script.google.com/macros/s/…/exec" onChange={(e) => setV((o) => ({ ...o, url: e.target.value }))} /></Field>
        <Account value={v.account} onChange={(account) => setV((o) => ({ ...o, account }))} />
        {error && <p className="bk-alert" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy || !v.url.trim() || !v.account}>{busy ? "Testando com o Google…" : update ? "Testar e salvar" : "Testar e ligar"}</button>
      </form>
    </Modal>
  );
}

/** 1) abre o arquivo e mostra o que tem; 2) confirma. Nada muda no servidor antes do último botão. */
function RestoreModal({ file, ready, onClose }) {
  const [password, setPassword] = useState(""); const [step, setStep] = useState(""); const [info, setInfo] = useState(null); const [error, setError] = useState(""); const [v, setV] = useState({ mode: "", word: "", account: "" }); const [busy, setBusy] = useState(false); const stop = useRef(null);
  useEffect(() => () => stop.current?.abort(), []); const set = (k) => (x) => setV((o) => ({ ...o, [k]: x })); const own = ready && file.kind !== "enviado";
  const check = async (e) => {
    e.preventDefault(); setError(""); setStep("Abrindo e conferindo o arquivo"); stop.current = new AbortController();
    try { await api(`/admin/backup/files/${file.name}/check`, { method: "POST", body: { password } }); setInfo(await waitJob(setStep, stop.current.signal)); } catch (x) { if (!x.aborted) setError(x.message); } setStep("");
  };
  const restore = async (e) => {
    e.preventDefault(); setError(""); setBusy(true);
    try { const { ticket } = await api("/admin/backup/restore", { method: "POST", body: { checkId: info.checkId, accountPassword: v.account, confirmation: v.word, test: v.mode === "test" } }); setRestore({ ticket }); onClose(); } catch (x) { setError(x.message); setBusy(false); }
  };
  return (
    <Modal title="Restaurar backup" onClose={onClose}>
      {!info ? (
        <form className="bk-form" onSubmit={check}>
          <p>Backup de <b>{fmtDateTime(file.createdAt)}</b>, {fmtSize(file.size)}. Primeiro o arquivo é aberto e conferido; nada muda ainda.</p>
          <Field label="Senha do backup" hint={own ? "Deixe vazio para usar a senha atual deste servidor." : "É a senha criada no servidor de onde veio o arquivo."}><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Senha do backup" /></Field>
          {error && <p className="bk-alert" role="alert">{error}</p>}
          <button className="btn primary" disabled={!!step || (!own && !password)}>{step ? `${step}…` : "Conferir arquivo"}</button>
        </form>
      ) : (
        <form className="bk-form" onSubmit={restore}>
          <dl className="bk-sum"><div><dt>Backup de</dt><dd>{fmtDateTime(info.createdAt)}</dd></div><div><dt>Revendas</dt><dd>{num(info.counts.revendas)}</dd></div><div><dt>Clientes</dt><dd>{num(info.counts.clientes)}</dd></div><div><dt>TVs</dt><dd>{num(info.counts.tvs)}</dd></div><div><dt>Licenças</dt><dd>{num(info.counts.licencas)}</dd></div></dl>
          <p className="bk-alert">Tudo que está neste servidor agora será trocado por isso, inclusive os logins. O que foi feito depois de {fmtDateTime(info.createdAt)} não volta.</p>
          {info.pending > 0 && <p className="muted">O backup é de uma versão anterior. O banco será atualizado sozinho.</p>}
          <fieldset className="bk-modes"><legend>Este servidor vai…</legend>
            <label><input type="radio" name="mode" checked={v.mode === "main"} onChange={() => set("mode")("main")} /><span><b>Ser o principal</b><small>Liga tudo. Desligue o servidor antigo antes, para os clientes não receberem mensagem em dobro.</small></span></label>
            <label><input type="radio" name="mode" checked={v.mode === "test"} onChange={() => set("mode")("test")} /><span><b>Só testar o backup</b><small>Não manda mensagem nem renova ninguém. O servidor antigo continua valendo.</small></span></label>
          </fieldset>
          <Field label="Digite RESTAURAR para confirmar"><input value={v.word} autoCapitalize="characters" autoComplete="off" onChange={(e) => set("word")(e.target.value.toUpperCase())} /></Field>
          <Account value={v.account} onChange={set("account")} />
          {error && <p className="bk-alert" role="alert">{error}</p>}
          <button className="btn danger" disabled={busy || !v.mode || v.word !== "RESTAURAR" || !v.account}>{busy ? "Começando…" : "Restaurar este servidor"}</button>
        </form>
      )}
    </Modal>
  );
}

/** O que o servidor está fazendo agora, inclusive quando é o automático. Com mais de uma parte a barra mostra a conta; com uma só, mostra que está andando. */
function Running({ job }) {
  const known = Number.isFinite(job.percent);
  return (
    <section className="card bk-run" role="status">
      <div className="bk-run-top"><b>{DOING[job.type]}</b><span className="muted">{job.auto ? "automático · " : ""}{fmtSecs(job.seconds)}</span></div>
      <div className={`bk-bar${known ? "" : " moving"}`} role="progressbar" aria-label={DOING[job.type]} {...(known ? { "aria-valuenow": job.percent, "aria-valuemin": 0, "aria-valuemax": 100 } : {})}><i style={known ? { width: `${Math.max(4, job.percent)}%` } : undefined} /></div>
      <span className="muted">{job.step}{known ? ` · ${job.percent}%` : "…"}{WAY[job.type] && job.seconds > 40 ? " Pode levar alguns minutos." : ""}</span>
    </section>
  );
}

function History({ sends }) {
  const [all, setAll] = useState(false); const list = all ? sends : sends.slice(0, 6);
  return (
    <section className="card"><h3>Histórico de envios</h3>
      {sends.length === 0 ? <p className="muted">Nenhum envio registrado ainda.</p> : (
        <ul className="bk-list">{list.map((x) => (
          <li key={x.id}><div><b>{WAY[x.way]} · {fmtDateTime(x.at)}</b><span className="muted">Backup de {madeAt(x.name)} · {fmtSize(x.size)}{x.parts > 1 ? ` em ${x.parts} partes` : ""} · levou {fmtSecs(x.seconds)}{x.auto ? " · automático" : ""}</span></div>
            <Badge status={x.ok ? "active" : "blocked"} label={x.ok ? "Enviado" : "Falhou"} />{x.error && <p className="bk-alert">{x.error}</p>}</li>))}</ul>
      )}
      {sends.length > 6 && <button className="btn sm" onClick={() => setAll(!all)}>{all ? "Mostrar menos" : `Ver os ${sends.length}`}</button>}
    </section>
  );
}

export default function Backup() {
  const [data, setData] = useState(null); const [error, setError] = useState(""); const [job, setJob] = useState(null); const [packages, setPackages] = useState(false); const [sent, setSent] = useState(null); const [modal, setModal] = useState(null); const pick = useRef(null); const stop = useRef(null); const seen = useRef(null); const run = useAction(); const { toast } = useUi();
  const load = useCallback(async () => { try { const d = await api("/admin/backup"); setData(d); setError(""); return d; } catch (e) { setError(e.message); return null; } }, []);
  /** Recebe o trabalho atual do servidor. Quando um que estava andando termina, avisa e atualiza a tela. */
  const receive = useCallback((j) => {
    const old = seen.current; seen.current = j; setJob(j); if (old?.state !== "running" || (j?.id === old.id && j.state === "running")) return; void load();
    if (!j) toast("O servidor reiniciou no meio. Confira a lista e tente de novo.", "bad"); else if (j.id === old.id && DONE[j.type]) toast(j.state === "done" ? DONE[j.type] : j.error, j.state === "done" ? "ok" : "bad");
  }, [load, toast]);
  useEffect(() => {
    let live = true; let timer;
    const tick = async () => { if (!document.hidden) { try { const { job: j } = await api("/admin/backup/job"); if (live) receive(j); } catch { /* servidor ocupado ou fora: tenta de novo */ } } if (live) timer = setTimeout(tick, seen.current?.state === "running" ? 1000 : 4000); };
    void load().then(() => live && tick()); return () => { live = false; clearTimeout(timer); stop.current?.abort(); };
  }, [load, receive]);
  const unsure = data?.drive.on && ["api", "permission"].includes(data.drive.mode) && !data.drive.link; const asked = useRef(false);
  useEffect(() => { if (!unsure || asked.current) return; asked.current = true; api("/admin/backup/drive/check", { method: "POST", body: {} }).then(setData, () => {}); }, [unsure]); // ao abrir a tela, pergunta ao script o que falta de verdade
  useEffect(() => { if (sent === null) return undefined; const hold = (e) => e.preventDefault(); window.addEventListener("beforeunload", hold); return () => window.removeEventListener("beforeunload", hold); }, [sent]);
  if (!data) return error ? <LoadError error={error} onRetry={load} /> : <p className="muted">Carregando…</p>;

  const begin = async (path, body = {}) => { const r = await run(() => api(path, { method: "POST", body })); if (r?.job) receive(r.job); };
  const make = () => begin("/admin/backup/run", { packages });
  const checkDrive = async () => { const r = await run(() => api("/admin/backup/drive/check", { method: "POST", body: {} })); if (!r) return; setData(r); toast(r.drive.mode === "whole" ? "Tudo certo: o backup agora vai inteiro." : "Ainda falta um passo. Veja o aviso.", r.drive.mode === "whole" ? "ok" : "bad"); };
  const take = async (f) => { if (await run(() => downloadBackup(f.name), "O download começou.")) void load(); };
  const out = (f, way) => begin(`/admin/backup/files/${f.name}/send/${way}`);
  const send = async (e) => {
    const files = [...(e.target.files || [])]; e.target.value = ""; if (!files.length) return; const file = await run(async () => joinParts(files)); if (!file) return; setSent(0); const control = new AbortController(); stop.current = control;
    const r = await run(async () => { try { return await uploadBackup(file, { onProgress: setSent, signal: control.signal }); } catch (x) { if (x.aborted) return "cancelado"; throw x; } }); setSent(null);
    if (r?.name) { const d = await load(); const f = d?.files.find((x) => x.name === r.name); if (f) setModal({ type: "restore", file: f }); }
  };
  const own = data.files.filter((f) => f.kind === "auto" || f.kind === "manual"); const last = data.last || own[0]; const here = last && data.files.some((f) => f.name === last.name); const inDrive = last && data.sends.some((x) => x.way === "drive" && x.ok && x.name === last.name); const left = Math.max(...[data.lastDownload?.at, data.mail.sentAt, data.drive.sentAt].map((x) => Date.parse(x) || 0)); const away = Date.now() - left; const canMail = data.mail.configured && data.mail.to.length > 0;
  const ways = [canMail && "mail", data.drive.on && "drive"].filter(Boolean); const sentAt = (x) => (x.sentAt ? ` · último envio: ${fmtDateTime(x.sentAt)}` : ""); const failed = data.lastAuto && !data.lastAuto.ok && data.auto;
  const running = job?.state === "running"; const busy = running || sent !== null;
  return (
    <div className="bk">
      <div className="page-head"><h2>Backup e restauração</h2></div>
      {!data.automation && <section className="card bk-note warn"><div><b>Servidor de teste: automações paradas</b><p className="muted">Não manda mensagem, não renova e não faz backup sozinho. Ligue quando este for o servidor principal e o antigo estiver desligado.</p></div><button className="btn primary" onClick={() => setModal({ type: "automation" })}>Ligar automações</button></section>}
      {data.lastRestore?.state === "error" && Date.now() - Date.parse(data.lastRestore.at) < DAY && <section className="card bk-note bad"><div><b>A última restauração não terminou</b><p className="muted">{data.lastRestore.error}</p></div></section>}

      {running && <Running job={job} />}

      {!data.ready ? (
        <section className="card"><h3>Ativar o backup</h3><p className="muted">Crie uma senha para trancar os arquivos. Depois disso, o servidor faz um backup por dia, de madrugada, e manda para o seu e-mail.</p><PasswordForm first submit="Ativar e fazer o primeiro backup" onSaved={(d) => { setData(d); void make(); }} /></section>
      ) : (
        <section className="card">
          <div className="bk-top">
            <div><small className="muted">Último backup</small><strong>{last ? fmtDateTime(last.createdAt) : "Nenhum ainda"}</strong><span className="muted">{last ? `${fmtSize(last.size)} · ` : ""}{inDrive ? "guardado no Google Drive · " : here ? "guardado nesta VPS · " : ""}{data.auto ? "automático todo dia, de madrugada" : "automático desligado"}</span></div>
            <button className="btn primary" disabled={busy} onClick={make}>Fazer backup agora</button>
          </div>
          {data.sizes.packages > 0 && <label className="bk-check"><input type="checkbox" checked={packages} disabled={busy} onChange={(e) => setPackages(e.target.checked)} /><span>Incluir os arquivos dos apps da loja (mais {fmtSize(data.sizes.packages)}). O automático vai sem eles.</span></label>}
          {failed && <p className="bk-alert">O backup automático falhou: {data.lastAuto.error}</p>}
          {last && away > 7 * DAY && <p className="bk-alert">{left ? `Faz ${Math.floor(away / DAY)} dias que nenhum backup sai desta VPS.` : "Nenhum backup saiu desta VPS ainda."} Se ela for perdida, os arquivos se perdem junto.</p>}
        </section>
      )}

      {data.ready && (
        <section className="card"><h3>Cópias fora desta VPS</h3><p className="muted">{data.auto ? data.drive.on ? "O backup da madrugada vai para os dois. O que você faz na hora vai só para o Google Drive." : "Vão sozinhas, depois do backup da madrugada." : "O automático está desligado: só vai o que você enviar pela lista."}</p>
          <ul className="bk-list">
            <li><div><b>E-mail</b><span className="muted">{!data.mail.on ? "Desligado" : canMail ? `${data.mail.to.join(", ")}${sentAt(data.mail)}` : data.mail.configured ? "A conta do superadmin não tem um e-mail válido." : "Falta configurar o envio de e-mail no servidor (SMTP_HOST e MAIL_FROM no .env)."}</span></div>
              <button className="btn sm" onClick={() => setModal({ type: "mail" })}>{data.mail.on ? "Desligar" : "Ligar"}</button>
              {data.mail.on && canMail && data.mail.error && <p className="bk-alert">O último envio falhou. {data.mail.error}</p>}</li>
            <li><div><b>Google Drive</b><span className="muted">{data.drive.on ? `Pasta Backups DeltaTV${data.drive.mode === "whole" ? ", separada por dia" : ""}, guarda 30 dias${sentAt(data.drive)}. Depois de enviado, o arquivo sai desta VPS.` : "Desligado. Não precisa de conta no Google Cloud."}</span></div>
              <button className="btn sm" onClick={() => setModal({ type: data.drive.on ? "drive-off" : "drive" })}>{data.drive.on ? "Desligar" : "Ligar"}</button>
              {data.drive.on && data.drive.error && <p className="bk-alert">O último envio falhou. {data.drive.error}</p>}
              {data.drive.on && data.drive.mode !== "whole" && <div className="bk-alert bk-fix"><span>{MISSING[data.drive.link ? "link" : data.drive.mode] || MISSING.old}</span><div className="bk-actions">
                {data.drive.link && <a className="btn sm primary" href={data.drive.link} target="_blank" rel="noopener noreferrer">Dar permissão</a>}
                {data.drive.mode !== "old" && <button className="btn sm" onClick={checkDrive}>Conferir</button>}
                <button className="btn sm" onClick={() => setModal({ type: "drive", update: true })}>Atualizar script</button></div></div>}</li>
          </ul>
        </section>
      )}
      {data.ready && <History sends={data.sends} />}

      {(data.files.length > 0 || data.drive.on) && (
        <section className="card"><h3>Backups neste servidor</h3>
          {data.files.length === 0 && <p className="muted">Nenhum arquivo aqui: os backups estão no Google Drive.</p>}
          <ul className="bk-list">{data.files.map((f) => (
            <li key={f.name}><div><b>{fmtDateTime(f.createdAt)}</b><span className="muted">{KIND[f.kind]} · {fmtSize(f.size)}{f.packages ? " · com os apps" : ""}</span></div>
              <div className="bk-actions"><button className="btn sm" onClick={() => take(f)}>Baixar</button>{ways.length > 0 && <button className="btn sm" disabled={busy} onClick={() => (ways.length > 1 ? setModal({ type: "send", file: f }) : out(f, ways[0]))}>{ways.length > 1 ? "Enviar" : ways[0] === "mail" ? "Enviar por e-mail" : "Enviar ao Drive"}</button>}<button className="btn sm" disabled={busy} onClick={() => setModal({ type: "restore", file: f })}>Restaurar</button><button className="btn sm danger" disabled={busy} onClick={() => setModal({ type: "delete", file: f })}>Apagar</button></div></li>))}</ul>
          <p className="muted">{data.drive.on ? "Aqui fica só o que ainda não foi para o Google Drive." : "Ficam os 7 últimos automáticos e os 5 últimos feitos por você."} Espaço livre no disco: {fmtSize(data.free)}.</p>
        </section>
      )}

      <section className="card"><h3>Restaurar de um arquivo</h3>
        <p className="muted">Serve para este servidor ou para uma VPS nova com o DeltaTV já instalado. Baixe o arquivo do Google Drive ou do e-mail e envie aqui. Se ele veio em partes, selecione todas juntas. Voltam o banco inteiro, as imagens, as chaves e os logins.</p>
        <input ref={pick} type="file" accept=".dtvbackup" multiple hidden onChange={send} />
        {sent === null ? <button className="btn" disabled={busy} onClick={() => pick.current.click()}>Enviar arquivo de backup</button>
          : <div className="bk-send"><div className="bk-bar" role="progressbar" aria-valuenow={sent} aria-valuemin={0} aria-valuemax={100} aria-label="Envio do backup"><i style={{ width: `${sent}%` }} /></div><span>{sent}%</span><button className="btn sm" onClick={() => stop.current?.abort()}>Cancelar</button></div>}
      </section>

      {data.ready && <section className="card bk-set"><h3>Ajustes</h3><div className="bk-actions"><button className="btn" onClick={() => setModal({ type: "auto" })}>{data.auto ? "Desligar o automático" : "Ligar o automático"}</button><button className="btn" onClick={() => setModal({ type: "password" })}>Trocar a senha do backup</button></div></section>}

      {modal?.type === "restore" && <RestoreModal file={modal.file} ready={data.ready} onClose={() => setModal(null)} />}
      {modal?.type === "password" && <Modal title="Trocar a senha do backup" onClose={() => setModal(null)}><PasswordForm submit="Trocar a senha" onSaved={(d) => { setData(d); setModal(null); }} /></Modal>}
      {modal?.type === "delete" && <AccountModal title="Apagar backup" danger button="Apagar" text={`O backup de ${fmtDateTime(modal.file.createdAt)} some deste servidor e não volta.`} action={(accountPassword) => api(`/admin/backup/files/${modal.file.name}/delete`, { method: "POST", body: { accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "auto" && <AccountModal title={data.auto ? "Desligar o backup automático" : "Ligar o backup automático"} button={data.auto ? "Desligar" : "Ligar"} text={data.auto ? "O servidor deixa de fazer backup sozinho. Os já feitos continuam aqui." : "O servidor volta a fazer um backup por dia, de madrugada."} action={(accountPassword) => api("/admin/backup/config", { method: "PUT", body: { auto: !data.auto, accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "send" && <Modal title="Enviar backup" onClose={() => setModal(null)}><div className="bk-form"><p>Backup de <b>{fmtDateTime(modal.file.createdAt)}</b>, {fmtSize(modal.file.size)}. Se for para o Google Drive, ele sai desta VPS depois de enviado.</p><div className="bk-actions"><button className="btn primary" onClick={() => { setModal(null); void out(modal.file, "drive"); }}>Para o Google Drive</button><button className="btn" onClick={() => { setModal(null); void out(modal.file, "mail"); }}>Por e-mail</button></div></div></Modal>}
      {modal?.type === "drive" && <DriveModal update={modal.update} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "drive-off" && <AccountModal title="Desligar o Google Drive" button="Desligar" text="Os próximos backups não vão mais para o Drive. Os que já estão lá continuam." action={(accountPassword) => api("/admin/backup/drive", { method: "PUT", body: { url: null, accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "mail" && <AccountModal title={data.mail.on ? "Desligar o envio por e-mail" : "Ligar o envio por e-mail"} button={data.mail.on ? "Desligar" : "Ligar"} text={data.mail.on ? "Os próximos backups não vão mais por e-mail." : "Depois do backup da madrugada, o arquivo vai anexado para o e-mail do superadmin."} action={(accountPassword) => api("/admin/backup/config", { method: "PUT", body: { mail: !data.mail.on, accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "automation" && <AccountModal title="Ligar automações" button="Ligar e reiniciar" text="Este servidor passa a mandar mensagens, renovar e cobrar como o principal. Confirme que o antigo está desligado. O painel fica fora por alguns segundos." action={(accountPassword) => api("/admin/backup/automation", { method: "POST", body: { accountPassword } })} onClose={(r) => { setModal(null); if (r) setTimeout(() => location.reload(), 9000); }} />}
    </div>
  );
}
