// Appel API pour l'export des missions par email + téléchargement du fichier réel.
import { ExportMissionsInput } from '../types';
import { API_BASE_URL, apiFetch, API_MODE, TOKEN_STORAGE_KEY, mockDelay } from './config';

/**
 * Confirmation simulée (l'email n'est pas réellement envoyé, voir
 * app/routers/missions.py::export_missions) — même registre que
 * sendRapportByEmail (api/rapports.ts).
 */
export async function exportMissions(input: ExportMissionsInput): Promise<{ ok: true }> {
  if (API_MODE === 'live') {
    return apiFetch<{ ok: true }>('/missions/export', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(1100);
  void input; // le payload sera consommé par le vrai backend (voir bloc commenté ci-dessus)
  return { ok: true };
}

/**
 * Téléchargement RÉEL du fichier Excel (openpyxl, voir
 * backend/app/routers/missions.py::export_missions_xlsx) — contrairement à
 * `exportMissions` ci-dessus (confirmation d'email simulée), cet appel
 * touche vraiment le backend : il n'y a pas de mode mock, un fichier vide
 * n'aurait aucun sens. Si le backend n'est pas démarré, l'appel échoue et
 * l'appelant (ExportModal) affiche un message clair plutôt qu'un fichier cassé.
 */
export async function downloadMissionsXlsx(input: ExportMissionsInput): Promise<void> {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await fetch(`${API_BASE_URL}/missions/export/xlsx`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(input)
  });
  if (!response.ok) {
    throw new Error(`Téléchargement impossible (${response.status}) — le backend est-il démarré ?`);
  }
  await triggerDownload(response, 'missions-canopee.xlsx');
}

/**
 * Téléchargement RÉEL du routing en PDF (« Missions en cours », voir
 * backend/app/routers/missions.py::export_missions_routing_pdf) — même filtre
 * (période/sélection) que l'Excel, mais mis en forme comme le document interne.
 */
export async function downloadMissionsRoutingPdf(input: ExportMissionsInput): Promise<void> {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await fetch(`${API_BASE_URL}/missions/export/pdf`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(input)
  });
  if (!response.ok) {
    throw new Error(`Téléchargement impossible (${response.status}) — le backend est-il démarré ?`);
  }
  await triggerDownload(response, 'routing-conteopro.pdf');
}

/** Déclenche le téléchargement d'une réponse binaire (blob) sous le nom donné. */
async function triggerDownload(response: Response, filename: string): Promise<void> {
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
