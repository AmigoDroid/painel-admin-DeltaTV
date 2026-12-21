// Quadro "Sistemas no ar" no rodapé do menu: resume a saúde da plataforma em uma linha.
import { useInsights } from "./insights.js";

export default function SidebarStatus({ onOpen }) {
  const { data } = useInsights();
  const s = data?.services;
  if (!s) return null;
  const problems = [];
  if (s.database?.state === "down") problems.push("banco de dados fora");
  if (s.whatsapp?.state === "down") problems.push("WhatsApp fora");
  if (data.dns?.down) problems.push(`${data.dns.down} DNS fora`);
  if (s.host?.diskPercent >= 90) problems.push(`disco em ${s.host.diskPercent}%`);
  const warn = problems.length > 0;
  return (
    <button type="button" className={`cc-status ${warn ? "warn" : ""}`} onClick={onOpen}>
      <span className="cc-status__title">
        <i className="cc-dot" aria-hidden="true" />
        {warn ? "Precisa de atenção" : "Sistemas no ar"}
      </span>
      <span className="cc-status__text">
        {warn
          ? problems.join(" · ")
          : `API, banco${s.whatsapp?.state === "ok" ? ", WhatsApp" : ""} e ${data.dns?.up ?? s.dns?.up ?? 0} DNS respondendo`}
      </span>
    </button>
  );
}
