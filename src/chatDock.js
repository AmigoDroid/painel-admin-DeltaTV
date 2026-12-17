/**
 * Janela de conversa presa no canto da tela (o DeltaChat em um iframe). Vive fora do React, no <body>,
 * para continuar aberta enquanto a pessoa navega pelo painel.
 */
const CSS = `
.chat-dock{position:fixed;right:16px;bottom:16px;z-index:1000;width:min(400px,calc(100vw - 32px));height:min(620px,calc(100dvh - 32px));display:flex;flex-direction:column;overflow:hidden;border:1px solid #2b3650;border-radius:16px;background:#111b2b;box-shadow:0 18px 50px rgba(0,0,0,.35)}
.chat-dock header{display:flex;align-items:center;gap:6px;padding:8px 8px 8px 14px;background:#4f3fb0;color:#fff;font:600 14px/1.3 system-ui,sans-serif}
.chat-dock header b{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:600}
.chat-dock header button{width:32px;height:32px;min-height:32px;padding:0;border:0;border-radius:8px;background:transparent;color:#fff;font:600 18px/1 system-ui,sans-serif;cursor:pointer}
.chat-dock header button:hover,.chat-dock header button:focus-visible{background:rgba(255,255,255,.18)}
.chat-dock iframe{flex:1;width:100%;border:0;background:#111b2b}
.chat-dock.is-min{height:auto;width:min(280px,calc(100vw - 32px))}
.chat-dock.is-min iframe{display:none}
@media(max-width:600px){.chat-dock:not(.is-min){inset:0;width:100%;height:100dvh;border:0;border-radius:0}}
`;

let dock = null;
let request = 0;

export function closeChatDock() {
  request += 1;
  dock?.node.remove();
  dock = null;
}

/** `getUrl` pede ao servidor o link de uso único; só é chamado quando a conversa ainda não está aberta. */
export async function openChatDock({ id, title, getUrl }) {
  if (dock?.id === id) { setMinimized(false); return; }
  const mine = ++request;
  const url = await getUrl();
  if (!url || mine !== request) return;
  dock?.node.remove();
  if (!document.getElementById('chat-dock-css')) {
    const style = document.createElement('style');
    style.id = 'chat-dock-css';
    style.textContent = CSS;
    document.head.append(style);
  }
  const node = document.createElement('section');
  node.className = 'chat-dock';
  node.setAttribute('aria-label', 'Conversa do suporte');
  node.innerHTML = '<header><b></b><button type="button" data-do="min" aria-label="Minimizar conversa">–</button><button type="button" data-do="close" aria-label="Fechar conversa">×</button></header>';
  node.querySelector('b').textContent = title;
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.allow = 'microphone; camera; autoplay; clipboard-write';
  frame.src = url;
  node.append(frame);
  node.querySelector('[data-do="min"]').onclick = () => setMinimized(!node.classList.contains('is-min'));
  node.querySelector('[data-do="close"]').onclick = closeChatDock;
  document.body.append(node);
  dock = { id, node };
}

function setMinimized(value) {
  if (!dock) return;
  dock.node.classList.toggle('is-min', value);
  const button = dock.node.querySelector('[data-do="min"]');
  button.textContent = value ? '▢' : '–';
  button.setAttribute('aria-label', value ? 'Mostrar conversa' : 'Minimizar conversa');
}
