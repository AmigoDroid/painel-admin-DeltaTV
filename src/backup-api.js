import { API_URL, ApiError, api, ensureAccessToken } from "./api.js";

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const fmtSize = (n) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1).replace(".", ",")} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);

/** Espera o trabalho que está rodando no servidor (fazer backup ou conferir arquivo). `onStep` recebe o passo atual. */
export async function waitJob(onStep = () => {}, signal) {
  for (let misses = 0; ;) {
    if (signal?.aborted) throw Object.assign(new Error("aborted"), { aborted: true });
    try {
      const { job } = await api("/admin/backup/job"); misses = 0;
      if (!job) throw new ApiError(409, { message: "O servidor reiniciou no meio. Tente de novo." });
      if (job.state === "done") return job.result; if (job.state === "error") throw new ApiError(422, { message: job.error }); onStep(job.step);
    } catch (e) { if (e.status && e.status < 500) throw e; misses += 1; if (misses > 20) throw e; }
    await pause(1000);
  }
}

/** O link vale 5 minutos e o navegador baixa direto para o disco, sem passar pela memória da página. */
export async function downloadBackup(name) {
  const { path } = await api(`/admin/backup/files/${name}/link`, { method: "POST", body: {} });
  const a = document.createElement("a"); a.href = API_URL + path; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
}

/** Backup que chegou em partes por e-mail: confere se estão todas e junta na ordem. Um arquivo inteiro passa direto. */
export function joinParts(files) {
  const list = [...files].map((file) => ({ file, m: /^(.+)-parte0*(\d+)de(\d+)/.exec(file.name) }));
  if (list.length === 1 && !list[0].m) return list[0].file;
  if (list.some((x) => !x.m)) throw new Error("Escolha um backup só: um arquivo inteiro ou todas as partes do mesmo backup.");
  const total = Number(list[0].m[3]); if (list.some((x) => x.m[1] !== list[0].m[1] || Number(x.m[3]) !== total)) throw new Error("Estas partes são de backups diferentes.");
  const byNumber = new Map(list.map((x) => [Number(x.m[2]), x.file])); const missing = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !byNumber.has(n));
  if (missing.length) throw new Error(`Este backup tem ${total} partes. ${missing.length > 1 ? "Faltam as partes" : "Falta a parte"} ${missing.join(", ")}. Selecione todas juntas.`);
  return new Blob(Array.from({ length: total }, (_, i) => byNumber.get(i + 1)));
}

/** Envia em pedaços pequenos, que passam em qualquer Nginx. Se a internet cair, continua de onde o servidor parou. */
export async function uploadBackup(file, { onProgress = () => {}, signal } = {}) {
  const { id, piece } = await api("/admin/backup/uploads", { method: "POST", body: { size: file.size } });
  for (let at = 0, misses = 0; at < file.size;) {
    if (signal?.aborted) throw Object.assign(new Error("aborted"), { aborted: true });
    const started = Date.now();
    try {
      const token = await ensureAccessToken();
      const r = await fetch(`${API_URL}/api/v1/admin/backup/uploads/${id}?offset=${at}`, { method: "PUT", signal, cache: "no-store", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" }, body: file.slice(at, at + piece) });
      const data = await r.json().catch(() => null); if (!r.ok) throw new ApiError(r.status, data);
      at = data.got; misses = 0; onProgress(Math.floor((at / file.size) * 100));
    } catch (e) {
      if (signal?.aborted) throw Object.assign(new Error("aborted"), { aborted: true });
      misses += 1; if ((e.status && e.status < 500 && ![401, 429].includes(e.status)) || misses > 30) throw e.status ? e : new ApiError(0, { message: "A internet caiu e o envio parou. Tente de novo." });
      await pause(Math.min(10_000, 1000 * misses));
    }
    await pause(Math.max(0, 120 - (Date.now() - started))); // abaixo do limite de pedidos por minuto
  }
  return api(`/admin/backup/uploads/${id}/end`, { method: "POST", body: {} });
}

/* Restauração em andamento: fica guardada na aba porque a sessão cai junto com o banco antigo. */
const KEY = "deltatv.restauracao"; export const RESTORE_EVENT = "deltatv-restauracao";
export const readRestore = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; } };
export function setRestore(value) { try { if (value) sessionStorage.setItem(KEY, JSON.stringify(value)); else sessionStorage.removeItem(KEY); } catch { /* sem armazenamento: vale só para esta página */ } window.dispatchEvent(new CustomEvent(RESTORE_EVENT, { detail: value })); }
export async function restoreStatus(ticket) {
  const r = await fetch(`${API_URL}/api/v1/backup-status/${ticket}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return { state: "lost", online: true }; if (!r.ok) throw new Error(String(r.status)); return r.json();
}
