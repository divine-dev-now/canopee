import { icon } from './icons';
import { PRIO_COLORS, STATUT_COLORS, ThemeName, themeCssVars, escapeHtml } from './theme';
import { renderPreservingFocus, on } from './dom';

declare function acquireVsCodeApi(): { postMessage(msg: unknown): void; getState(): unknown; setState(s: unknown): void };
const vscodeApi = acquireVsCodeApi();

interface Ticket {
  id: string;
  titre: string;
  priorite: string;
  statut: string;
  projet: string;
  dateCreation: string;
  branche: string;
}
interface HostState {
  theme: ThemeName;
  connectionState:
    | 'loading' | 'ready' | 'empty' | 'network-error' | 'session-expired'
    | 'unauthenticated' | 'server-down' | 'syncing';
  user?: { nom: string; initiales: string };
  tickets: Ticket[];
  activeTicketId?: string;
  activeTicketElapsed?: string;
  syncLabel: string;
  platformUrl: string;
  notifyNewTickets: boolean;
  autoSync: boolean;
  syncInterval: string;
}

// RG17 : filtres alignés sur le statut fusionné du ticket de retour développeur.
const FILTERS = ['Tous', 'Signalés', 'En analyse', 'En correction', 'À tester', 'Validés', 'Urgents'];

let host: HostState | undefined;
const local = {
  filter: 'Tous',
  searchQuery: '',
  showSearch: false,
  showFilterRow: false,
  sidebarMode: 'tickets' as 'tickets' | 'settings'
};

const root = document.getElementById('root')!;

function filteredTickets(): Ticket[] {
  if (!host) return [];
  let list = host.tickets.filter((t) => {
    if (local.filter === 'Signalés') return t.statut === 'Signalé';
    if (local.filter === 'En analyse') return t.statut === 'En analyse';
    if (local.filter === 'En correction') return t.statut === 'En correction';
    if (local.filter === 'À tester') return t.statut === 'À tester';
    if (local.filter === 'Validés') return t.statut === 'Validé';
    if (local.filter === 'Urgents') return t.priorite === 'Haute';
    return true;
  });
  const q = local.searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter((t) => t.id.toLowerCase().includes(q) || t.titre.toLowerCase().includes(q));
  }
  return list;
}

function renderHeader(s: HostState): string {
  const iconBtn = (action: string, name: string, active: boolean, title: string) => `
    <div class="icon-btn ${active ? 'active' : ''}" data-action="${action}" title="${title}">${icon(name as never, 14, 'var(--vsc-text-muted)')}</div>`;

  const connected = s.connectionState !== 'unauthenticated' && s.connectionState !== 'session-expired';
  const statusText = connected ? `Connecté · ${escapeHtml(s.syncLabel)}` : "Non connecté";

  return `
  <div class="sidebar-header">
    <div class="header-top">
      <div class="brand"><div class="brand-dot"></div><span class="brand-title">CONTEOPRO SAV</span></div>
      <div class="header-icons">
        ${iconBtn('refresh', 'refresh-cw', false, 'Actualiser')}
        ${iconBtn('toggle-search', 'search', local.showSearch, 'Rechercher')}
        ${iconBtn('toggle-filter', 'list-filter', local.showFilterRow, 'Filtrer')}
        ${iconBtn('toggle-theme', s.theme === 'dark' ? 'sun' : 'moon', false, 'Changer de thème')}
        ${iconBtn('toggle-settings', 'settings', local.sidebarMode === 'settings', 'Paramètres')}
      </div>
    </div>
    <div class="user-row">
      <div class="avatar">${escapeHtml(s.user?.initiales ?? '··')}</div>
      <div class="user-info">
        <div class="user-name">${escapeHtml(s.user?.nom ?? 'Non connecté')}</div>
        <div class="user-status"><span class="status-dot ${connected ? '' : 'off'}"></span>${statusText}</div>
      </div>
    </div>
  </div>`;
}

function renderSettings(s: HostState): string {
  return `
  <div class="settings-panel">
    <div class="section-title">Paramètres de l'extension</div>
    <div class="settings-form">
      <div>
        <label>URL de la plateforme</label>
        <input id="settingsUrl" data-setting="platformUrl" value="${escapeHtml(s.platformUrl)}">
      </div>
      <div class="settings-row">
        <span>Notifications de nouveaux tickets</span>
        <input type="checkbox" data-setting="notifyNewTickets" ${s.notifyNewTickets ? 'checked' : ''}>
      </div>
      <div class="settings-row">
        <span>Synchronisation automatique</span>
        <input type="checkbox" data-setting="autoSync" ${s.autoSync ? 'checked' : ''}>
      </div>
      <div>
        <label>Intervalle de synchronisation</label>
        <select data-setting="syncInterval">
          <option value="1" ${s.syncInterval === '1' ? 'selected' : ''}>1 minute</option>
          <option value="5" ${s.syncInterval === '5' ? 'selected' : ''}>5 minutes</option>
          <option value="15" ${s.syncInterval === '15' ? 'selected' : ''}>15 minutes</option>
        </select>
      </div>
      <button class="btn-primary" data-action="toggle-settings">Retour aux tickets</button>
      <button class="btn-ghost" data-action="disconnect">Se déconnecter</button>
    </div>
  </div>`;
}

