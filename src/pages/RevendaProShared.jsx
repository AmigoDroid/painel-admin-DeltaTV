/** Peças usadas pelas telas do Revenda Pro. */
import { useState } from "react";
import { Badge, Modal, useAction } from "../ui.jsx";

export const brl = (cents) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const STATE = { trial: ["Teste grátis", "info"], active: ["Ativa", "ok"], grace: ["Vencida (na carência)", "warn"], disabled: ["Desativada", "bad"] };
export const State = ({ account }) => account.status !== "active"
  ? <Badge status={account.status} />
  : <Badge status={account.state} label={STATE[account.state]?.[0]} />;

/** Formulário em modal: envia uma vez, mostra o erro do servidor e fecha só quando dá certo. */
export function FormModal({ title, submitLabel, valid, danger, onSubmit, onClose, onDone, success, children }) {
  const run = useAction();
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const ok = await run(onSubmit, success);
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className={`btn ${danger ? "danger" : "primary"}`} disabled={!valid || busy}>{busy ? "Aguarde…" : submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}
