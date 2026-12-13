import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';

const sources = { panel: 'cadastrada neste painel', env: 'vinda do arquivo .env do servidor' };

export default function TmdbSettings() {
  const [status, setStatus] = useState(null), [token, setToken] = useState(''), [busy, setBusy] = useState('');
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [confirming, setConfirming] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try { setStatus(await api('/admin/platform-settings/tmdb')); }
    catch (e) { setError(e.message || 'Falha ao carregar.'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (name, action, done) => {
    if (busy) return;
    setBusy(name); setError(''); setMessage('');
    try { await action(); setMessage(done); }
    catch (e) { setError(e.message || 'Falha na operação.'); }
    finally { setBusy(''); }
  };
  const save = (event) => {
    event.preventDefault();
    run('save', async () => {
      setStatus(await api('/admin/platform-settings/tmdb', { method: 'PUT', body: { token: token.trim() } }));
      setToken('');
    }, 'Chave validada no TMDB e salva.');
  };
  const test = () => run('test', () => api('/admin/platform-settings/tmdb/test', { method: 'POST' }), 'O TMDB aceitou a chave atual.');
  const remove = () => run('remove', async () => {
    setStatus(await api('/admin/platform-settings/tmdb', { method: 'DELETE' }));
    setConfirming(false);
  }, 'Chave do painel removida.');

  return <div style={{ display: 'grid', gap: 14, maxWidth: 600 }}>
    {error && <div className="alert" role="alert">{error}</div>}
    {message && <div className="notice" role="status">{message}</div>}
    {!status ? <p className="muted">{error ? <button type="button" className="btn" onClick={load}>Tentar novamente</button> : 'Carregando…'}</p> : <section className="card" style={{ padding: 18, display: 'grid', gap: 14 }}>
      <h2>Chave da API do TMDB</h2>
      <p className="muted">Usada somente pelo servidor para buscar capas, sinopses e episódios. A chave não é enviada para a TV e não pode ser lida de volta.</p>
      <p><strong>Situação: </strong>{status.configured ? `Configurada (${status.hint}), ${sources[status.source]}.` : 'Não configurada.'}</p>
      {status.unreadable && <div className="alert" role="alert">A chave salva no painel não pôde ser decifrada. Cadastre-a novamente.</div>}
      <form onSubmit={save} style={{ display: 'grid', gap: 10 }}>
        <label style={{ display: 'grid', gap: 5 }}>
          <strong>{status.source === 'panel' ? 'Trocar chave' : 'Nova chave'}</strong>
          <input type="password" autoComplete="off" spellCheck="false" required minLength={32} maxLength={1000}
            placeholder="API Read Access Token ou API Key" value={token} onChange={(e) => setToken(e.target.value)} />
        </label>
        <small className="muted">Copie em themoviedb.org, em Configurações da conta, na seção API.</small>
        <div><button className="btn primary" disabled={!!busy || !token.trim()}>{busy === 'save' ? 'Validando…' : 'Validar e salvar'}</button></div>
      </form>
      <div className="actions">
        <button type="button" className="btn" disabled={!!busy || !status.configured} onClick={test}>{busy === 'test' ? 'Testando…' : 'Testar chave atual'}</button>
        {status.source === 'panel' && !confirming && <button type="button" className="btn" disabled={!!busy} onClick={() => setConfirming(true)}>Remover chave</button>}
      </div>
      {confirming && <div className="alert" role="alert">
        Remover a chave do painel? Se não houver chave no .env, a TV fica sem capas e sinopses do TMDB.
        <div className="actions">
          <button type="button" className="btn" disabled={!!busy} onClick={() => setConfirming(false)}>Cancelar</button>
          <button type="button" className="btn primary" disabled={!!busy} onClick={remove}>{busy === 'remove' ? 'Removendo…' : 'Confirmar remoção'}</button>
        </div>
      </div>}
    </section>}
  </div>;
}
