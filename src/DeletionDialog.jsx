import { useEffect, useState } from 'react';
import { api } from './api.js';
import './deletion-dialog.css';
import {Modal} from './ui.jsx';

/** Exclusão operacional, com diagnóstico ANTES da confirmação e escopo validado no backend. */
export default function DeletionDialog({kind,item,url,onClose,onDeleted,scoped=false,query={}}) {
  const [preview,setPreview]=useState(null);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [replacementProviderId,setReplacement]=useState('');
  const expected=kind==='code'?item.code:item.name;
  useEffect(()=>{
    let alive=true;
    setLoading(true);
    api(`${url}/deletion-preview`,{query}).then(p=>{if(alive)setPreview(p)}).catch(e=>{if(alive)setError(e.message)}).finally(()=>{if(alive)setLoading(false)});
    return()=>{alive=false};
  },[url]);
  const deleteNow=async e=>{
    e.preventDefault();
    if(saving) return;
    setSaving(true);setError('');
    try{
      // Popup simples (sim/não): a confirmação e o motivo vão preenchidos; sem substituto, as TVs ficam sem esse servidor.
      const body={...(scoped?{}:{confirmation:expected}),reason:'Exclusão confirmada no painel',...(kind==='provider'?{replacementProviderId:replacementProviderId||null,force:!replacementProviderId}: {})};
      await api(url,{method:'DELETE',body,query});
      onDeleted();
    }catch(e){setError(e.message)}finally{setSaving(false)}
  };
  return <Modal title={`Apagar ${kind==='code'?'código':'servidor'}?`} onClose={onClose}>
    <form className="delta-delete-dialog delta-delete-dialog-embedded" onSubmit={deleteNow}>
      <p>Vai apagar <strong>{expected}</strong>: ele sai das listas e deixa de receber novas ativações. O histórico fica guardado para auditoria.</p>
      {loading?<p>Verificando dependências…</p>:preview&&<div className="delta-delete-impact">
        {kind==='code'?<><b>Impacto do código</b><p>{preview.liveActivations} ativação(ões) vigente(s), {preview.financialCharges} lançamento(s) financeiro(s), {preview.pools} vínculo(s) com servidores.</p></>:
          <><b>Impacto do servidor</b><p>{preview.liveActivations} TV(s) em uso, {preview.codes} código(s) e {preview.pools} associação(ões) a pools.</p>
          <label>Servidor substituto (recomendado)
            <select value={replacementProviderId} onChange={e=>{setReplacement(e.target.value);setForce(false)}}>
              <option value="">Sem substituto automático</option>
              {(preview.alternatives||[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          {preview.liveActivations>0&&!replacementProviderId&&<p className="delta-delete-warning">Sem substituto, as TVs que usam este servidor podem perder o conteúdo.</p>}</>}
        {preview.warning&&<p className="delta-delete-warning">{preview.warning}</p>}
      </div>}
      {error&&<p className="delta-delete-error" role="alert">{error}</p>}
      <div className="delta-delete-actions"><button type="button" onClick={onClose}>Não</button><button className="delta-delete-danger" type="submit" disabled={loading||saving||!preview}>{saving?'Apagando…':'Sim, apagar'}</button></div>
    </form>
  </Modal>;
}
