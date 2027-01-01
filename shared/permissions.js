/** Server authorization remains mandatory; this guard controls rendering only. */
export const PANEL_ROLES = {
  admin: ["superadmin", "admin", "support"],
  revenda: ["partner"],
  parceiro: ["partner"],
};
export const panelAllows = (panel, user) =>
  Boolean(user?.id && PANEL_ROLES[panel]?.includes(user.role));

const ADMIN_PAGES = {
  dashboard: "dashboard:read",
  licenses: "licenses:read",
  partners: "partners:read",
  resellers: "partners:read",
  clients: "clients:read",
  billing: "billing:read",
  pix: "billing:read",
  gateways: "billing:read",
  "global-config": "billing:read",
  "service-packages": "partners:read",
  credits: "billing:read",
  devices: "devices:read",
  unlinked: "devices:read",
  support: "devices:read",
  sources: "sources:read",
  webaccess: "web:read",
  downloads: "downloads:read",
  audit: "audit:read",
  servermonitor: "devices:read",
};
// Páginas compartilhadas com a DeltaTV que já possuem leitura/escrita isoladas por rede.
// Uma página ausente daqui continua indisponível para Admins até ter API tenant-safe.
export const ADMIN_SCOPED_PAGES = Object.freeze({
  dashboard: {permission:"network:dashboard:read", view:"dashboard"},
  workspace: {permission:null, view:"workspace"},
  invitations: {permission:"network:partners:write", view:"invitations"},
  partners: {permission:"network:partners:read", view:"partners"},
  resellers: {permission:"network:resellers:read", view:"resellers"},
  pricing: {permission:"network:plans:read", view:"plans"},
  "service-packages": {permission:"network:plans:read", view:"plans"},
  users: {permission:"network:members:read", view:"members"},
  sources: {permission:"network:resources:read", view:"resources"},
  devices: {permission:"network:devices:read", view:"devices"},
  billing: {permission:"network:billing:read", view:"billing"},
  "network-finance": {permission:"network:billing:read", view:"finance"},
  audit: {permission:"network:audit:read", view:"audit"},
  trash: {permission:null, view:"trash"},
});
export const adminScopedView = page => ADMIN_SCOPED_PAGES[page]?.view ?? null;

export function adminPageAllowed(page, user) {
  if (page === "finance-networks" || page === "admin-payments" || page === "admin-sales") return user?.role === "superadmin";
  // Balanço: o superadmin vê a DeltaTV e as redes; cada Admin vê só a rede dele (o servidor separa pelo login).
  if (page === "balanco") return user?.role === "superadmin" || user?.role === "admin";
  // Todo Admin pode pagar a DeltaTV; o superadmin acompanha em "Pagamentos dos Admins".
  if (page === "pagar-deltatv" || page === "minhas-vendas") return user?.role === "admin";
  if (page === "security" || page === "backup") return user?.role === "superadmin";
  if (page === "network-finance" && user?.role === "admin") return Boolean(user.delegatedPermissions?.includes("network:billing:read") || user.delegatedPermissions?.includes("network:gateways:read"));
  if (user?.role === "superadmin") return true;
  // Revenda Pro tem API própria e isolada por rede (/admin/workspace/revenda-pro): todo Admin tem a sua.
  if (page === "revendapro") return user?.role === "admin";
  // O menu é espelhado, mas TODA página de Admin usa somente /admin/workspace.
  // Não confundir permissão com liberação de rotas globais da DeltaTV.
  if (user?.role === "admin") {
    // Catálogo global de downloads: leitura via endpoint autenticado, sem escrita administrativa.
    if (page === "trash") return Boolean(user.delegatedPermissions?.includes("network:partners:delete") || user.delegatedPermissions?.includes("network:resellers:delete"));
    if (page === "downloads") return true;
    if (page === "conta") return true;
    if (page === "invitations") return Boolean(user.delegatedPermissions?.includes('network:partners:write')||user.delegatedPermissions?.includes('network:resellers:write'));
    const entry = ADMIN_SCOPED_PAGES[page];
    return Boolean(entry && (!entry.permission || user.delegatedPermissions?.includes(entry.permission)));
  }
  if (page === "invitations") return false; // somente DeltaTV ou Admin delegado
  if (!user?.permissionRoleId) return true;
  if (page === "conta") return true;
  const needed = ADMIN_PAGES[page];
  return Boolean(needed && user.permissions?.includes(needed));
}
