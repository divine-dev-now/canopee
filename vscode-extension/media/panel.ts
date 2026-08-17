import { icon } from './icons';
import { PRIO_COLORS, STATUT_COLORS, ThemeName, themeCssVars, escapeHtml } from './theme';
import { renderPreservingFocus, on } from './dom';

declare function acquireVsCodeApi(): { postMessage(msg: unknown): void; getState(): unknown; setState(s: unknown): void };
const vscodeApi = acquireVsCodeApi();

interface Attachment { nom: string; url: string; }
interface HistoryEntry { utilisateur: string; action: string; date: string; }
interface AssistantMessage { role: 'user' | 'ai'; text: string; }
interface TicketDetail {
  id: string; titre: string; priorite: string; statut: string; projet: string; dateCreation: string; branche: string;
  signalePar: string; signaleParId: string; assigneA: string; assigneAId: string; environnement: string; description: string;
  resultatAttendu: string; resultatObtenu: string; etapesReproduction: string[];
  piecesJointes: Attachment[]; historique: HistoryEntry[]; assistanceTicketId?: string;
}
interface HostState {
  theme: ThemeName;
  loading: boolean;
  error?: string;
  ticket?: TicketDetail;
  isActiveTicket: boolean;
  aiMessages: AssistantMessage[];
  aiBusy: boolean;
  submitting: boolean;
}

const SECTIONS = [
  { key: 'overview', label: "Vue d'ensemble" },
  { key: 'description', label: 'Description' },
  { key: 'repro', label: 'Reproduction' },
  { key: 'attachments', label: 'Pièces jointes' },
  { key: 'activity', label: 'Activité' },
  { key: 'ia', label: 'Agent IA' }
];

const AI_ACTIONS = [
  'Analyser le ticket', 'Résumer', "Expliquer l'erreur", 'Rechercher fichiers concernés',
  'Proposer une stratégie', 'Générer des tests', 'Analyser les modifications'
];

let host: HostState | undefined;
const local = {
  activeTab: 'detail' as 'detail' | 'ia' | 'submit',
  detailSection: 'overview',
  aiDraft: '',
  submitForm: { resume: '', commits: '', fichiers: '', tests: '', resultat: 'Réussi' as 'Réussi' | 'Échoué' | 'Partiel', commentaire: '' }
};

const root = document.getElementById('root')!;

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function renderTabs(t: TicketDetail): string {
  const tabs: { key: typeof local.activeTab; label: string; iconName: string }[] = [
    { key: 'detail', label: t.id, iconName: 'ticket' },
    { key: 'ia', label: 'Assistant IA', iconName: 'sparkles' },
    { key: 'submit', label: 'Soumettre correction', iconName: 'upload' }
  ];
  return `<div class="tab-bar">${tabs
    .map(
      (tab) => `
    <div class="tab ${local.activeTab === tab.key ? 'active' : ''}" data-action="goto-tab" data-tab="${tab.key}">
      ${icon(tab.iconName as never, 14, 'currentColor')}${escapeHtml(tab.label)}
    </div>`
    )
    .join('')}</div>`;
}

