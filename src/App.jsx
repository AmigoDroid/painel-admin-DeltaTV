import { closeChatDock } from "./chatDock.js";
import EmergencyDnsPage from "./EmergencyDnsPage.jsx";
import { Breadcrumb, PlatformBrand } from "../shared/PanelExperience.jsx";
import Superadmin from "./pages/Superadmin.jsx";
import {
  panelAllows,
  adminPageAllowed,
  adminScopedView,
} from "../shared/permissions.js";
import TaskFinder from "@deltatv/ui/TaskFinder";
import AppInstallSpotlight from "@deltatv/ui/AppInstallSpotlight";
import { TASKS } from "./task-directory.js";
import { connectRealtime } from "./realtime.js";
import { useEffect, useRef, useState } from "react";
import { api, getAuth, login, logout } from "./api.js";
import { UiProvider, Field, useAction, BrandMark } from "./ui.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import NetworkWorkspace from "./pages/NetworkWorkspace.jsx";
import { resolveLegacyRoute } from "./work-areas.js";
import { useSimpleMode } from "@deltatv/ui/useSimpleMode";
import { EasyPageGuide } from "@deltatv/ui/EasyStart";
import ServerMonitor from "./pages/ServerMonitor.jsx";
import VpsMonitor from "./pages/VpsMonitor.jsx";
import Security from "./pages/Security.jsx";
import SidebarStatus from "./SidebarStatus.jsx";
import "./command-center.css";
import VpsFiles from "./pages/VpsFiles.jsx";
import Licenses from "./pages/Licenses.jsx";
import Partners, { Resellers } from "./pages/Partners.jsx";

import ServicePackages from "./pages/ServicePackages.jsx";
import PartnerTrash from "./pages/PartnerTrash.jsx";
import Devices from "./pages/Devices.jsx";
import LicenseActivation from "./pages/LicenseActivation.jsx";
import Unlinked from "./pages/Unlinked.jsx";
import Sources from "./pages/Sources.jsx";
import Billing from "./pages/Billing.jsx";
import Pix from "./pages/Pix.jsx";
import PaymentGateways from "./pages/PaymentGateways.jsx";
import NetworkFinance from "./pages/NetworkFinance.jsx";
import NetworkFinanceSuperadmin from "./pages/NetworkFinanceSuperadmin.jsx";
import PayDeltaTv, { AdminPaymentsOverview } from "./pages/AdminPayments.jsx";
import { useUpdate } from "./update.js";
import { InstallButton } from "./install.jsx";
import SuperadminBalance, { AdminBalance } from "./pages/Balance.jsx";
import MySales, { AdminSalesOverview } from "./pages/AdminSales.jsx";
import GlobalSettings from "./pages/GlobalSettings.jsx";
import Backup from "./pages/Backup.jsx";
import RestoreProgress from "./RestoreProgress.jsx";
import Credits from "./pages/Credits.jsx";
import DistributionNetwork from "./pages/DistributionNetwork.jsx";
import Audit from "./pages/Audit.jsx";
import DeviceAccess from "./pages/DeviceAccess.jsx";
import Clients from "./pages/Clients.jsx";
import Commerce3 from "./pages/Commerce3.jsx";
import SupportCenter from "./pages/SupportCenter.jsx";
import Users from "./pages/Users.jsx";
import LoginHistory from "./pages/LoginHistory.jsx";
import Mail from "./pages/Mail.jsx";
import Notifications from "./pages/Notifications.jsx";
import WebAccessPage from "./pages/WebAccess.jsx";
import Downloads from "./pages/Downloads.jsx";
import ProfilePage from "./ProfilePage.jsx";
import WhiteLabel from "./pages/WhiteLabel.jsx";
import ClientApps from "./pages/ClientApps.jsx";
import HelpManagement from "./pages/HelpManagement.jsx";
import RevendaPro from "./pages/RevendaPro.jsx";

const WebAccess = () => <WebAccessPage admin />;

