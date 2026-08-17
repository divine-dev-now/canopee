import { Ticket, TicketDetail, AssistantMessage, ConnectionState, User } from './api/types';
import { ThemeName } from '../media/theme';

/**
 * Only data that is genuinely owned by the extension host (real API state,
 * persisted settings) travels through postMessage. Purely local UI state
 * inside a webview (which filter chip is active, which tab is open, draft
 * text in a not-yet-submitted field) stays in the webview itself so typing
 * and toggling stay instant and don't fight a full re-render from the host.
 */

/** Messages sent from the extension host to the sidebar webview. */
export type SidebarHostMessage = {
  type: 'state';
  state: {
    theme: ThemeName;
    connectionState: ConnectionState;
    user?: User;
    tickets: Ticket[];
    activeTicketId?: string;
    activeTicketElapsed?: string;
    syncLabel: string;
    platformUrl: string;
    notifyNewTickets: boolean;
    autoSync: boolean;
    syncInterval: string;
  };
};

/** Messages sent from the sidebar webview to the extension host. */
export type SidebarWebviewMessage =
  | { type: 'ready' }
  | { type: 'refresh' }
  | { type: 'toggleTheme' }
  | { type: 'openTicket'; id: string }
  | { type: 'connect' }
  | { type: 'disconnect' }
  | { type: 'retry' }
  | { type: 'gitCreateBranch'; id: string }
  | { type: 'gitAssocierCommit'; id: string }
  | { type: 'gitVoirDiff'; id: string }
  | { type: 'updateSetting'; key: 'platformUrl' | 'notifyNewTickets' | 'autoSync' | 'syncInterval'; value: string | boolean };

/** Messages sent from the extension host to a ticket detail panel. */
export type PanelHostMessage = {
  type: 'state';
  state: {
    theme: ThemeName;
    loading: boolean;
    error?: string;
    ticket?: TicketDetail;
    isActiveTicket: boolean;
    aiMessages: AssistantMessage[];
    aiBusy: boolean;
    submitting: boolean;
  };
};

export type PanelWebviewMessage =
  | { type: 'ready' }
  | { type: 'action'; action: 'analyser' | 'corriger' | 'info' }
  | { type: 'sendAi'; message: string }
  | {
      type: 'submitCorrection';
      payload: {
        resume: string;
        commits: string;
        fichiers: string;
        tests: string;
        resultatTests: 'Réussi' | 'Échoué' | 'Partiel';
        commentaire: string;
      };
    };