function renderDetailTab(t: TicketDetail, s: HostState): string {
  const pc = PRIO_COLORS[t.priorite] ?? { bg: '#33383d', color: '#c5c5c5' };
  const sc = STATUT_COLORS[t.statut] ?? { bg: '#33383d', color: '#c5c5c5' };

  // RG19 : le développeur avance d'une étape à la fois. À partir de "À
  // tester"/"Validé", il n'y a plus rien à faire ici — RG20 réserve la
  // suite (valider/renvoyer) au technicien, depuis le web-app.
  const actionButtons: string[] = [];
  if (t.statut === 'Signalé') {
    actionButtons.push('<button class="btn-accent" data-action="ticket-action" data-value="analyser">Commencer l\'analyse</button>');
  }
  if (t.statut === 'En analyse') {
    actionButtons.push('<button class="btn-accent" data-action="ticket-action" data-value="corriger">Commencer la correction</button>');
  }
  if (t.statut !== 'À tester' && t.statut !== 'Validé') {
    actionButtons.push('<button class="btn-secondary" data-action="ticket-action" data-value="info">Demander des infos</button>');
  }
  if (t.statut === 'En correction') {
    actionButtons.push('<button class="btn-outline-accent" data-action="goto-tab" data-tab="submit">Soumettre pour validation</button>');
  }
  const actions = actionButtons.join('\n    ');

  const sectionTabs = SECTIONS.map(
    (s) => `<div class="section-tab ${local.detailSection === s.key ? 'active' : ''}" data-action="set-section" data-section="${s.key}">${s.label}</div>`
  ).join('');

  let sectionContent = '';
  switch (local.detailSection) {
    case 'overview':
      sectionContent = `<div class="section-text">${escapeHtml(t.description)}</div>`;
      break;
    case 'description':
      sectionContent = `
        <div class="section-text" style="margin-bottom:18px">${escapeHtml(t.description)}</div>
        <div class="two-col">
          <div class="info-card"><div class="info-card-title">Résultat attendu</div><div class="info-card-body">${escapeHtml(t.resultatAttendu)}</div></div>
          <div class="info-card"><div class="info-card-title">Résultat obtenu</div><div class="info-card-body">${escapeHtml(t.resultatObtenu)}</div></div>
        </div>`;
      break;
    case 'repro':
      sectionContent = `<div class="step-list">${t.etapesReproduction
        .map((step, i) => `<div class="step"><div class="step-num">${i + 1}</div><div class="step-text">${escapeHtml(step)}</div></div>`)
        .join('')}</div>`;
      break;
    case 'attachments':
      sectionContent = t.piecesJointes.length
        ? `<div class="attachment-grid">${t.piecesJointes
            .map((a) =>
              a.url
                ? `<a class="attachment-thumb" href="${escapeHtml(a.url)}" title="${escapeHtml(a.nom)}"><img src="${escapeHtml(a.url)}" alt="${escapeHtml(a.nom)}" /></a>`
                : `<div class="attachment">${icon('paperclip', 14, 'var(--vsc-text-secondary)')}<span>${escapeHtml(a.nom)}</span></div>`
            )
            .join('')}</div>`
        : `<div class="section-text">Aucune pièce jointe.</div>`;
      break;
    case 'activity':
      sectionContent = `<div class="timeline">${t.historique
        .map(
          (h, i) => `
        <div class="timeline-entry">
          <div class="timeline-rail"><div class="timeline-dot"></div>${i < t.historique.length - 1 ? '<div class="timeline-line"></div>' : ''}</div>
          <div class="timeline-body"><div class="timeline-text"><span class="timeline-user">${escapeHtml(h.utilisateur)}</span> ${escapeHtml(h.action)}</div><div class="timeline-date">${escapeHtml(formatDate(h.date))}</div></div>
        </div>`
        )
        .join('')}</div>`;
      break;
    case 'ia':
      sectionContent = `<div class="ia-hint">Ouvrez l'onglet <span class="accent-text">Assistant IA</span> pour analyser ce ticket avec le contexte du workspace.</div>`;
      break;
  }

  return `
  <div class="detail-wrap">
    <div class="detail-head">
      <div>
        <div class="detail-id">${escapeHtml(t.id)}</div>
        <div class="detail-title">${escapeHtml(t.titre)}</div>
      </div>
      <div class="detail-badges">
        ${s.isActiveTicket ? `<span class="badge badge-active">${icon('git-branch', 11, 'var(--vsc-accent-text)')}Ticket actif</span>` : ''}
        <span class="badge" style="background:${sc.bg};color:${sc.color}">${escapeHtml(t.statut)}</span>
        <span class="badge" style="background:${pc.bg};color:${pc.color}">${escapeHtml(t.priorite)}</span>
      </div>
    </div>
    <div class="detail-meta">
      <span>Projet : <span class="meta-value">${escapeHtml(t.projet)}</span></span>
      <span>Signalé par : <span class="meta-value">${escapeHtml(t.signalePar)}</span></span>
      <span>Assigné à : <span class="meta-value">${escapeHtml(t.assigneA)}</span></span>
      <span>Créé le : <span class="meta-value">${escapeHtml(formatDate(t.dateCreation))}</span></span>
      <span>Environnement : <span class="meta-value">${escapeHtml(t.environnement)}</span></span>
    </div>
    <div class="detail-actions">${actions}</div>
    <div class="section-tabs">${sectionTabs}</div>
    ${sectionContent}
  </div>`;
}