const PAGES = {
  control: ["Central DeltaTV", Superadmin],
  workspace: ["Minha rede", NetworkWorkspace],
  invitations: [
    "Links de convite",
    () => <NetworkWorkspace section="invitations" />,
  ],
  conta: ["Minha conta", ProfilePage],
  dashboard: ["Início", Dashboard],
  vpsmonitor: ["Servidor / VPS", VpsMonitor],
  vpsfiles: ["Arquivos da VPS", VpsFiles],
  security: ["Segurança", Security],
  webaccess: ["Player Web", WebAccess],
  whiteLabel: ["Aplicativos white-label", WhiteLabel],
  clientApps: ["Apps da plataforma", ClientApps],
  "ativar-tv": ["Ativar TV", LicenseActivation],
  licenses: ["Licenças das TVs", Licenses],
  devices: ["TVs e dispositivos", Devices],
  unlinked: ["TVs sem configuração", Unlinked],
  partners: ["Gerenciar parceiros", Partners],
  servermonitor: ["Qualidade dos servidores", ServerMonitor],
  emergencydns: ["Troca emergencial de DNS", EmergencyDnsPage],
  sources: ["Fontes globais de conteúdo", Sources],
  resellers: ["Revendas", Resellers],
  revendapro: ["Revenda Pro", RevendaPro],
  network: ["Rede de distribuição", DistributionNetwork],
  "portal-sales": ["Gerenciar parceiros", Partners],
  support: ["Resolver problema da TV", () => <SupportCenter base="/admin" />],
  trash: ["Lixeira", PartnerTrash],
  clients: ["Clientes", Clients],
  credits: ["Créditos", Credits],
  downloads: ["Aplicativos", Downloads],
  "network-finance": ["Recebimentos da minha rede", NetworkFinance],
  "finance-networks": ["Financeiro das redes", NetworkFinanceSuperadmin],
  balanco: ["Balanço financeiro", SuperadminBalance],
  "minhas-vendas": ["Minhas vendas", MySales],
  "admin-sales": ["Vendas dos Admins", AdminSalesOverview],
  "pagar-deltatv": ["Pagar a DeltaTV", PayDeltaTv],
  "admin-payments": ["Pagamentos dos Admins", AdminPaymentsOverview],
  billing: ["Financeiro", Billing],
  gateways: ["Gateways de pagamento", PaymentGateways],
  pix: ["Pix (legado)", Pix],
  pricing: ["Pacotes de serviço", ServicePackages],
  "service-packages": ["Pacotes de serviço", ServicePackages],
  "global-config": ["Configurações Globais", GlobalSettings],
  backup: ["Backup e restauração", Backup],
  commerce3: ["Planos SaaS e comissões", Commerce3],
  help: ["Central de Ajuda", HelpManagement],
  users: ["Usuários", Users],
  loginhistory: ["Histórico de login", LoginHistory],
  notifications: ["Notificações", Notifications],
  mail: ["E-mails", Mail],
  audit: ["Auditoria", Audit],
};

// Menu em áreas (Central de comando): cada área agrupa telas parecidas e abre a lista
// das suas funções. As rotas, os ids das páginas e as permissões são os mesmos de antes;
// só a arrumação mudou. A mesma lista alimenta o menu lateral e a tela inicial.
const GROUPS = [
  { id: "inicio", label: "Início", icon: "dashboard", items: ["dashboard", "control"] },
  { id: "redes", section: "Operação", label: "Redes e revendas", icon: "workspace",
    items: ["workspace", "partners", "resellers", "revendapro", "network", "invitations", 'service-packages'] },
  { id: "tvs", section: "Operação", label: "TVs e clientes", icon: "devices",
    items: ["devices", "ativar-tv", "licenses", "clients", "unlinked", "webaccess"] },
  { id: "conteudo", section: "Operação", label: "Conteúdo e DNS", icon: "globe", items: ["sources", "servermonitor", "emergencydns"] },
  { id: "suporte", section: "Operação", label: "Suporte", icon: "support", items: ["support", "help", "notifications"] },
  { id: "financeiro", section: "Negócio", label: "Financeiro", icon: "billing",
    items: ["balanco", "billing", "network-finance", "finance-networks", "minhas-vendas", "admin-sales", "pagar-deltatv", "admin-payments", "credits", "gateways"] },
  { id: "apps", section: "Negócio", label: "Apps e white label", icon: "whiteLabel", items: ["downloads", "clientApps", "whiteLabel"] },
  { id: "seguranca", section: "Administração", label: "Segurança e acessos", icon: "security", items: ["security", "users"] },
  { id: "config", section: "Administração", label: "Configurações", icon: "settings", items: ["global-config", "backup", "conta"] },
];
// Ferramentas de infraestrutura: abertas para o Superadmin; para os demais ficam em "Mais ferramentas".
const EXTRA_GROUPS = [
  { id: "sistema", section: "Infra", label: "Sistema", icon: "vpsmonitor",
    items: ["vpsmonitor", "vpsfiles", "trash", "loginhistory", "audit", "mail"] },
];
const ALL_AREAS = [...GROUPS, ...EXTRA_GROUPS];
const areaOf = (page) => ALL_AREAS.find((g) => g.items.includes(page));

