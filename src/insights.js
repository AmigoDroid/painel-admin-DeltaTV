// Dados da Central de comando (/admin/dashboard/insights) compartilhados entre a tela
// Início e o quadro de status do menu: uma única consulta a cada 30 s, mesmo com os dois abertos.
import { useEffect, useState } from "react";
import { api } from "./api.js";

const TTL = 30000;
let last = null;
let lastAt = 0;
let pending = null;
const listeners = new Set();

export function fetchInsights(force = false) {
  if (!force && last && Date.now() - lastAt < TTL) return Promise.resolve(last);
  if (pending) return pending;
  pending = api("/admin/dashboard/insights")
    .then((data) => {
      last = data;
      lastAt = Date.now();
      listeners.forEach((fn) => fn(data));
      return data;
    })
    .finally(() => { pending = null; });
  return pending;
}

export function useInsights() {
  const [data, setData] = useState(last);
  const [error, setError] = useState("");
  useEffect(() => {
    listeners.add(setData);
    const load = (force) => {
      if (document.hidden) return;
      fetchInsights(force).then(() => setError("")).catch((e) => setError(e.message));
    };
    load(false);
    const timer = setInterval(() => load(true), TTL);
    return () => { listeners.delete(setData); clearInterval(timer); };
  }, []);
  return { data, error };
}
