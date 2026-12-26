/* Painel sempre na versão nova. Quem deixa a aba aberta no celular não recarrega sozinho e ficava sem
   as telas novas. De tempos em tempos compara o arquivo do programa publicado com o que está aberto; se mudou, recarrega
   na próxima troca de tela, ou quando a pessoa toca no aviso. Nunca recarrega no meio de um formulário. */
import { useEffect, useState } from 'react';

const EVERY = 5 * 60_000;
const scriptOf = (html) => /\/assets\/index-[\w-]+\.js/.exec(html)?.[0] || null;
const running = () => scriptOf([...document.scripts].map((s) => s.src).join(' '));
const typing = () => Boolean(document.querySelector('dialog[open], [role="dialog"]:not([hidden]), [aria-modal="true"]')) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

export function useUpdate() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const mine = running();
    if (!import.meta.env.PROD || !mine) return undefined;
    let found = false, last = 0;
    const check = async () => {
      if (found || document.hidden || Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const res = await fetch('/', { cache: 'no-store' });
        const theirs = res.ok ? scriptOf(await res.text()) : null;
        if (theirs && theirs !== mine) { found = true; setReady(true); }
      } catch { /* sem internet: confere na próxima */ }
    };
    const onRoute = () => { if (found && !typing()) window.location.reload(); };
    const timer = setInterval(check, EVERY);
    check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('hashchange', onRoute);
    return () => { clearInterval(timer); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); window.removeEventListener('hashchange', onRoute); };
  }, []);
  return ready;
}