// Ícones do menu (traço simples, herdam a cor do texto).
const ICONS = {
  pagamentos: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 11h18M8 16h3" />
    </>
  ),
  dispositivos: (
    <>
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  licenciamento: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9" />
    </>
  ),
  ativacao: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M9 12l2 2 4-5" />
    </>
  ),
  conta: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-8 15-8 16 0" />
    </>
  ),
  workspace: (
    <>
      <circle cx="12" cy="5" r="2" />
      <circle cx="5" cy="18" r="2" />
      <circle cx="19" cy="18" r="2" />
      <path d="M12 7v5M5 16l7-4 7 4" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </>
  ),
  vpsmonitor: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 9h10M7 13h4m3 0h3M7 17h10" />
    </>
  ),
  security: (
    <>
      <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </>
  ),
  backup: (
    <>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </>
  ),
  vpsfiles: (
    <>
      <path d="M3 6h6l2 2h10v12H3z" />
      <path d="M3 10h18" />
    </>
  ),
  "ativar-tv": (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M8 12l3 3 5-6" />
    </>
  ),
  licenses: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M16 7l3 3M14 9l2 2" />
    </>
  ),
  partners: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
      <path d="M16 4.8a3.5 3.5 0 010 6.4M18.5 14.8c1.7.7 2.8 2.3 3 5.2" />
    </>
  ),
  servermonitor: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M6 14h3l2-5 3 8 2-4h2" />
    </>
  ),
  emergencydns: (
    <>
      <path d="M4 6h16M4 12h12M4 18h16" />
      <path d="M17 9l3 3-3 3" />
    </>
  ),
  commerce3: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 10h10M7 14h8" />
    </>
  ),
  "portal-sales": (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M7 12h10M7 16h6" />
    </>
  ),
  network: (
    <>
      <circle cx="12" cy="5" r="2" />
      <circle cx="5" cy="18" r="2" />
      <circle cx="19" cy="18" r="2" />
      <path d="M12 7v5M5 16l7-4 7 4" />
    </>
  ),
  invitations: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 8 9 6 9-6" />
    </>
  ),
  resellers: (
    <>
      <path d="M4 9l1.5-5h13L20 9" />
      <path d="M4 9a2.5 2.5 0 005 0 2.5 2.5 0 005 0 2.5 2.5 0 005 0" />
      <path d="M5 12v8h14v-8M10 20v-5h4v5" />
    </>
  ),
  revendapro: (
    <>
      <path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1-4.5-4.3 6.1-.8z" />
    </>
  ),
  clients: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6" />
    </>
  ),
  support: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="m15 15 6 6M7 10h6M10 7v6" />
    </>
  ),
  devices: (
    <>
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  unlinked: (
    <>
      <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
      <path d="M4 4l16 16" />
    </>
  ),
  sources: (
    <>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </>
  ),
  "network-finance": (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 11h18M8 16h3" />
    </>
  ),
  "finance-networks": (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 11h18M8 16h3" />
    </>
  ),
  billing: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10.5h18M7 15h3" />
    </>
  ),
  pricing: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M7 9h10M7 13h7M7 17h5" />
    </>
  ),
  "service-packages": (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M7 8h10M7 12h10M7 16h6" />
    </>
  ),
  gateways: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M3 10h18M7 15h6" />
    </>
  ),
  pix: (
    <>
      <path d="M12 2.8l9.2 9.2-9.2 9.2L2.8 12z" />
      <path d="M12 8l4 4-4 4-4-4z" />
    </>
  ),
  credits: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M14.8 9.3c-.5-.9-1.5-1.3-2.8-1.3-1.7 0-2.8.8-2.8 2 0 3 5.6 1.2 5.6 4.2 0 1.2-1.1 2-2.8 2-1.3 0-2.4-.5-2.9-1.4M12 6.5V8m0 8v1.5" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6" />
    </>
  ),
  users: <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z" />,
  loginhistory: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </>
  ),
  notifications: (
    <>
      <path d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  downloads: (
    <>
      <path d="M12 3v12M7 10.5l5 5 5-5" />
      <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
    </>
  ),
  help: (
    <>
      <path d="M4 5h7a3 3 0 0 1 3 3v12a3 3 0 0 0-3-3H4zM20 5h-4a3 3 0 0 0-3 3v12a3 3 0 0 1 3-3h4z" />
    </>
  ),
  whiteLabel: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 9h8M8 13h8M8 17h5" />
    </>
  ),
  webaccess: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>
  ),
  audit: (
    <>
      <path d="M8 3h8v3H8z" />
      <path d="M6 5H5a1 1 0 00-1 1v14a1 1 0 001 1h14a1 1 0 001-1V6a1 1 0 00-1-1h-1M8 12h8M8 16h5" />
    </>
  ),
};
ICONS.balanco = (
  <>
    <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
  </>
);
ICONS["minhas-vendas"] = ICONS["admin-sales"] = ICONS.commerce3;
ICONS["pagar-deltatv"] = ICONS["admin-payments"] = ICONS.pix;
ICONS.globe = (
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
  </>
);
ICONS.settings = (
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
  </>
);
const NavIcon = ({ k }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {ICONS[k] || ICONS.dashboard}
  </svg>
);