function renderEmptyLike(
  iconName: string,
  message: string,
  color: string,
  action?: { action: string; label: string; variant?: 'outline' | 'primary' }
): string {
  const btnClass = action?.variant === 'primary' ? 'btn-primary-sm' : 'btn-outline';
  return `
  <div class="state-panel" style="color:${color}">
    ${icon(iconName as never, 26, color)}
    <span>${escapeHtml(message)}</span>
    ${action ? `<button class="${btnClass}" data-action="${action.action}">${escapeHtml(action.label)}</button>` : ''}
  </div>`;
}

function renderTicketListSkeleton(): string {
  const rows = Array.from({ length: 6 })
    .map(
      () => `
      <div class="skeleton-ticket-item">
        <div class="skeleton" style="width:38%"></div>
        <div class="skeleton" style="width:80%"></div>
        <div class="skeleton" style="width:55%"></div>
      </div>`
    )
    .join('');
  return `
  <div class="fade-in">
    <div class="mini-stats">
      ${Array.from({ length: 4 })
        .map(
          () => `
        <div class="mini-stat">
          <div class="skeleton" style="height:15px;width:24px;margin:0 auto"></div>
          <div class="skeleton" style="height:8px;width:70%;margin:4px auto 0"></div>
        </div>`
        )
        .join('')}
    </div>
    <div class="ticket-list">${rows}</div>
  </div>`;
}

function renderTicketsBody(s: HostState): string {
  switch (s.connectionState) {
    case 'loading':
    case 'syncing':
      return renderTicketListSkeleton();
    case 'empty':
      return renderEmptyLike('inbox', 'Aucun ticket assigné pour le moment', 'var(--vsc-text-secondary)');
    case 'network-error':
      return renderEmptyLike('wifi-off', 'Impossible de contacter le serveur', '#e39a9a', { action: 'retry', label: 'Réessayer' });
    case 'session-expired':
      return renderEmptyLike('lock', 'Votre session a expiré', 'var(--vsc-text-secondary)', { action: 'connect', label: 'Se reconnecter', variant: 'primary' });
    case 'unauthenticated':
      return renderEmptyLike('user-x', "Vous n'êtes pas connecté", 'var(--vsc-text-secondary)', { action: 'connect', label: 'Se connecter', variant: 'primary' });
    case 'server-down':
      return renderEmptyLike('server-crash', 'Serveur indisponible, réessayez plus tard', 'var(--vsc-text-secondary)');
    case 'ready':
      return renderReady(s);
  }
}

function renderReady(s: HostState): string {
  // RG17 : statut fusionné du ticket de retour développeur.
  const counts = { signales: 0, urgent: 0, encorrection: 0, atester: 0 };
  s.tickets.forEach((t) => {
    if (t.statut === 'Signalé') counts.signales++;
    if (t.priorite === 'Haute') counts.urgent++;
    if (t.statut === 'En correction') counts.encorrection++;
    if (t.statut === 'À tester') counts.atester++;
  });

  const miniStats = `
  <div class="mini-stats">
    <div class="mini-stat"><div class="mini-value" style="color:var(--vsc-text-muted)">${counts.signales}</div><div class="mini-label">Signalés</div></div>
    <div class="mini-stat"><div class="mini-value" style="color:#e39a9a">${counts.urgent}</div><div class="mini-label">Urgents</div></div>
    <div class="mini-stat"><div class="mini-value" style="color:#8fd3a8">${counts.encorrection}</div><div class="mini-label">En correction</div></div>
    <div class="mini-stat"><div class="mini-value" style="color:#c7a8e0">${counts.atester}</div><div class="mini-label">À tester</div></div>
  </div>`;

  const activeTicket = s.tickets.find((t) => t.id === s.activeTicketId);
  const activeCard = activeTicket
    ? `
  <div class="active-ticket-card">
    <div class="active-ticket-top">
      <span class="active-ticket-label">TICKET ACTIF</span>
      <span class="active-ticket-elapsed">${escapeHtml(s.activeTicketElapsed ?? '')}</span>
    </div>
    <div class="active-ticket-title" data-action="open-ticket" data-id="${escapeHtml(activeTicket.id)}">${escapeHtml(activeTicket.id)} · ${escapeHtml(activeTicket.titre)}</div>
    <div class="active-ticket-branch">${icon('git-branch', 12, 'var(--vsc-text-secondary)')}${escapeHtml(activeTicket.branche)}</div>
    <div class="active-ticket-actions">
      <button class="btn-mini" data-action="git-create-branch" data-id="${escapeHtml(activeTicket.id)}">Créer branche</button>
      <button class="btn-mini" data-action="git-associate-commit" data-id="${escapeHtml(activeTicket.id)}">Associer commit</button>
      <button class="btn-mini" data-action="git-view-diff" data-id="${escapeHtml(activeTicket.id)}">Voir diff</button>
    </div>
  </div>`
    : '';

  const searchBox = local.showSearch
    ? `<div class="search-box"><input id="searchInput" placeholder="Rechercher par ID ou titre..." value="${escapeHtml(local.searchQuery)}"></div>`
    : '';

  const filterRow = local.showFilterRow
    ? `<div class="filter-row">${FILTERS.map(
        (f) =>
          `<div class="filter-chip ${local.filter === f ? 'active' : ''}" data-action="set-filter" data-filter="${f}">${f}</div>`
      ).join('')}</div>`
    : '';

  const list = filteredTickets();
  const items = list
    .map((t) => {
      const pc = PRIO_COLORS[t.priorite] ?? { bg: '#33383d', color: '#c5c5c5' };
      const sc = STATUT_COLORS[t.statut] ?? { bg: '#33383d', color: '#c5c5c5' };
      const isActive = t.id === s.activeTicketId;
      return `
      <div class="ticket-item" style="border-left-color:${isActive ? '#A8D5BA' : 'transparent'}" data-action="open-ticket" data-id="${escapeHtml(t.id)}">
        <div class="ticket-row">
          <span class="ticket-id">${escapeHtml(t.id)}</span>
          <span class="ticket-date">${escapeHtml(formatDate(t.dateCreation))}</span>
        </div>
        <div class="ticket-title">${escapeHtml(t.titre)}</div>
        <div class="ticket-tags">
          <span class="tag" style="background:${pc.bg};color:${pc.color}">${escapeHtml(t.priorite)}</span>
          <span class="tag" style="background:${sc.bg};color:${sc.color}">${escapeHtml(t.statut)}</span>
          <span class="ticket-project">${escapeHtml(t.projet)}</span>
        </div>
      </div>`;
    })
    .join('');

  return `
  <div class="fade-in">
    ${miniStats}
    ${activeCard}
    ${searchBox}
    ${filterRow}
    <div class="list-header">Mes tickets (${list.length})</div>
    <div class="ticket-list">${items}</div>
  </div>`;
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  } catch {
    return iso;
  }
}

