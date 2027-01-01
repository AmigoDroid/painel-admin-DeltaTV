import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { downloadBackup, fmtSize, joinParts, setRestore, uploadBackup, waitJob } from "../backup-api.js";
import { Field, LoadError, Modal, PasswordInput, fmtDateTime, useAction } from "../ui.jsx";
import "../backup.css";

const KIND = { auto: "Automático", manual: "Feito por você", enviado: "Enviado", antes: "Cópia de antes da restauração" };
const SENT = { mail: "E-mail enviado.", drive: "Backup guardado no Google Drive." };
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
function DriveModal({ onClose }) {
  const [code, setCode] = useState(""); const [copied, setCopied] = useState(false); const [v, setV] = useState({ url: "", account: "" }); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const box = useRef(null);
  useEffect(() => { let live = true; api("/admin/backup/drive").then((r) => live && setCode(r.code), (e) => live && setError(e.message)); return () => { live = false; }; }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(code); } catch { box.current?.select(); document.execCommand?.("copy"); } setCopied(true); };
  const save = async (e) => { e.preventDefault(); setError(""); setBusy(true); try { onClose(await api("/admin/backup/drive", { method: "PUT", body: { url: v.url.trim(), accountPassword: v.account } })); } catch (x) { setError(x.message); setBusy(false); } };
  return (
    <Modal title="Ligar o Google Drive" onClose={() => onClose(null)}>
      <form className="bk-form" onSubmit={save}>
        <p>Faça pelo computador, entrando na conta Google que vai guardar os backups.</p>
        <ol className="bk-steps">
          <li><button type="button" className="btn sm" disabled={!code} onClick={copy}>{copied ? "Código copiado" : "Copiar código"}</button><textarea ref={box} className="bk-code" readOnly value={code} aria-label="Código do script" onFocus={(e) => e.target.select()} /></li>
          <li>Abra <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">script.google.com</a>, apague o que estiver no editor, cole o código e salve.</li>
          <li>Clique em <b>Implantar → Nova implantação</b>. Na engrenagem, escolha <b>App da Web</b>.</li>
          <li>Em <b>Executar como</b>, deixe <b>Eu</b>. Em <b>Quem pode acessar</b>, escolha <b>Qualquer pessoa</b>. Clique em <b>Implantar</b>.</li>
          <li>Autorize com a sua conta. O Google avisa que não verificou o app, porque ele é seu: clique em <b>Avançado</b>, depois em <b>Acessar</b>, e permita o Drive.</li>
          <li>Copie o endereço que termina em <b>/exec</b> e cole aqui.</li>
        </ol>
        <Field label="Endereço do script"><input value={v.url} inputMode="url" autoComplete="off" placeholder="https://script.google.com/macros/s/…/exec" onChange={(e) => setV((o) => ({ ...o, url: e.target.value }))} /></Field>
        <Account value={v.account} onChange={(account) => setV((o) => ({ ...o, account }))} />
        {error && <p className="bk-alert" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy || !v.url.trim() || !v.account}>{busy ? "Testando com o Google…" : "Testar e ligar"}</button>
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

export default function Backup() {
  const [data, setData] = useState(null); const [error, setError] = useState(""); const [step, setStep] = useState(""); const [packages, setPackages] = useState(false); const [sent, setSent] = useState(null); const [modal, setModal] = useState(null); const pick = useRef(null); const stop = useRef(null); const run = useAction();
  const load = useCallback(async () => { try { const d = await api("/admin/backup"); setData(d); setError(""); return d; } catch (e) { setError(e.message); return null; } }, []);
  const follow = useCallback(async (done = "Backup pronto.") => { stop.current?.abort(); stop.current = new AbortController(); setStep("Preparando"); await run(async () => { try { await waitJob(setStep, stop.current.signal); } catch (e) { if (!e.aborted) throw e; } }, done); setStep(""); await load(); }, [load, run]);
  useEffect(() => { void load().then((d) => { if (d?.job?.state !== "running") return; if (d.job.type === "backup") void follow(); if (SENT[d.job.type]) void follow(SENT[d.job.type]); }); return () => stop.current?.abort(); }, [load, follow]);
  useEffect(() => { if (sent === null) return undefined; const hold = (e) => e.preventDefault(); window.addEventListener("beforeunload", hold); return () => window.removeEventListener("beforeunload", hold); }, [sent]);
  if (!data) return error ? <LoadError error={error} onRetry={load} /> : <p className="muted">Carregando…</p>;

  const make = async () => { if (await run(() => api("/admin/backup/run", { method: "POST", body: { packages } }))) await follow(); };
  const take = async (f) => { if (await run(() => downloadBackup(f.name), "O download começou.")) void load(); };
  const out = async (f, way) => { if (await run(() => api(`/admin/backup/files/${f.name}/send/${way}`, { method: "POST", body: {} }))) await follow(SENT[way]); };
  const send = async (e) => {
    const files = [...(e.target.files || [])]; e.target.value = ""; if (!files.length) return; const file = await run(async () => joinParts(files)); if (!file) return; setSent(0); const control = new AbortController(); stop.current = control;
    const r = await run(async () => { try { return await uploadBackup(file, { onProgress: setSent, signal: control.signal }); } catch (x) { if (x.aborted) return "cancelado"; throw x; } }); setSent(null);
    if (r?.name) { const d = await load(); const f = d?.files.find((x) => x.name === r.name); if (f) setModal({ type: "restore", file: f }); }
  };
  const own = data.files.filter((f) => f.kind === "auto" || f.kind === "manual"); const last = own[0]; const left = Math.max(...[data.lastDownload?.at, data.mail.sentAt, data.drive.sentAt].map((x) => Date.parse(x) || 0)); const away = Date.now() - left; const canMail = data.mail.configured && data.mail.to.length > 0;
  const ways = [canMail && "mail", data.drive.on && "drive"].filter(Boolean); const sentAt = (x) => (x.sentAt ? ` · último envio: ${fmtDateTime(x.sentAt)}` : ""); const failed = data.lastAuto && !data.lastAuto.ok && data.auto;
  const busy = !!step || sent !== null;
  return (
    <div className="bk">
      <div className="page-head"><h2>Backup e restauração</h2></div>
      {!data.automation && <section className="card bk-note warn"><div><b>Servidor de teste: automações paradas</b><p className="muted">Não manda mensagem, não renova e não faz backup sozinho. Ligue quando este for o servidor principal e o antigo estiver desligado.</p></div><button className="btn primary" onClick={() => setModal({ type: "automation" })}>Ligar automações</button></section>}
      {data.lastRestore?.state === "error" && Date.now() - Date.parse(data.lastRestore.at) < DAY && <section className="card bk-note bad"><div><b>A última restauração não terminou</b><p className="muted">{data.lastRestore.error}</p></div></section>}

      {!data.ready ? (
        <section className="card"><h3>Ativar o backup</h3><p className="muted">Crie uma senha para trancar os arquivos. Depois disso, o servidor faz um backup por dia, de madrugada, e manda para o seu e-mail.</p><PasswordForm first submit="Ativar e fazer o primeiro backup" onSaved={(d) => { setData(d); void make(); }} /></section>
      ) : (
        <section className="card">
          <div className="bk-top">
            <div><small className="muted">Último backup</small><strong>{last ? fmtDateTime(last.createdAt) : "Nenhum ainda"}</strong><span className="muted">{last ? `${fmtSize(last.size)} · ` : ""}{data.auto ? "automático todo dia, de madrugada" : "automático desligado"}</span></div>
            <button className="btn primary" disabled={busy} onClick={make}>{step ? `${step}…` : "Fazer backup agora"}</button>
          </div>
          {data.sizes.packages > 0 && <label className="bk-check"><input type="checkbox" checked={packages} disabled={busy} onChange={(e) => setPackages(e.target.checked)} /><span>Incluir os arquivos dos apps da loja (mais {fmtSize(data.sizes.packages)})</span></label>}
          {failed && <p className="bk-alert">O backup automático falhou: {data.lastAuto.error}</p>}
          {last && away > 7 * DAY && <p className="bk-alert">{left ? `Faz ${Math.floor(away / DAY)} dias que nenhum backup sai desta VPS.` : "Nenhum backup saiu desta VPS ainda."} Se ela for perdida, os arquivos se perdem junto.</p>}
        </section>
      )}

      {data.ready && (
        <section className="card"><h3>Cópias fora desta VPS</h3><p className="muted">{data.auto ? "Vão sozinhas, depois do backup da madrugada." : "O automático está desligado: só vai o que você enviar pela lista."}</p>
          <ul className="bk-list">
            <li><div><b>E-mail</b><span className="muted">{!data.mail.on ? "Desligado" : canMail ? `${data.mail.to.join(", ")}${sentAt(data.mail)}` : data.mail.configured ? "A conta do superadmin não tem um e-mail válido." : "Falta configurar o envio de e-mail no servidor (SMTP_HOST e MAIL_FROM no .env)."}</span></div>
              <button className="btn sm" onClick={() => setModal({ type: "mail" })}>{data.mail.on ? "Desligar" : "Ligar"}</button>
              {data.mail.on && canMail && data.mail.error && <p className="bk-alert">O último envio falhou. {data.mail.error}</p>}</li>
            <li><div><b>Google Drive</b><span className="muted">{data.drive.on ? `Pasta Backups DeltaTV, guarda 30 dias${sentAt(data.drive)}` : "Desligado. Não precisa de conta no Google Cloud."}</span></div>
              <button className="btn sm" onClick={() => setModal({ type: data.drive.on ? "drive-off" : "drive" })}>{data.drive.on ? "Desligar" : "Ligar"}</button>
              {data.drive.on && data.drive.error && <p className="bk-alert">O último envio falhou. {data.drive.error}</p>}</li>
          </ul>
        </section>
      )}

      {data.files.length > 0 && (
        <section className="card"><h3>Backups neste servidor</h3>
          <ul className="bk-list">{data.files.map((f) => (
            <li key={f.name}><div><b>{fmtDateTime(f.createdAt)}</b><span className="muted">{KIND[f.kind]} · {fmtSize(f.size)}{f.packages ? " · com os apps" : ""}</span></div>
              <div className="bk-actions"><button className="btn sm" onClick={() => take(f)}>Baixar</button>{ways.length > 0 && <button className="btn sm" disabled={busy} onClick={() => (ways.length > 1 ? setModal({ type: "send", file: f }) : out(f, ways[0]))}>{ways.length > 1 ? "Enviar" : ways[0] === "mail" ? "Enviar por e-mail" : "Enviar ao Drive"}</button>}<button className="btn sm" disabled={busy} onClick={() => setModal({ type: "restore", file: f })}>Restaurar</button><button className="btn sm danger" disabled={busy} onClick={() => setModal({ type: "delete", file: f })}>Apagar</button></div></li>))}</ul>
          <p className="muted">Ficam os 7 últimos automáticos e os 5 últimos feitos por você. Espaço livre no disco: {fmtSize(data.free)}.</p>
        </section>
      )}

      <section className="card"><h3>Restaurar em outra VPS</h3>
        <p className="muted">Na VPS nova, com o DeltaTV já instalado, abra esta tela e envie o arquivo que você baixou, recebeu por e-mail ou pegou no Drive. Se ele veio em partes, selecione todas juntas. Voltam o banco inteiro, as imagens, as chaves e os logins.</p>
        <input ref={pick} type="file" accept=".dtvbackup" multiple hidden onChange={send} />
        {sent === null ? <button className="btn" disabled={busy} onClick={() => pick.current.click()}>Enviar arquivo de backup</button>
          : <div className="bk-send"><div className="bk-bar" role="progressbar" aria-valuenow={sent} aria-valuemin={0} aria-valuemax={100} aria-label="Envio do backup"><i style={{ width: `${sent}%` }} /></div><span>{sent}%</span><button className="btn sm" onClick={() => stop.current?.abort()}>Cancelar</button></div>}
      </section>

      {data.ready && <section className="card bk-set"><h3>Ajustes</h3><div className="bk-actions"><button className="btn" onClick={() => setModal({ type: "auto" })}>{data.auto ? "Desligar o automático" : "Ligar o automático"}</button><button className="btn" onClick={() => setModal({ type: "password" })}>Trocar a senha do backup</button></div></section>}

      {modal?.type === "restore" && <RestoreModal file={modal.file} ready={data.ready} onClose={() => setModal(null)} />}
      {modal?.type === "password" && <Modal title="Trocar a senha do backup" onClose={() => setModal(null)}><PasswordForm submit="Trocar a senha" onSaved={(d) => { setData(d); setModal(null); }} /></Modal>}
      {modal?.type === "delete" && <AccountModal title="Apagar backup" danger button="Apagar" text={`O backup de ${fmtDateTime(modal.file.createdAt)} some deste servidor e não volta.`} action={(accountPassword) => api(`/admin/backup/files/${modal.file.name}/delete`, { method: "POST", body: { accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "auto" && <AccountModal title={data.auto ? "Desligar o backup automático" : "Ligar o backup automático"} button={data.auto ? "Desligar" : "Ligar"} text={data.auto ? "O servidor deixa de fazer backup sozinho. Os já feitos continuam aqui." : "O servidor volta a fazer um backup por dia, de madrugada."} action={(accountPassword) => api("/admin/backup/config", { method: "PUT", body: { auto: !data.auto, accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "send" && <Modal title="Enviar backup" onClose={() => setModal(null)}><div className="bk-form"><p>Backup de <b>{fmtDateTime(modal.file.createdAt)}</b>, {fmtSize(modal.file.size)}.</p><div className="bk-actions"><button className="btn primary" onClick={() => { setModal(null); void out(modal.file, "drive"); }}>Para o Google Drive</button><button className="btn" onClick={() => { setModal(null); void out(modal.file, "mail"); }}>Por e-mail</button></div></div></Modal>}
      {modal?.type === "drive" && <DriveModal onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "drive-off" && <AccountModal title="Desligar o Google Drive" button="Desligar" text="Os próximos backups não vão mais para o Drive. Os que já estão lá continuam." action={(accountPassword) => api("/admin/backup/drive", { method: "PUT", body: { url: null, accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "mail" && <AccountModal title={data.mail.on ? "Desligar o envio por e-mail" : "Ligar o envio por e-mail"} button={data.mail.on ? "Desligar" : "Ligar"} text={data.mail.on ? "Os próximos backups não vão mais por e-mail." : "Depois do backup da madrugada, o arquivo vai anexado para o e-mail do superadmin."} action={(accountPassword) => api("/admin/backup/config", { method: "PUT", body: { mail: !data.mail.on, accountPassword } })} onClose={(r) => { if (r) setData(r); setModal(null); }} />}
      {modal?.type === "automation" && <AccountModal title="Ligar automações" button="Ligar e reiniciar" text="Este servidor passa a mandar mensagens, renovar e cobrar como o principal. Confirme que o antigo está desligado. O painel fica fora por alguns segundos." action={(accountPassword) => api("/admin/backup/automation", { method: "POST", body: { accountPassword } })} onClose={(r) => { setModal(null); if (r) setTimeout(() => location.reload(), 9000); }} />}
    </div>
  );
}