function Login({ onDeviceAccess }) {
  const run = useAction();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await run(() => login(email, password));
    setBusy(false);
  };
  return (
    <div className="auth">
      <div className="login card">
        <div className="auth-brand">
          <BrandMark size={44} />
          <div>
            <strong>
              <PlatformBrand />
            </strong>
            <span>Painel de licenciamento</span>
          </div>
        </div>
        <h2>Entrar</h2>
        <p className="muted auth-sub">Use o e-mail e a senha da sua conta.</p>
        <form onSubmit={submit}>
          <Field label="E-mail">
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Field label="Senha">
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>
          <button className="btn primary block" disabled={busy}>
            {busy ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <div className="auth-alt">
          <button className="btn sm" onClick={onDeviceAccess}>
            Acessar com a chave da TV
          </button>
          <InstallButton className="btn sm install-login" />
        </div>
      </div>
    </div>
  );
}

/** Perfil no canto superior direito: avatar + nome; ao clicar abre e-mail e "Sair". */
function UserMenu({ user, onAccount }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const initial = (user.name || user.email || "?")
    .trim()
    .charAt(0)
    .toUpperCase();
  return (
    <div className="usermenu" ref={ref}>
      <button
        type="button"
        className="usermenu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="avatar" aria-hidden="true">
          {initial}
        </span>
        <span className="usermenu-name">{user.name || user.email}</span>
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="usermenu-pop" role="menu">
          <div className="who">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button
            type="button"
            className="btn sm"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onAccount();
            }}
          >
            Minha conta
          </button>
          {user.role === "admin" && (
            <a
              className="btn sm"
              role="menuitem"
              href="https://parceiro.deltatv.com.br"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir meu Painel do Parceiro
            </a>
          )}
          {user.role === "admin" && (
            <a
              className="btn sm"
              role="menuitem"
              href="https://revenda.deltatv.com.br"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir minha Revenda
            </a>
          )}
          <button
            type="button"
            className="btn sm"
            role="menuitem"
            onClick={() => { closeChatDock(); logout(); }}
          >
            Sair
          </button>
        </div>
      )}
    </div>
  );
}