function render(): void {
  document.body.style.cssText = themeCssVars(host ? host.theme : 'light');
  if (!host) {
    root.innerHTML = renderTicketListSkeleton();
    return;
  }
  root.innerHTML = `
    ${renderHeader(host)}
    <div class="sidebar-body">
      ${local.sidebarMode === 'settings' ? renderSettings(host) : renderTicketsBody(host)}
    </div>
  `;
}

function rerender(): void {
  renderPreservingFocus(root, render);
}

on(root, 'click', '[data-action]', (el) => {
  const action = el.dataset.action!;
  const id = el.dataset.id;
  switch (action) {
    case 'refresh':
      vscodeApi.postMessage({ type: 'refresh' });
      break;
    case 'toggle-search':
      local.showSearch = !local.showSearch;
      if (!local.showSearch) local.searchQuery = '';
      rerender();
      break;
    case 'toggle-filter':
      local.showFilterRow = !local.showFilterRow;
      rerender();
      break;
    case 'toggle-theme':
      vscodeApi.postMessage({ type: 'toggleTheme' });
      break;
    case 'toggle-settings':
      local.sidebarMode = local.sidebarMode === 'settings' ? 'tickets' : 'settings';
      rerender();
      break;
    case 'disconnect':
      vscodeApi.postMessage({ type: 'disconnect' });
      local.sidebarMode = 'tickets';
      break;
    case 'connect':
      vscodeApi.postMessage({ type: 'connect' });
      break;
    case 'retry':
      vscodeApi.postMessage({ type: 'retry' });
      break;
    case 'set-filter':
      local.filter = el.dataset.filter!;
      rerender();
      break;
    case 'open-ticket':
      if (id) vscodeApi.postMessage({ type: 'openTicket', id });
      break;
    case 'git-create-branch':
      if (id) vscodeApi.postMessage({ type: 'gitCreateBranch', id });
      break;
    case 'git-associate-commit':
      if (id) vscodeApi.postMessage({ type: 'gitAssocierCommit', id });
      break;
    case 'git-view-diff':
      if (id) vscodeApi.postMessage({ type: 'gitVoirDiff', id });
      break;
  }
});

on(root, 'input', '#searchInput', (el) => {
  local.searchQuery = (el as HTMLInputElement).value;
  rerender();
});

on(root, 'change', '[data-setting]', (el) => {
  const key = el.dataset.setting as 'platformUrl' | 'notifyNewTickets' | 'autoSync' | 'syncInterval';
  const input = el as HTMLInputElement | HTMLSelectElement;
  const value = input instanceof HTMLInputElement && input.type === 'checkbox' ? input.checked : input.value;
  vscodeApi.postMessage({ type: 'updateSetting', key, value });
});

window.addEventListener('message', (event: MessageEvent) => {
  const message = event.data as { type: 'state'; state: HostState };
  if (message.type === 'state') {
    host = message.state;
    rerender();
  }
});

vscodeApi.postMessage({ type: 'ready' });
render();
