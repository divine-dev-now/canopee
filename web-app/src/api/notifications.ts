// Appels API des notifications de l'utilisateur connecté (par id ou par rôle).
import { apiFetch, API_MODE } from './config';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  missionId: string | null;
  read: boolean;
  createdAt: string;
}

export async function listNotifications(): Promise<AppNotification[]> {
  if (API_MODE === 'live') return apiFetch<AppNotification[]>('/notifications');
  return []; // pas de notifications en mode démo hors-ligne
}

export async function markNotificationRead(id: string): Promise<void> {
  if (API_MODE === 'live') await apiFetch<void>(`/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead(): Promise<void> {
  if (API_MODE === 'live') await apiFetch<void>('/notifications/read-all', { method: 'POST' });
}