function Shell({ user }) {
  const [simpleMode, setSimpleMode] = useSimpleMode("admin");
  // Itens do menu são conveniência: cada rota é protegida por permissão no backend.
  // As opções dos Admins são permitidas pelo mesmo catálogo e aparecem na mesma navegação.
  // APIs globais não são expostas: módulos delegáveis abrem sua versão isolada por rede.
  const hidden = (k) =>
    !adminPageAllowed(k, user) || (user.role === "support" && k === "audit");
  const canOpenPage = (id) => Boolean(PAGES[id]) && !hidden(id);
  const allowed = (id) => canOpenPage(id);
  // Endereços antigos de sub-dashboards (#area/..., #pagamentos) abrem direto a função correspondente.
  const fromHash = () => {
    const id = resolveLegacyRoute(location.hash.slice(1));
    return allowed(id)
      ? id
      : canOpenPage("dashboard")
        ? "dashboard"
        : canOpenPage("workspace")
          ? "workspace"
          : "conta";
  };
  const [page, setPage] = useState(fromHash);
  const permissionsFingerprint = (
    user.delegatedPermissions ||
    user.permissions ||
    []
  ).join("|");
  useEffect(() => {
    if (!canOpenPage(page)) setPage(fromHash());
    // Reavaliar menus, deep links e página aberta ao receber permissões novas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissionsFingerprint, user.role]);
  const newVersion = useUpdate();
  const [open, setOpen] = useState(false); // gaveta do menu em tela pequena
  const [moreTools, setMoreTools] = useState(() =>
    EXTRA_GROUPS.some((g) => g.items.includes(page)),
  );
  useEffect(() => {
    if (location.hash.slice(1) !== page) location.hash = page;
  }, [page]);
  // Botão voltar/avançar do navegador e links #pagina: sincroniza a tela com o endereço (e barra páginas sem permissão).
  useEffect(() => {
    const onHash = () => setPage(fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.role, permissionsFingerprint]);
  const Current = PAGES[page]?.[1] || Dashboard;
  const adminView = user.role === "admin" ? adminScopedView(page) : null;
  const go = (k) => {
    if (k === "pricing") k = "service-packages";
    if (!allowed(k)) return;
    setPage(k);
    setOpen(false);
    window.scrollTo(0, 0);
  };
  // Esc fecha a gaveta; ao voltar para tela grande ela não fica "aberta" escondida.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Selos do menu: dispositivos aguardando vínculo e cadastros de revenda aguardando aprovação. Falhar aqui nunca atrapalha o painel.
  const [badges, setBadges] = useState({});
  const refreshCounts = () => {
    if (user.role === "admin") return; // não consultar contagens globais da DeltaTV
    api("/admin/devices/unlinked", { query: { pageSize: 1 } })
      .then((r) => setBadges((b) => ({ ...b, unlinked: r.meta.total })))
      .catch(() => {});
    api("/admin/partners", { query: { status: "pending", pageSize: 1 } })
      .then((r) => setBadges((b) => ({ ...b, resellers: r.meta.total })))
      .catch(() => {});
  };
  useEffect(() => {
    refreshCounts();
    const t = setInterval(() => {
      if (!document.hidden) refreshCounts();
    }, 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Área aberta no menu: acompanha a página atual, e o usuário pode abrir/fechar outras.
  const [expanded, setExpanded] = useState(() => areaOf(page)?.id || null);
  useEffect(() => {
    const area = areaOf(page);
    if (area) setExpanded(area.id);
  }, [page]);
  const visibleAreas = ALL_AREAS.filter((g) => g.items.some(allowed));
  const renderMenuGroup = (g) => {
    const menuItems = g.items.filter(allowed);
    if (!menuItems.length) return null;
    const previous = visibleAreas[visibleAreas.indexOf(g) - 1];
    const showHeading = g.section && g.section !== previous?.section;
    const current = menuItems.includes(page);
    const single = menuItems.length === 1;
    const isOpen = !single && expanded === g.id;
    const total = menuItems.reduce((sum, k) => sum + (badges[k] || 0), 0);
    const openArea = (event) => {
      if (single) return go(menuItems[0]);
      if (isOpen) return setExpanded(null);
      setExpanded(g.id);
      // Na gaveta e em qualquer toque (celular, tablet ou "versão para computador") a categoria só mostra os itens:
      // abrir uma tela aqui tiraria o menu da frente antes da escolha. Com o mouse, já abre a primeira tela.
      const pointer = event.nativeEvent?.pointerType;
      const touch = pointer ? pointer !== "mouse" : Boolean(window.matchMedia?.("(any-pointer: coarse)").matches);
      if (open || touch) {
        const head = event.currentTarget;
        requestAnimationFrame(() => head.parentElement?.scrollIntoView?.({ block: "nearest" }));
        return undefined;
      }
      if (!current) go(menuItems[0]);
    };
    return (
      <div className={`nav-group nav-area ${current ? "current" : ""}`} key={g.id}>
        {showHeading && <div className="nav-heading">{g.section}</div>}
        <button
          type="button"
          className={`nav nav-area__head ${current ? "active" : ""}`}
          aria-expanded={single ? undefined : isOpen}
          aria-current={single && current ? "page" : undefined}
          onClick={openArea}
        >
          <span className="nav__label">
            <NavIcon k={g.icon} />
            {single ? pageLabel(menuItems[0], g.label) : g.label}
          </span>
          {total > 0 && !isOpen && (
            <span className="count">{total > 99 ? "99+" : total}</span>
          )}
          {!single && (
            <svg className="nav-area__chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d={isOpen ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
            </svg>
          )}
        </button>
        {isOpen && (
          <div className="nav-sub">
            {menuItems.map((k) => (
              <button
                type="button"
                key={k}
                className={`nav nav-sub__item ${page === k ? "active" : ""}`}
                aria-current={page === k ? "page" : undefined}
                onClick={() => go(k)}
              >
                <span className="nav__label">{k === "dashboard" ? "Painel de hoje" : PAGES[k][0]}</span>
                {badges[k] > 0 && (
                  <span className="count">
                    {badges[k] > 99 ? "99+" : badges[k]}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };
  // Área com uma só tela aparece com o nome da área (ex.: "Início"), não o da tela.
  const pageLabel = (k, areaLabel) => (k === "dashboard" ? areaLabel : PAGES[k][0]);
  // Mesmas funções do menu lateral, em cartões na tela inicial (o painel inicial já é a primeira entrada).
  const homeGroups = ALL_AREAS.map((g) => ({
    label: g.label,
    items: g.items
      .filter((k) => k !== "dashboard" && allowed(k))
      .map((k) => ({
        id: k,
        label: PAGES[k][0],
        icon: <NavIcon k={k} />,
        badge: badges[k],
      })),
  }));
  return (
    <div className="layout cc">
      <aside className={`sidebar ${open ? "open" : ""}`} id="menu-principal">
        <div className="brand">
          <BrandMark size={32} />
          <div>
            <strong>
              <PlatformBrand />
            </strong>
            <span>Central de comando</span>
          </div>
          <button
            type="button"
            className="sidebar-close"
            aria-label="Fechar menu"
            onClick={() => setOpen(false)}
          >
            ×
          </button>
        </div>
        <nav className="nav-scroll" aria-label="Menu principal">
          {GROUPS.map(renderMenuGroup)}
          {user.role === "superadmin"
            ? EXTRA_GROUPS.map(renderMenuGroup)
            : EXTRA_GROUPS.some((g) => g.items.some(allowed)) && (
                <div className="nav-group">
                  <button
                    type="button"
                    className="nav"
                    aria-expanded={moreTools}
                    onClick={() => setMoreTools((v) => !v)}
                  >
                    <span className="nav__label">
                      <NavIcon k="settings" /> Mais ferramentas
                    </span>
                    <span aria-hidden="true">{moreTools ? "−" : "+"}</span>
                  </button>
                  {moreTools && EXTRA_GROUPS.map(renderMenuGroup)}
                </div>
              )}
        </nav>
        <InstallButton className="btn install-side" />
        <button
          type="button"
          className="easy-mode-button easy-mode-side"
          aria-pressed={!simpleMode}
          onClick={() => setSimpleMode((s) => !s)}
        >
          {simpleMode ? "Guia das telas: ligado" : "Guia das telas: desligado"}
        </button>
        {allowed("dashboard") && <SidebarStatus onOpen={() => go(allowed("vpsmonitor") ? "vpsmonitor" : "dashboard")} />}
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="main">
        <div className="topbar">
          <button
            type="button"
            className="icon menu-btn"
            aria-label="Abrir menu"
            aria-controls="menu-principal"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <strong className="topbar-title">{PAGES[page][0]}</strong>
          {badges.unlinked > 0 || badges.resellers > 0 ? (
            <span className="count" aria-label="Itens aguardando">
              {(badges.unlinked || 0) + (badges.resellers || 0)}
            </span>
          ) : null}
          <button
            type="button"
            className="easy-mode-button"
            aria-pressed={!simpleMode}
            onClick={() => setSimpleMode((s) => !s)}
          >
            {simpleMode
              ? "Guia das telas: ligado"
              : "Guia das telas: desligado"}
          </button>
          <UserMenu user={user} onAccount={() => go("conta")} />
        </div>
        <main className="content">
          {newVersion && (
            <div className="card" role="status" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
              <span>O painel foi atualizado e tem novidades.</span>
              <button type="button" className="btn primary" onClick={() => window.location.reload()}>Atualizar agora</button>
            </div>
          )}
          <Breadcrumb
            panel="admin"
            current={PAGES[page][0]}
            onHome={() =>
              go(canOpenPage("dashboard") ? "dashboard" : "workspace")
            }
          />
          {page === "workspace" && (
            <AppInstallSpotlight onOpen={() => go("downloads")} />
          )}
          <TaskFinder
            tasks={TASKS.filter((task) => allowed(task.route))}
            onNavigate={go}
          />
          {simpleMode && page !== "dashboard" && (
            <EasyPageGuide
              role="admin"
              page={page}
              onBack={() => go("dashboard")}
            />
          )}
          {user.role === "admin" && page === "network-finance" ? (
            <NetworkFinance />
          ) : user.role === "admin" && page === "pagar-deltatv" ? (
            <PayDeltaTv />
          ) : user.role === "admin" && page === "balanco" ? (
            <AdminBalance />
          ) : user.role === "admin" && page === "minhas-vendas" ? (
            <MySales />
          ) : user.role === "admin" && page === "devices" ? (
            <Devices key={page} scoped />
          ) : user.role === "admin" && page !== "downloads" && page !== "revendapro" ? (
            <NetworkWorkspace
              key={page}
              section={adminView || "workspace"}
              onNavigate={go}
            />
          ) : (
            <Current
              onChanged={refreshCounts}
              menu={homeGroups}
              onNavigate={go}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  useEffect(() => connectRealtime(), []);
  const [auth, setAuth] = useState(getAuth());
  useEffect(() => {
    const h = () => setAuth(getAuth());
    window.addEventListener("auth-changed", h);
    return () => window.removeEventListener("auth-changed", h);
  }, []);
  // Login de dispositivo (MAC + chave da TV): sessão própria, limitada a um dispositivo; independente do login do painel.
  const [deviceMode, setDeviceMode] = useState(
    () => location.hash === "#dispositivo",
  );
  const toDevice = (on) => {
    setDeviceMode(on);
    location.hash = on ? "dispositivo" : "";
  };
  return (
    <UiProvider>
      <RestoreProgress>
        {panelAllows("admin", auth?.user) ? (
          <Shell key={auth.user.id} user={auth.user} />
        ) : deviceMode ? (
          <DeviceAccess onBack={() => toDevice(false)} />
        ) : (
          <Login onDeviceAccess={() => toDevice(true)} />
        )}
      </RestoreProgress>
    </UiProvider>
  );
}
