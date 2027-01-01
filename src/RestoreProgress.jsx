import { useEffect, useState } from "react";
import { logout } from "./api.js";
import { RESTORE_EVENT, readRestore, restoreStatus, setRestore } from "./backup-api.js";
import "./backup.css";

const SLOW = 90_000;
/** Toma o lugar do painel enquanto o servidor é restaurado. Fica fora do login, porque a sessão cai junto com o banco antigo. */
export default function RestoreProgress({ children }) {
  const [run, setRun] = useState(readRestore); const [s, setS] = useState(null); const [quiet, setQuiet] = useState(0);
  useEffect(() => { const on = (e) => { setS(null); setQuiet(0); setRun(e.detail); }; window.addEventListener(RESTORE_EVENT, on); return () => window.removeEventListener(RESTORE_EVENT, on); }, []);
  const ticket = run?.ticket; const over = s?.online;
  useEffect(() => {
    if (!ticket || over) return undefined; let live = true; let timer; let since = 0;
    const tick = async () => {
      try { const r = await restoreStatus(ticket); if (!live) return; setS(r); if (r.state === "running") since = 0; else since ||= Date.now(); } catch { since ||= Date.now(); }
      if (live) { setQuiet(since ? Date.now() - since : 0); timer = setTimeout(tick, 1200); }
    };
    void tick(); return () => { live = false; clearTimeout(timer); };
  }, [ticket, over]);
  if (!ticket) return children;
  const close = () => setRestore(null); const enter = async () => { close(); await Promise.resolve(logout()).catch(() => {}); location.hash = ""; location.reload(); };
  const ok = over && s.state === "ok"; const bad = over && s.state !== "ok"; const files = s?.result?.filesError;
  return (
    <div className="bk-cover" role="alertdialog" aria-modal="true" aria-label="Restauração do servidor">
      <div className="card bk-cover-box">
        {ok ? (
          <>
            <h2>Servidor restaurado</h2>
            <p>Entre de novo com o <b>e-mail e a senha do servidor de onde veio o backup</b>.</p>
            {files && <p className="bk-alert">O banco voltou, mas faltaram imagens: {files}. Resolva e restaure de novo.</p>}
            {s.test && <p className="muted">As automações estão paradas: este servidor não manda mensagem nem renova ninguém. Ligue em Backup e restauração quando ele for o principal.</p>}
            <button className="btn primary" onClick={enter}>Entrar</button>
          </>
        ) : bad ? (
          <>
            <h2>Não foi restaurado</h2>
            <p className="bk-alert">{s.state === "lost" ? "O servidor não tem mais notícia desta restauração. Entre no painel e confira." : s.error}</p>
            <button className="btn primary" onClick={() => { close(); location.reload(); }}>Voltar ao painel</button>
          </>
        ) : (
          <>
            <span className="bk-spin" aria-hidden="true" />
            <h2>Restaurando o servidor</h2>
            <p aria-live="polite">{s?.state === "ok" || quiet > 3000 ? "Reiniciando o servidor" : s?.step || "Preparando"}…</p>
            <p className="muted">{quiet > SLOW ? <>Está demorando para voltar. Na VPS, rode <code>pm2 restart DeltaTV-Server</code>. Esta tela percebe sozinha.</> : "Não feche esta página nem desligue a VPS."}</p>
          </>
        )}
      </div>
    </div>
  );
}
