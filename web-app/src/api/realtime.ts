// Client temps réel : ouvre un WebSocket vers le backend (/api/ws), s'authentifie
// avec le jeton, et prévient l'app à chaque événement « invalidate » (émis par
// le backend après toute mutation) pour qu'elle refetch les données concernées.
// Reconnexion automatique avec backoff. Ne fait rien en mode mock.
import { API_BASE_URL, API_MODE, TOKEN_STORAGE_KEY } from './config';

export interface RealtimeEvent {
  type: 'invalidate';
  path: string;
  method: string;
}

/**
 * Souscrit aux événements temps réel. Renvoie une fonction de désabonnement.
 * `onEvent` est appelé pour chaque événement reçu du serveur.
 */
export function subscribeRealtime(onEvent: (event: RealtimeEvent) => void): () => void {
  if (API_MODE !== 'live') return () => {};

  const wsUrl = API_BASE_URL.replace(/^http/, 'ws') + '/ws';
  let ws: WebSocket | null = null;
  let closed = false;
  let retry = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    if (closed) return;
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      // Pas encore connecté : on réessaiera.
      reconnectTimer = setTimeout(connect, 2000);
      return;
    }
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      scheduleReconnect();
      return;
    }
    ws.onopen = () => {
      retry = 0;
      ws?.send(token); // 1er message = jeton (jamais dans l'URL)
    };
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as RealtimeEvent;
        if (data && data.type === 'invalidate') onEvent(data);
      } catch {
        /* message non-JSON ignoré */
      }
    };
    ws.onclose = () => scheduleReconnect();
    ws.onerror = () => ws?.close();
  };

  const scheduleReconnect = () => {
    if (closed) return;
    retry = Math.min(retry + 1, 6);
    const delay = Math.min(1000 * 2 ** retry, 15000); // backoff exponentiel plafonné à 15s
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, delay);
  };

  connect();

  return () => {
    closed = true;
    clearTimeout(reconnectTimer);
    ws?.close();
  };
}
