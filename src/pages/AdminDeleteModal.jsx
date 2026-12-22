import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Modal, useUi } from "../ui.jsx";

/** A prévia vem do servidor; nenhum dado de exclusão é decidido pelo frontend. */
export default function AdminDeleteModal({ type, id, onClose, onDone, scoped = false }) {
  const root = scoped && type === "activation" ? `/admin/workspace/devices/activations/${id}`
    : type === "partner" ? `/admin/partners/${id}`
    : type === "device" ? `/admin/devices/registrations/${id}`
      : `/admin/devices/activations/${id}`;
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [deleteClients, setDeleteClients] = useState(false);
  const [deleteDevices, setDeleteDevices] = useState(false);
  const [busy, setBusy] = useState(false);
  const { toast } = useUi();
  useEffect(() => {
    let alive = true;
    api(`${root}/deletion-preview`).then((v) => { if (alive) setInfo(v); }).catch((e) => { if (alive) setError(e.message || "Erro ao consultar vínculos."); });
    return () => { alive = false; };
  }, [root]);
  // Popup simples (sim/não): nome/MAC de confirmação e motivo vão preenchidos automaticamente.
  const key = type === "partner" ? info?.name : info?.mac;
  const reason = "Exclusão confirmada no painel";
  const canDelete = Boolean(info && key && !busy);
  const submit = async () => {
    if (!canDelete) return;
    setBusy(true);
    setSubmitError("");
    try {
      const body = type === "partner" ? { confirmation: key, deleteClients, deleteDevices, reason }
        : { confirmMac: key, reason, ...(scoped ? {} : { force: true }) };
      const result = await api(root, { method: "DELETE", body });
      if (result?.deleted || (scoped && result?.ok)) {
        toast(type === "partner" ? "Cadastro arquivado. Encontre-o em Sistema → Lixeira." : "Exclusão administrativa concluída.");
        onDone?.(result);
      } else {
        setSubmitError("A API não confirmou a exclusão. Confira o log do backend antes de repetir a operação.");
      }
    } catch (e) {
      setSubmitError(`${e?.message || "Não foi possível excluir."}${e?.code ? ` (${e.code})` : ""}`);
    } finally { setBusy(false); }
  };
  const title = type === "partner" ? "Apagar revenda / parceiro?" : type === "device" ? "Apagar aparelho?" : "Apagar ativação?";
  return (
    <Modal title={title} onClose={onClose} wide>
      {error && <p role="alert" className="muted">{error}</p>}
      {!info && !error && <p className="muted">Verificando os vínculos e o histórico…</p>}
      {info && <>
        <div style={{ padding: 14, border: "1px solid var(--border, #6f7681)", borderRadius: 12, marginBottom: 16 }}>
          <strong>Vai apagar: {info.name || info.mac}</strong>
          <p className="muted" style={{ marginBottom: 0 }}>
            {type === "partner" ? `Clientes: ${info.clients} · Ativações: ${info.activations} (licenças independentes da revenda: ${info.independentLicenseActivations}) · Aparelhos exclusivos: ${info.exclusiveDevices} · Códigos: ${info.codes} · Usuários: ${info.users}`
              : type === "device" ? `Todas as ativações deste aparelho: ${info.activations} · Acessos Web: ${info.webAccesses}`
                : `Status: ${info.status} · Outras ativações no aparelho: ${info.otherActivations}`}
          </p>
        </div>
        {type === "partner" ? <>
          <p><strong>Enviar à Lixeira:</strong> os acessos ao portal e os códigos serão desativados. O cadastro será arquivado em <strong>Sistema → Lixeira</strong>, onde a DeltaTV poderá restaurar ou excluir definitivamente. O histórico financeiro permanece até uma eventual exclusão definitiva confirmada.</p>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0" }}>
            <input type="checkbox" checked={deleteClients} onChange={(e) => setDeleteClients(e.target.checked)} />
            <span><strong>Apagar também os clientes cadastrados</strong><div className="muted">{info.clients} fichas privadas de clientes desta revenda serão excluídas permanentemente; clientes globais, licenças e dados financeiros permanecem.</div></span>
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0" }}>
            <input type="checkbox" checked={deleteDevices} onChange={(e) => setDeleteDevices(e.target.checked)} />
            <span><strong>Apagar também os vínculos e dispositivos exclusivos</strong><div className="muted">{info.activations} ativações vinculadas serão excluídas e até {info.exclusiveDevices} aparelhos exclusivos poderão ser removidos. Aparelhos compartilhados com terceiros serão preservados.</div></span>
          </label>
          {!deleteDevices && <p className="muted">Mantendo os dispositivos: ativações ligadas à parceria perdem o acesso; licenças individuais independentes podem continuar válidas até vencer.</p>}
          {!deleteClients && <p className="muted">Mantendo os clientes: as fichas permanecem no cadastro arquivado, disponíveis para futura recuperação administrativa.</p>}
        </> : <p>
          {type === "device" ? "Todos os vínculos e sessões deste MAC serão apagados, inclusive os pertencentes a outras parcerias."
            : "Só esta ativação será apagada. As demais ativações do mesmo aparelho serão mantidas."}
          {" "}Registros financeiros e de auditoria serão preservados.
        </p>}
        {submitError && <p role="alert" className="error" style={{ overflowWrap: "anywhere" }}>{submitError}</p>}
        <div className="actions" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button className="btn" onClick={onClose} disabled={busy}>Não</button>
          <button className="btn danger" onClick={submit} disabled={!canDelete}>{busy ? "Apagando…" : "Sim, apagar"}</button>
        </div>
      </>}
    </Modal>
  );
}
