/** Organização por tarefas, não por nomes internos do backend. */
export const WORK_AREAS = {
  'area/operacao': {id:'area/operacao',label:'Atendimento e TVs',icon:'devices',description:'Cadastre clientes, localize dispositivos, ative licenças e acompanhe atendimentos em um só ambiente.',items:[
    {id:'clients',page:'clients',label:'Clientes',description:'Cadastros comerciais e relacionamento com clientes',icon:'clients'},
    {id:'devices',page:'devices',label:'Dispositivos',description:'Localizar, configurar e auditar as TVs',icon:'devices'},
    {id:'ativar-tv',page:'ativar-tv',label:'Ativar TV com licença',description:'Informar MAC e aplicar licença conforme autorização',icon:'ativar-tv'},
    {id:'unlinked',page:'unlinked',label:'TVs sem configuração',description:'Dispositivos aguardando cadastro ou vínculo',icon:'unlinked'},
    {id:'support',page:'support',label:'Diagnóstico e suporte',description:'Verificar falhas e orientar atendimento',icon:'support'},
  ]},
  'area/rede': {id:'area/rede',label:'Rede comercial',icon:'network',description:'Administre a rede comercial, Masters, Submasters, revendas e as regras de comissionamento.',items:[
    {id:'resellers',page:'resellers',label:'Revendas',description:'Gerenciar contas e aprovações',icon:'resellers'},
    {id:'partners',page:'partners',label:'Parceiros',description:'Cadastro e administração das parcerias',icon:'partners'},
    {id:'network',page:'network',label:'Rede de distribuição',description:'Hierarquia, convites, permissões e Masters',icon:'network'},
    {id:'area/rede/comissoes',page:'commerce3',tab:'commissions',label:'Comissões',description:'Política global e percentuais por nível',icon:'commerce3'},
  ]},
  'area/planos': {id:'area/planos',label:'Planos e licenças',icon:'licenses',description:'Gerencie os planos SaaS e o licenciamento das TVs sem misturar operações financeiras.',items:[
    {id:'commerce3',page:'commerce3',tab:'plans',label:'Planos SaaS',description:'Catálogo de assinaturas e franquias dos Masters',icon:'commerce3'},
    {id:'area/planos/contratos',page:'commerce3',tab:'contracts',label:'Contratos dos Masters',description:'Consultar e associar planos a contas',icon:'commerce3'},
    {id:'licenses',page:'licenses',label:'Licenças das TVs',description:'Consultar, renovar e supervisionar licenças',icon:'licenses'},
  ]},
  'area/financeiro': {id:'area/financeiro',label:'Financeiro',icon:'billing',description:'Um único local para cobranças, saldos, créditos e pagamentos Pix.',items:[
    {id:'billing',page:'billing',label:'Faturas e financeiro',description:'Cobranças, vencimentos e relatórios',icon:'billing'},
    {id:'gateways',page:'gateways',label:'Cobranças e Pix legado',description:'Consulta histórica, sem duplicar configurações',icon:'pix'},
    {id:'pix',page:'pix',label:'Pagamentos Pix (legado)',description:'Acesso preservado para rotas antigas',icon:'pix'},
    {id:'credits',page:'credits',label:'Créditos comerciais',description:'Saldos e movimentações de créditos',icon:'credits'},
  ]},
  'area/aplicativos': {id:'area/aplicativos',label:'Aplicativos',icon:'whiteLabel',description:'Player Web, aplicativos para TV, downloads e personalização comercial.',items:[
    {id:'whiteLabel',page:'whiteLabel',label:'Aplicativos White Label',description:'Gerenciamento de aplicativos personalizados',icon:'whiteLabel'},
    {id:'webaccess',page:'webaccess',label:'Player Web',description:'Acessos e ativações no navegador',icon:'webaccess'},
    {id:'downloads',page:'downloads',label:'Downloads e instalação',description:'Links e instruções de instalação',icon:'downloads'},
  ]},
  'area/infra': {id:'area/infra',label:'Servidores e infraestrutura',icon:'servermonitor',description:'Fontes de conteúdo, qualidade das URLs e ferramentas de infraestrutura.',items:[
    {id:'sources',page:'sources',label:'Fontes de conteúdo',description:'URLs e configuração das origens',icon:'sources'},
    {id:'servermonitor',page:'servermonitor',label:'Qualidade dos servidores',description:'Latência, disponibilidade e saúde dos links',icon:'servermonitor'},
    {id:'vpsmonitor',page:'vpsmonitor',label:'Monitoramento da VPS',description:'Informações operacionais da infraestrutura',icon:'vpsmonitor'},
    {id:'vpsfiles',page:'vpsfiles',label:'Arquivos da VPS',description:'Ferramentas avançadas de arquivos',icon:'vpsfiles'},
    {id:'security',page:'security',label:'Segurança',description:'IPs bloqueados por ataque, desbloqueio e IPs de confiança',icon:'security'},
  ]},
  'area/administracao': {id:'area/administracao',label:'Administração',icon:'users',description:'Controle de usuários, auditoria, lixeira e comunicação administrativa.',items:[
    {id:'global-config',page:'global-config',label:'Configurações Globais',description:'Gateways, webhooks, teste grátis, Player Web e custos',icon:'users'},
    {id:'backup',page:'backup',label:'Backup e restauração',description:'Copiar o servidor inteiro e restaurar em outra VPS',icon:'backup'},
    {id:'users',page:'users',label:'Usuários e acessos',description:'Controle de contas administrativas',icon:'users'},
    {id:'audit',page:'audit',label:'Auditoria',description:'Eventos e ações da plataforma',icon:'audit'},
    {id:'trash',page:'trash',label:'Lixeira',description:'Recuperação e exclusão definitiva',icon:'trash'},
    {id:'loginhistory',page:'loginhistory',label:'Histórico de login',description:'Sessões e acessos',icon:'loginhistory'},
    {id:'notifications',page:'notifications',label:'Notificações',description:'Mensagens administrativas',icon:'notifications'},
    {id:'mail',page:'mail',label:'E-mails',description:'Comunicação por e-mail',icon:'mail'},
    {id:'help',page:'help',label:'Central de ajuda',description:'Tutoriais e orientações',icon:'help'},
  ]},
};
export const LEGACY_CENTERS = {pagamentos:'area/financeiro',dispositivos:'area/operacao',licenciamento:'area/planos',ativacao:'area/operacao'};
/** URLs novas dos dashboards. Rotas originais (ex.: #/clientes ou #clients)
 * continuam abrindo exatamente as páginas legadas e não são interceptadas. */