function renderAiTab(t: TicketDetail, s: HostState): string {
  const actions = AI_ACTIONS.map((a) => `<button class="ai-action" data-action="ai-quick" data-label="${escapeHtml(a)}">${escapeHtml(a)}</button>`).join('');
  const messages = s.aiMessages
    .map(
      (m) => `
    <div class="ai-message-row" style="justify-content:${m.role === 'user' ? 'flex-end' : 'flex-start'}">
      <div class="ai-bubble ${m.role}">${escapeHtml(m.text)}</div>
    </div>`
    )
    .join('');
  const busy = s.aiBusy ? `<div class="ai-message-row" style="justify-content:flex-start"><div class="ai-bubble ai">…</div></div>` : '';

  return `
  <div class="ia-wrap">
    <div class="ia-title">${icon('sparkles', 18, 'var(--vsc-accent-text)')}Assistant IA</div>
    <div class="ia-subtitle">Contexte : ${escapeHtml(t.id)} · ${escapeHtml(t.titre)}</div>
    <div class="ia-chips">
      <span class="chip">${icon('git-branch', 11, 'currentColor')}${escapeHtml(t.branche)}</span>
    </div>
    <div class="ia-actions">${actions}</div>
    <div class="ia-messages">${messages}${busy}</div>
    <div class="ia-input-row">
      <input id="aiDraftInput" placeholder="Demander autre chose à l'assistant..." value="${escapeHtml(local.aiDraft)}">
      <button class="ai-send" data-action="send-ai">${icon('send', 15, '#fff')}</button>
    </div>
    <div class="ia-disclaimer">L'IA ne modifie jamais le code sans validation explicite.</div>
  </div>`;
}

function renderSubmitTab(t: TicketDetail, s: HostState): string {
  const f = local.submitForm;
  return `
  <div class="submit-wrap">
    <div class="submit-title">Soumettre la correction</div>
    <div class="submit-subtitle">${escapeHtml(t.id)} · ${escapeHtml(t.titre)}</div>
    <div class="submit-form">
      <div><label>Résumé de la correction</label><textarea id="f-resume" rows="3">${escapeHtml(f.resume)}</textarea></div>
      <div class="two-col">
        <div><label>Branche Git</label><input value="${escapeHtml(t.branche)}" readonly></div>
        <div><label>Commits associés</label><input id="f-commits" placeholder="a3f21c, 9be04d" value="${escapeHtml(f.commits)}"></div>
      </div>
      <div><label>Fichiers modifiés</label><input id="f-fichiers" placeholder="auth.service.ts, login.controller.ts" value="${escapeHtml(f.fichiers)}"></div>
      <div class="two-col">
        <div><label>Tests effectués</label><input id="f-tests" placeholder="Tests unitaires, test manuel" value="${escapeHtml(f.tests)}"></div>
        <div><label>Résultat des tests</label>
          <select id="f-resultat">
            <option ${f.resultat === 'Réussi' ? 'selected' : ''}>Réussi</option>
            <option ${f.resultat === 'Échoué' ? 'selected' : ''}>Échoué</option>
            <option ${f.resultat === 'Partiel' ? 'selected' : ''}>Partiel</option>
          </select>
        </div>
      </div>
      <div><label>Commentaire pour le technicien / manager</label><textarea id="f-commentaire" rows="2">${escapeHtml(f.commentaire)}</textarea></div>
      <button class="btn-accent-lg" data-action="submit-correction" ${s.submitting ? 'disabled' : ''}>${s.submitting ? 'Envoi...' : 'Soumettre pour validation'}</button>
    </div>
  </div>`;
}

function renderDetailSkeleton(): string {
  return `
  <div class="tab-content fade-in">
    <div class="detail-wrap">
      <div class="detail-head">
        <div style="flex:1">
          <div class="skeleton" style="height:11px;width:70px;margin-bottom:8px"></div>
          <div class="skeleton" style="height:20px;width:60%"></div>
        </div>
        <div class="detail-badges">
          <div class="skeleton" style="height:22px;width:70px;border-radius:4px"></div>
          <div class="skeleton" style="height:22px;width:60px;border-radius:4px"></div>
        </div>
      </div>
      <div class="detail-meta">
        ${Array.from({ length: 4 })
          .map(() => '<div class="skeleton" style="height:11px;width:110px"></div>')
          .join('')}
      </div>
      <div class="detail-actions">
        ${Array.from({ length: 4 })
          .map(() => '<div class="skeleton" style="height:32px;width:110px;border-radius:4px"></div>')
          .join('')}
      </div>
      <div class="section-tabs">
        ${Array.from({ length: 4 })
          .map(() => '<div class="skeleton" style="height:12px;width:70px;margin:0 18px 10px 0"></div>')
          .join('')}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div class="skeleton" style="height:12px;width:100%"></div>
        <div class="skeleton" style="height:12px;width:90%"></div>
        <div class="skeleton" style="height:12px;width:75%"></div>
      </div>
    </div>
  </div>`;
}

