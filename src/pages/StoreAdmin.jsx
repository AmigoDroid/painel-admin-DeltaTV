import { useRef, useState } from "react";
import { api, uploadFile } from "../api.js";
import { Empty, Field, Modal, RowMenu, Table, fmtDateTime, useAction, useLoad, useUi } from "../ui.jsx";

/**
 * Loja Delta TV (loja.deltatv.com.br) — só Superadmin.
 * Cadastra o app com ícone, capturas de tela, nome, versão, sistema e o arquivo; publicado, ele aparece na loja
 * e (com "Mostrar nos painéis") também na seção Aplicativos dos painéis de Parceiros e Revendas.
 */
const STORE_URL = import.meta.env.VITE_STORE_URL || "https://loja.deltatv.com.br";
// Ícones prontos (feitos com as artes do app Delta TV), em public/store-icons. O sugerido é o do sistema escolhido.
const PRESETS = [
  { id: "android", label: "Android", for: ["android"] },
  { id: "tv", label: "TV", for: ["androidtv", "firetv", "roku", "tvos", "webos", "tizen"] },
  { id: "linux", label: "Linux", for: ["linux"] },
  { id: "cheio", label: "Tela cheia", for: ["windows", "macos", "ios", "web"] },
];
const presetUrl = (id) => `${import.meta.env.BASE_URL}store-icons/${id}.png`;
const fmtSize = (n) => (n == null ? "" : n >= 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function StoreAdmin() {
  const { confirm } = useUi();
  const run = useAction();
  const data = useLoad(() => api("/admin/store"), []);
  const [form, setForm] = useState(null);
  const apps = data.data?.apps || [];
  const platforms = data.data?.platforms || [];

  const toggle = async (a) => {
    if (await run(() => api(`/admin/store/${a.id}`, { method: "PATCH", body: { published: !a.published } }), a.published ? "App retirado da loja." : "App publicado na loja.")) data.reload();
  };
  const remove = async (a) => {
    if (await confirm({ title: "Excluir app da loja", message: `Excluir "${a.name}" (${a.platformLabel})? O arquivo, o ícone e as capturas são apagados da VPS e o app some da loja e dos painéis.`, danger: true, confirmLabel: "Excluir" })
      && await run(() => api(`/admin/store/${a.id}`, { method: "DELETE" }), "App excluído.")) data.reload();
  };

  return (
    <section style={{ marginBottom: 32 }}>
      <div className="page-head"><h2>Loja Delta TV</h2></div>
      <p className="muted">Publique aqui os apps da Delta TV para todos os sistemas. Eles aparecem em <a href={STORE_URL} target="_blank" rel="noopener noreferrer">{STORE_URL.replace(/^https?:\/\//, "")}</a>, sem login para baixar. Com <strong>Mostrar nos painéis</strong> ligado, o app publicado também aparece para Parceiros e Revendas na seção Aplicativos.</p>
      <div className="toolbar">
        <button className="btn primary" onClick={() => setForm({})}>Novo app na loja</button>
        <a className="btn" href={STORE_URL} target="_blank" rel="noopener noreferrer">Abrir a loja</a>
      </div>
      <Table>
        <thead><tr><th>App</th><th>Sistema</th><th>Versão</th><th>Arquivo</th><th>Downloads</th><th>Situação</th><th>Atualizado</th><th /></tr></thead>
        <tbody>{apps.map((a) => (
          <tr key={a.id}>
            <td><div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {a.iconUrl ? <img src={a.iconUrl} alt="" width="36" height="36" style={{ borderRadius: 9, objectFit: "cover" }} /> : <span style={{ width: 36, height: 36, borderRadius: 9, background: "#6B47E6", display: "inline-grid", placeItems: "center", fontWeight: 800 }}>{a.name.slice(0, 1)}</span>}
              <div><strong>{a.name}</strong>{a.featured && <span className="badge info" style={{ marginLeft: 6 }}>Destaque</span>}<div className="muted" style={{ fontSize: 12 }}>{a.summary}</div></div>
            </div></td>
            <td>{a.platformLabel}</td>
            <td>{a.version || <span className="muted">—</span>}</td>
            <td>{a.hosted ? <span className="badge ok">.{a.fileExt} · {fmtSize(a.fileSize)}</span> : a.externalUrl ? <span className="badge muted">Link externo</span> : <span className="badge warn">Sem arquivo</span>}</td>
            <td>{a.downloads}</td>
            <td>{a.published ? <span className="badge ok">Na loja{a.showInPanels ? " e nos painéis" : ""}</span> : <span className="badge muted">Rascunho</span>}</td>
            <td>{fmtDateTime(a.updatedAt)}</td>
            <td className="actions"><RowMenu items={[
              { label: "Editar", onClick: () => setForm({ item: a }) },
              { label: a.published ? "Retirar da loja" : "Publicar", onClick: () => toggle(a) },
              a.published && { label: "Ver na loja", onClick: () => window.open(`${STORE_URL}/app/${a.slug}`, "_blank", "noopener") },
              { label: "Excluir", danger: true, onClick: () => remove(a) },
            ].filter(Boolean)} /></td>
          </tr>))}</tbody>
      </Table>
      <Empty loading={!data.data && !data.error} error={data.error} count={apps.length} />
      {form && <StoreForm item={form.item} platforms={platforms} onClose={() => setForm(null)} onSaved={() => { setForm(null); data.reload(); }} />}
    </section>
  );
}

/** Envia um arquivo com barra de progresso. Devolve { file, size, ext, url }. */
function useUploader() {
  const [state, setState] = useState(null); // { label, pct } | { error }
  const job = useRef(null);
  const send = async (type, file, label) => {
    setState({ label, pct: 0 });
    try {
      await api("/admin/store"); // renova a sessão antes de um envio longo
      job.current = uploadFile("/admin/store/upload", file, { query: { type, filename: file.name }, onProgress: (pct) => setState((s) => (s && !s.error ? { ...s, pct } : s)) });
      const r = await job.current.promise; setState(null); return r;
    } catch (e) { setState(e.aborted ? null : { error: e.message }); return null; } finally { job.current = null; }
  };
  return { state, send, abort: () => job.current?.abort(), busy: !!state && !state.error, clearError: () => setState((s) => (s?.error ? null : s)) };
}

function StoreForm({ item, platforms, onClose, onSaved }) {
  const run = useAction();
  const edit = !!item;
  const [f, setF] = useState({
    name: item?.name || "Delta TV", platform: item?.platform || "android", version: item?.version || "", summary: item?.summary || "",
    description: item?.description || "", changelog: item?.changelog || "", requirements: item?.requirements || "",
    externalUrl: item?.externalUrl || "", downloaderCode: item?.downloaderCode || "", featured: !!item?.featured,
    showInPanels: item ? !!item.showInPanels : true, published: item ? !!item.published : true, sortOrder: item?.sortOrder ?? 0,
  });
  const [icon, setIcon] = useState(item?.icon ? { file: item.icon, url: item.iconUrl } : null);
  const [shots, setShots] = useState((item?.screenshotFiles || []).map((file, i) => ({ file, url: item.screenshots[i] })));
  const [pkg, setPkg] = useState(item?.hosted ? { file: item.fileName, size: item.fileSize, ext: item.fileExt, saved: true } : null);
  const [mode, setMode] = useState(item && !item.hosted && item.externalUrl ? "url" : "file");
  const [busy, setBusy] = useState(false);
  const pending = useRef(new Set()); // enviados e ainda não salvos: descartados se fechar
  const up = useUploader();
  const plat = platforms.find((p) => p.id === f.platform) || { ext: [] };
  const isWeb = f.platform === "web";
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const track = (r) => { if (r) pending.current.add(r.file); return r; };
  const close = async () => { up.abort(); for (const n of pending.current) await api(`/admin/store/upload/${n}`, { method: "DELETE" }).catch(() => {}); onClose(); };

  const pickIcon = async (file) => { if (!file) return; const r = track(await up.send("icon", file, "ícone")); if (r) setIcon(r); };
  // ícone pronto: baixa a imagem do próprio painel e envia como se fosse um arquivo escolhido
  const pickPreset = async (id) => {
    try {
      const blob = await (await fetch(presetUrl(id))).blob();
      await pickIcon(new File([blob], `delta-tv-${id}.png`, { type: "image/png" }));
    } catch { alert("Não foi possível usar este ícone. Tente de novo."); }
  };
  const suggested = PRESETS.find((x) => x.for.includes(f.platform))?.id;
  const pickShots = async (files) => {
    for (const file of [...files].slice(0, 12 - shots.length)) { const r = track(await up.send("screenshot", file, `captura ${file.name}`)); if (!r) break; setShots((s) => [...s, r]); }
  };
  const pickPkg = async (file) => {
    if (!file) return;
    const ext = file.name.toLowerCase().endsWith(".tar.gz") ? "tar.gz" : (file.name.split(".").pop() || "").toLowerCase();
    if (!plat.ext.includes(ext)) { alert(`Para ${plat.label} envie: ${plat.ext.join(", ")}`); return; }
    const r = track(await up.send("package", file, file.name)); if (r) setPkg(r);
  };
  const move = (i, d) => setShots((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; });

  const hasSource = isWeb || mode === "url" ? /^https?:\/\//i.test(f.externalUrl.trim()) : !!pkg;
  const submit = async () => {
    setBusy(true);
    const body = {
      name: f.name.trim(), platform: f.platform, version: f.version.trim(), summary: f.summary.trim(), description: f.description.trim(), changelog: f.changelog.trim(),
      requirements: f.requirements.trim(), downloaderCode: f.downloaderCode.trim(), featured: f.featured, showInPanels: f.showInPanels, published: f.published,
      sortOrder: Number(f.sortOrder) || 0, icon: icon?.file ?? null, screenshots: shots.map((s) => s.file),
    };
    if (isWeb || mode === "url") { body.externalUrl = f.externalUrl.trim(); if (item?.hosted) body.packageFile = null; }
    else { body.externalUrl = ""; if (pkg && !pkg.saved) body.packageFile = pkg.file; }
    const r = await run(() => api(edit ? `/admin/store/${item.id}` : "/admin/store", { method: edit ? "PATCH" : "POST", body }), f.published ? "App salvo e publicado." : "App salvo como rascunho.");
    setBusy(false);
    if (r) { pending.current.clear(); onSaved(); }
  };

  return (
    <Modal title={edit ? `Editar ${item.name} · ${item.platformLabel}` : "Novo app na loja"} onClose={close} wide>
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 96, height: 96, borderRadius: 22, background: "#1E2038", overflow: "hidden", display: "grid", placeItems: "center", marginBottom: 6 }}>
            {icon ? <img src={icon.url} alt="Ícone" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span className="muted" style={{ fontSize: 12 }}>Ícone</span>}
          </div>
          <label className="btn sm">{icon ? "Trocar" : "Enviar ícone"}<input type="file" hidden accept="image/png,image/jpeg,image/webp" disabled={up.busy} onChange={(e) => { pickIcon(e.target.files?.[0]); e.target.value = ""; }} /></label>
          {icon && <div><button type="button" className="btn sm" style={{ marginTop: 4 }} onClick={() => setIcon(null)}>Remover</button></div>}
        </div>
        <div style={{ flex: 1 }}>
          <div className="row">
            <Field label="Nome do app"><input value={f.name} maxLength={80} onChange={set("name")} autoFocus /></Field>
            <Field label="Sistema"><select value={f.platform} disabled={up.busy || (pkg && !pkg.saved)} onChange={(e) => { setF({ ...f, platform: e.target.value }); if (pkg && !platforms.find((p) => p.id === e.target.value)?.ext.includes(pkg.ext)) setPkg(null); }}>
              {platforms.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
            <Field label="Versão"><input value={f.version} maxLength={40} onChange={set("version")} placeholder="Ex.: 1.2.2" /></Field>
          </div>
          <Field label="Resumo (aparece no cartão da loja)"><input value={f.summary} maxLength={160} onChange={set("summary")} placeholder="Ex.: Canais ao vivo, filmes e séries no seu computador" /></Field>
        </div>
      </div>

      <Field label="Ícones prontos do Delta TV" hint="Clique para usar. O destacado combina com o sistema escolhido; você também pode enviar outro.">
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {PRESETS.map((x) => (
            <button key={x.id} type="button" disabled={up.busy} onClick={() => pickPreset(x.id)} title={`Usar o ícone ${x.label}`}
              style={{ background: "none", border: `2px solid ${x.id === suggested ? "#8A6CFF" : "transparent"}`, borderRadius: 16, padding: 4, cursor: "pointer", color: "inherit", textAlign: "center" }}>
              <img src={presetUrl(x.id)} alt="" width="64" height="64" style={{ borderRadius: 14, display: "block" }} />
              <span style={{ fontSize: 12 }}>{x.label}{x.id === suggested ? " ✓" : ""}</span>
            </button>))}
        </div>
      </Field>

      <Field label={`Arquivo do app${isWeb ? "" : ` (${plat.ext.join(", ")})`}`} hint={up.state?.error}>
        {!isWeb && <div style={{ marginBottom: 8 }}>
          <label style={{ marginRight: 14 }}><input type="radio" checked={mode === "file"} disabled={up.busy} onChange={() => setMode("file")} /> Enviar para a minha VPS</label>
          <label><input type="radio" checked={mode === "url"} disabled={up.busy} onChange={() => setMode("url")} /> Link externo</label>
        </div>}
        {isWeb || mode === "url"
          ? <input value={f.externalUrl} maxLength={2048} onChange={set("externalUrl")} placeholder="https://..." inputMode="url" spellCheck={false} />
          : up.busy ? <div><div className="muted">Enviando {up.state.label}… {up.state.pct}%</div><progress value={up.state.pct} max="100" style={{ width: "100%" }} /><button type="button" className="btn sm" onClick={up.abort}>Cancelar envio</button></div>
            : <>{pkg && <div style={{ marginBottom: 8 }}><span className="badge ok">Na VPS · .{pkg.ext} · {fmtSize(pkg.size)}</span></div>}
              <input type="file" accept={plat.ext.map((e) => `.${e}`).join(",")} onChange={(e) => { pickPkg(e.target.files?.[0]); e.target.value = ""; }} /></>}
      </Field>

      <Field label={`Capturas de tela (${shots.length}/12)`} hint="PNG, JPG ou WEBP. A primeira aparece primeiro na loja.">
        <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 6 }}>
          {shots.map((s, i) => (
            <div key={s.file} style={{ flex: "none", textAlign: "center" }}>
              <img src={s.url} alt="" style={{ height: 110, borderRadius: 8, display: "block", background: "#1E2038" }} />
              <div style={{ display: "flex", gap: 4, justifyContent: "center", marginTop: 4 }}>
                <button type="button" className="btn sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Mover para a esquerda">‹</button>
                <button type="button" className="btn sm" onClick={() => setShots((x) => x.filter((_, k) => k !== i))}>Remover</button>
                <button type="button" className="btn sm" disabled={i === shots.length - 1} onClick={() => move(i, 1)} aria-label="Mover para a direita">›</button>
              </div>
            </div>))}
          {shots.length < 12 && <label className="btn" style={{ alignSelf: "center", flex: "none" }}>+ Adicionar capturas<input type="file" hidden multiple accept="image/png,image/jpeg,image/webp" disabled={up.busy} onChange={(e) => { pickShots(e.target.files || []); e.target.value = ""; }} /></label>}
        </div>
      </Field>

      <Field label="Descrição"><textarea rows={5} value={f.description} maxLength={8000} onChange={set("description")} placeholder="O que o app faz, recursos, para quem é..." /></Field>
      <Field label="Novidades desta versão (opcional)"><textarea rows={3} value={f.changelog} maxLength={4000} onChange={set("changelog")} placeholder="Uma linha por novidade" /></Field>
      <div className="row">
        <Field label="Requisitos (opcional)"><input value={f.requirements} maxLength={160} onChange={set("requirements")} placeholder="Ex.: Ubuntu 22.04 ou mais novo, 64 bits" /></Field>
        {["android", "androidtv", "firetv"].includes(f.platform) && <Field label="Código do Downloader (opcional)"><input value={f.downloaderCode} maxLength={20} inputMode="numeric" className="mono" onChange={(e) => setF({ ...f, downloaderCode: e.target.value.replace(/\D/g, "") })} /></Field>}
        <Field label="Ordem (menor aparece antes)"><input type="number" value={f.sortOrder} min={-1000} max={1000} onChange={set("sortOrder")} style={{ width: 100 }} /></Field>
      </div>
      <div style={{ display: "grid", gap: 6, margin: "6px 0 12px" }}>
        <label><input type="checkbox" checked={f.published} onChange={set("published")} /> <strong>Publicado</strong> — aparece na loja para todo mundo</label>
        <label><input type="checkbox" checked={f.showInPanels} onChange={set("showInPanels")} /> <strong>Mostrar nos painéis</strong> — Parceiros e Revendas recebem este app na seção Aplicativos</label>
        <label><input type="checkbox" checked={f.featured} onChange={set("featured")} /> <strong>Destaque</strong> — aparece no topo da loja</label>
      </div>
      <div className="actions">
        <button className="btn" onClick={close}>Cancelar</button>
        <button className="btn primary" disabled={busy || up.busy || !f.name.trim() || (f.published && !hasSource)} title={f.published && !hasSource ? "Envie o arquivo ou informe o link para publicar" : undefined} onClick={submit}>{busy ? "Salvando…" : f.published ? "Salvar e publicar" : "Salvar rascunho"}</button>
      </div>
    </Modal>
  );
}