export function workAreaPath(area, item) {
  return `${area.id}/secao/${encodeURIComponent(item.id)}`;
}
export function findWorkArea(route) {
  return Object.values(WORK_AREAS).find(area =>
    route === area.id || area.items.some(item => workAreaPath(area, item) === route || (item.id.startsWith('area/') && item.id === route))
  ) || null;
}

/** Os verificadores de autorização de App/Shell recebem o objeto completo
 * ({ id, page, label, tab }), nunca apenas uma string com o ID da página.
 * A mesma função é usada no menu lateral, cards e testes de regressão. */
export function visibleWorkAreaItems(area, allowed) {
  if (!Array.isArray(area?.items) || typeof allowed !== 'function') return [];
  return area.items.filter(item => allowed(item));
}

/** Retorna a seção somente se a conta tiver acesso à página real.
 * A URL da visão geral não identifica uma seção. */
export function visibleWorkAreaSection(area, route, allowed) {
  return visibleWorkAreaItems(area, allowed).find(item =>
    workAreaPath(area, item) === route || (item.id.startsWith('area/') && item.id === route)
  ) || null;
}

/** Os sub-dashboards deixaram de existir na navegação: todas as funções abrem
 * direto no menu principal. Endereços antigos (#area/..., #pagamentos etc.)
 * continuam válidos e são redirecionados para a página real da função. */
const DIRECT_CENTERS = {pricing:'service-packages',pagamentos:'billing',dispositivos:'devices',licenciamento:'licenses',ativacao:'ativar-tv'};
export function resolveLegacyRoute(route) {
  if (DIRECT_CENTERS[route]) return DIRECT_CENTERS[route];
  const area = findWorkArea(route);
  if (!area) return route;
  const section = area.items.find(item => workAreaPath(area, item) === route || (item.id.startsWith('area/') && item.id === route));
  return section ? (DIRECT_CENTERS[section.page] || section.page) : 'dashboard';
}
