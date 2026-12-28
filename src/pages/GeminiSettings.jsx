import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const URL_BASE = '/admin/platform-settings/gemini';
const sources = { panel: 'cadastrada neste painel', env: 'vinda do arquivo .env do servidor' };
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Gemini: a IA que escreve o texto da narração dos vídeos do Revenda Pro. */
export default function GeminiSettings() {
  const [status, setStatus] = useState(null), [form, setForm] = useState(null), [models, setModels] = useState([]), [busy, setBusy] = useState('');
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [confirming, setConfirming] = useState(''), [sample, setSample] = useState(null);
  const aplicar = useCallback((s) => { setStatus(s); setForm({ key: '', enabled: s.enabled, model: s.model, dailyLimit: String(s.dailyLimit) }); }, []);
  const load = useCallback(async () => {
    setError('');
    try { aplicar(await api(URL_BASE)); }
    catch (e) { setError(e.message || 'Falha ao carregar.'); }
  }, [aplicar]);
  useEffect(() => { load(); }, [load]);
  // A lista de modelos é só para a escolha: se o Google não responder, fica o automático
  const hint = status?.hint;
  useEffect(() => {
    if (!hint) { setModels([]); return undefined; }
    let vivo = true;
    api(`${URL_BASE}/models`).then((r) => vivo && setModels(r.models || []), () => {});
    return () => { vivo = false; };
  }, [hint]);

  const run = async (name, action, done) => {
    if (busy) return;
    setBusy(name); setError(''); setMessage('');
    try { await action(); setMessage(done); }
    catch (e) { setError(e.message || 'Falha na operação.'); }
    finally { setBusy(''); }
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = (event) => {
    event.preventDefault();
    const key = form.key.trim();
    run('save', async () => {
      aplicar(await api(URL_BASE, { method: 'PUT', body: { ...(key ? { key } : {}), enabled: form.enabled, model: form.model, dailyLimit: Number(form.dailyLimit) } }));
    }, key ? 'O Google aceitou a chave. Tudo salvo.' : 'Configurações salvas.');
  };
  const test = () => { setSample(null); run('test', async () => {
    setSample(await api(`${URL_BASE}/test`, { method: 'POST' }));
    const s = await api(URL_BASE); setStatus(s);
  }, 'Funcionou. Veja abaixo o texto que a IA escreveu.'); };
  const remove = () => run('remove', async () => { aplicar(await api(URL_BASE, { method: 'DELETE' })); setConfirming(''); setSample(null); }, 'Chave do painel removida.');
  const wipe = () => run('wipe', async () => { await api(`${URL_BASE}/textos`, { method: 'DELETE' }); setConfirming(''); setStatus(await api(URL_BASE)); }, 'Textos apagados. Cada título será escrito de novo quando alguém usar.');

  const uso = status?.uso, limite = Number(form?.dailyLimit);
  const invalido = !form || form.dailyLimit === '' || !Number.isInteger(limite) || limite < 0 || limite > 100000 || (form.key.trim() !== '' && form.key.trim().length < 20);
  const opcoes = form && form.model !== 'auto' && !models.includes(form.model) ? [form.model, ...models] : models;
  return <div style={{ display: 'grid', gap: 14, maxWidth: 680 }}>
    {error && <div className="alert" role="alert">{error}</div>}
    {message && <div className="notice" role="status">{message}</div>}
    {!status ? <p className="muted">{error ? <button type="button" className="btn" onClick={load}>Tentar novamente</button> : 'Carregando…'}</p> : <>
      <section className="card" style={{ padding: 18, display: 'grid', gap: 14 }}>
        <h2>IA que escreve a narração (Gemini)</h2>
        <p className="muted">Escreve o texto que a voz lê nos vídeos do Revenda Pro. Ela lê o artigo do filme na Wikipédia e escreve 3 versões, sem contar o final. Se faltar chave, cota ou artigo, o vídeo sai com o texto de sempre.</p>
        <p><strong>Situação: </strong>{status.configured ? `${status.enabled ? 'Ligada' : 'Desligada'}. Chave ${status.hint}, ${sources[status.source]}.` : 'Sem chave. O vídeo usa o texto de sempre.'}</p>
        {status.unreadable && <div className="alert" role="alert">A chave salva no painel não pôde ser decifrada. Cadastre-a novamente.</div>}
        {!uso && <div className="alert" role="alert">Falta atualizar o banco do servidor. Rode npm run db:migrate no backend e reinicie a API.</div>}
        {!status.configured && <ol className="muted" style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
          <li>Abra <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> e entre com uma conta Google.</li>
          <li>Toque em “Criar chave de API”. O plano gratuito não pede cartão.</li>
          <li>Copie a chave, cole aqui embaixo e salve.</li>
        </ol>}
        <form onSubmit={save} style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 5 }}>
            <strong>{status.source === 'panel' ? 'Trocar chave' : 'Chave da API'}</strong>
            <input type="password" autoComplete="off" spellCheck="false" maxLength={300} value={form.key} onChange={(e) => set('key', e.target.value)}
              placeholder={status.configured ? 'Deixe em branco para manter a atual' : 'Cole a chave do Google AI Studio'} />
            <small className="muted">Fica guardada cifrada no servidor e não pode ser lida de volta.</small>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} style={{ width: 'auto' }} />
            <strong>Usar a IA nos textos</strong>
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,210px),1fr))', gap: 12 }}>
            <label style={{ display: 'grid', gap: 5, alignContent: 'start' }}>
              <strong>Modelo</strong>
              <select value={form.model} onChange={(e) => set('model', e.target.value)}>
                <option value="auto">Automático (recomendado)</option>
                {opcoes.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <small className="muted">O automático usa o mais leve e mais novo.</small>
            </label>
            <label style={{ display: 'grid', gap: 5, alignContent: 'start' }}>
              <strong>Limite de pedidos por dia</strong>
              <input type="number" min={0} max={100000} step={1} required value={form.dailyLimit} onChange={(e) => set('dailyLimit', e.target.value)} />
              <small className="muted">Vale para a rede toda. Só título novo gasta.</small>
            </label>
          </div>
          <div className="actions">
            <button className="btn primary" disabled={!!busy || invalido}>{busy === 'save' ? 'Salvando…' : 'Salvar'}</button>
            <button type="button" className="btn" disabled={!!busy || !status.configured || !uso} onClick={test}>{busy === 'test' ? 'Escrevendo…' : 'Testar agora'}</button>
          </div>
        </form>
      </section>
      {sample && <section className="card" style={{ padding: 18, display: 'grid', gap: 12 }}>
        <h2>Texto de teste: Matrix</h2>
        {sample.versoes.map((v, i) => <p key={i} style={{ margin: 0 }}><strong>Versão {i + 1}. </strong>{[v.abertura, v.resumo, v.fechamento].filter(Boolean).join(' ')}</p>)}
        <small className="muted">Modelo {sample.modelo}. Fonte: <a href={sample.fonte.url} target="_blank" rel="noreferrer">{sample.fonte.titulo}, na Wikipédia</a>.</small>
      </section>}
      {uso && <section className="card" style={{ padding: 18, display: 'grid', gap: 10 }}>
        <h2>Uso</h2>
        <p style={{ margin: 0 }}><strong>Hoje: </strong>{uso.hoje} de {status.dailyLimit} pedidos{uso.erros ? `, ${uso.erros} com erro` : ''}.</p>
        <p style={{ margin: 0 }}><strong>Títulos prontos: </strong>{uso.prontos}. Cada um é escrito uma vez e vale para toda a rede.{uso.semFonte ? ` Sem artigo na Wikipédia: ${uso.semFonte}.` : ''}</p>
        {uso.ultimoErro && <p className="muted" style={{ margin: 0 }}>Último aviso, {quando(uso.ultimoErro.em)}: {uso.ultimoErro.mensagem}{uso.pausado ? ' Vai tentar de novo em alguns minutos.' : ''}</p>}
        <small className="muted">O dia vira junto com a cota do Google (meia-noite na Califórnia, de madrugada no Brasil). No plano gratuito o Google pode usar os textos recebidos para melhorar os produtos dele. Só vai conteúdo público da Wikipédia, nada de cliente.</small>
        <div className="actions">
          {uso.prontos > 0 && !confirming && <button type="button" className="btn" disabled={!!busy} onClick={() => setConfirming('wipe')}>Escrever tudo de novo</button>}
          {status.source === 'panel' && !confirming && <button type="button" className="btn" disabled={!!busy} onClick={() => setConfirming('remove')}>Remover chave</button>}
        </div>
        {confirming && <div className="alert" role="alert">
          {confirming === 'wipe' ? `Apagar ${uso.prontos === 1 ? 'o texto guardado' : `os ${uso.prontos} textos guardados`}? Cada título gasta um pedido novo quando for usado.` : 'Remover a chave do painel? Os textos já prontos continuam valendo; título novo sai com o texto de sempre.'}
          <div className="actions">
            <button type="button" className="btn" disabled={!!busy} onClick={() => setConfirming('')}>Cancelar</button>
            <button type="button" className="btn primary" disabled={!!busy} onClick={confirming === 'wipe' ? wipe : remove}>{busy === confirming ? 'Aguarde…' : 'Confirmar'}</button>
          </div>
        </div>}
      </section>}
    </>}
  </div>;
}