function render(): void {
  document.body.style.cssText = host ? themeCssVars(host.theme) : '';
  if (!host || host.loading) {
    root.innerHTML = renderDetailSkeleton();
    return;
  }
  if (host.error || !host.ticket) {
    root.innerHTML = `<div class="loading-state">${icon('wifi-off', 22, '#e39a9a')}<span>${escapeHtml(host.error ?? 'Ticket introuvable.')}</span></div>`;
    return;
  }
  const t = host.ticket;
  const body =
    local.activeTab === 'detail' ? renderDetailTab(t, host) : local.activeTab === 'ia' ? renderAiTab(t, host) : renderSubmitTab(t, host);
  root.innerHTML = `${renderTabs(t)}<div class="tab-content fade-in">${body}</div>`;
}

function rerender(): void {
  renderPreservingFocus(root, render);
}

on(root, 'click', '[data-action]', (el) => {
  const action = el.dataset.action!;
  switch (action) {
    case 'goto-tab':
      local.activeTab = el.dataset.tab as typeof local.activeTab;
      rerender();
      break;
    case 'set-section':
      local.detailSection = el.dataset.section!;
      rerender();
      break;
    case 'ticket-action':
      vscodeApi.postMessage({ type: 'action', action: el.dataset.value });
      break;
    case 'ai-quick': {
      const label = el.dataset.label!;
      vscodeApi.postMessage({ type: 'sendAi', message: label });
      break;
    }
    case 'send-ai': {
      if (!local.aiDraft.trim()) break;
      vscodeApi.postMessage({ type: 'sendAi', message: local.aiDraft });
      local.aiDraft = '';
      rerender();
      break;
    }
    case 'submit-correction': {
      const f = local.submitForm;
      vscodeApi.postMessage({
        type: 'submitCorrection',
        payload: {
          resume: f.resume, commits: f.commits, fichiers: f.fichiers, tests: f.tests,
          resultatTests: f.resultat, commentaire: f.commentaire
        }
      });
      break;
    }
  }
});

on(root, 'input', '#aiDraftInput', (el) => {
  local.aiDraft = (el as HTMLInputElement).value;
});
on(root, 'keydown', '#aiDraftInput', (_el, ev) => {
  if ((ev as KeyboardEvent).key === 'Enter' && local.aiDraft.trim()) {
    vscodeApi.postMessage({ type: 'sendAi', message: local.aiDraft });
    local.aiDraft = '';
    rerender();
  }
});

const FIELD_IDS: Record<string, keyof typeof local.submitForm> = {
  'f-resume': 'resume', 'f-commits': 'commits', 'f-fichiers': 'fichiers', 'f-tests': 'tests', 'f-commentaire': 'commentaire'
};
on(root, 'input', 'textarea, input:not([readonly])', (el) => {
  const field = FIELD_IDS[el.id];
  if (field) {
    (local.submitForm[field] as string) = (el as HTMLInputElement | HTMLTextAreaElement).value;
  }
});
on(root, 'change', '#f-resultat', (el) => {
  local.submitForm.resultat = (el as HTMLSelectElement).value as typeof local.submitForm.resultat;
});

window.addEventListener('message', (event: MessageEvent) => {
  const message = event.data as { type: 'state'; state: HostState };
  if (message.type === 'state') {
    const wasSubmitting = host?.submitting;
    host = message.state;
    if (wasSubmitting && !host.submitting && !host.error) {
      local.submitForm = { resume: '', commits: '', fichiers: '', tests: '', resultat: 'Réussi', commentaire: '' };
      local.activeTab = 'detail';
    }
    rerender();
  }
});

vscodeApi.postMessage({ type: 'ready' });
render();
