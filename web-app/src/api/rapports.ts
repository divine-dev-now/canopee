// Appels API liés aux rapports de mission (création, modification, validation, envoi par email, pièce jointe, PDF).
import { useEffect, useState } from 'react';
import { NewRapportInput, Rapport } from '../types';
import { buildMissions, buildRapports } from '../data/seed';
import { API_BASE_URL, apiFetch, API_MODE, mockDelay, TOKEN_STORAGE_KEY } from './config';

// Seedé à partir du générateur de missions directement (pas d'appel à
// listMissions() ici) : dans un vrai backend, /rapports aurait ses propres
// lignes en base avec une référence à la mission, pas besoin de récupérer
// la liste des missions côté client pour les construire.
let rapports: Rapport[] = buildRapports(buildMissions());

function findRapport(id: string): Rapport {
  const rapport = rapports.find((r) => r.id === id);
  if (!rapport) throw new Error('Rapport introuvable.');
  return rapport;
}

export async function listRapports(): Promise<Rapport[]> {
  if (API_MODE === 'live') {
    return apiFetch<Rapport[]>('/rapports');
  }

  await mockDelay();
  return rapports;
}

export async function createRapport(input: NewRapportInput, technicienId: string): Promise<Rapport> {
  if (API_MODE === 'live') {
    void technicienId; // le backend résout l'auteur depuis le jeton (identity.id), pas depuis le body.
    return apiFetch<Rapport>('/rapports', {
      method: 'POST',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(250);
  const rapport: Rapport = {
    id: 'r' + Date.now(),
    technicienId,
    mission: input.mission,
    date: input.dateIntervention || new Date().toISOString().slice(0, 10),
    dureeEffective: input.dureeEffective,
    description: input.description,
    conclusion: input.conclusion,
    statutValidation: 'En attente de validation', // RG12bis — toujours en attente à la création
    contexte: input.contexte ?? '',
    resultats: input.resultats ?? '',
    difficultes: input.difficultes ?? '',
    competences: input.competences ?? ''
  };
  rapports = [rapport, ...rapports];
  return rapport;
}

/**
 * RG12bis — modification par le technicien auteur, uniquement tant que le
 * rapport n'est pas encore validé par le manager (même popup que la
 * rédaction initiale, voir modals/technicien/NewRapportModal.tsx).
 */
export async function updateRapport(id: string, input: Omit<NewRapportInput, 'mission' | 'dateIntervention'>): Promise<Rapport> {
  if (API_MODE === 'live') {
    return apiFetch<Rapport>(`/rapports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input)
    });
  }

  await mockDelay(250);
  const current = findRapport(id);
  if (current.statutValidation === 'Validé') throw new Error('Ce rapport est déjà validé, il ne peut plus être modifié.');
  rapports = rapports.map((r) => (r.id === id ? { ...r, ...input } : r));
  return findRapport(id);
}

/** RG12bis — validation du rapport par le manager (statut visible par le technicien). */
export async function validateRapport(id: string): Promise<Rapport> {
  if (API_MODE === 'live') {
    return apiFetch<Rapport>(`/rapports/${id}/valider`, { method: 'PATCH' });
  }

  await mockDelay(200);
  findRapport(id);
  rapports = rapports.map((r) => (r.id === id ? { ...r, statutValidation: 'Validé' } : r));
  return findRapport(id);
}

/**
 * RG12bis — transfert du rapport par email, effectué par le technicien
 * auteur, avec saisie libre du/des destinataires (comme ExportMissionsInput
 * dans api/exportMissions.ts). Aucun email n'est réellement envoyé ici.
 */
export async function sendRapportByEmail(id: string, emails: string): Promise<{ ok: true }> {
  if (API_MODE === 'live') {
    // Le backend réutilise CommentRequest.text pour porter la liste d'emails (voir app/routers/rapports.py).
    return apiFetch<{ ok: true }>(`/rapports/${id}/envoyer-email`, {
      method: 'POST',
      body: JSON.stringify({ text: emails })
    });
  }
  // TODO backend réel : envoi effectif via Supabase Edge Function / SMTP.

  await mockDelay(700);
  findRapport(id);
  void emails;
  return { ok: true };
}

/**
 * RG12bis — pièce jointe (PDF/photo) ajoutée par le technicien auteur.
 * TODO : aucun vrai stockage de fichier dans cette version mock — on ne
 * garde que le nom choisi par l'utilisateur. Un vrai backend uploaderait
 * `file` vers un service de stockage (ex. Supabase Storage) et renverrait
 * une URL exploitable.
 */
export async function attachFileToRapport(id: string, file: File): Promise<Rapport> {
  if (API_MODE === 'live') {
    // Upload multipart : pas d'apiFetch ici, il forcerait Content-Type
    // application/json — le navigateur doit fixer lui-même le boundary
    // multipart/form-data, donc un fetch direct (juste le Bearer en plus).
    const formData = new FormData();
    formData.append('file', file);
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    const response = await fetch(`${API_BASE_URL}/rapports/${id}/piece-jointe`, {
      method: 'PATCH',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData
    });
    if (!response.ok) throw new Error(`API error ${response.status}: ${await response.text()}`);
    return (await response.json()) as Rapport;
  }

  await mockDelay(400);
  findRapport(id);
  rapports = rapports.map((r) => (r.id === id ? { ...r, pieceJointe: { nom: file.name, url: URL.createObjectURL(file) } } : r));
  return findRapport(id);
}

/**
 * Document imprimable du rapport, mis en forme et généré en PDF côté
 * backend (Python/reportlab, voir backend/app/routers/rapports.py::rapport_pdf)
 * — même principe que useBackendChart (api/charts.ts) : on télécharge le
 * fichier avec le jeton en Bearer (un <iframe src="..."> ne peut pas envoyer
 * l'en-tête Authorization), puis on donne une URL locale à afficher.
 *
 * En mode mock (API_MODE !== 'live') : renvoie toujours `null` — le
 * composant appelant (RapportPrintModal) garde alors un aperçu HTML local
 * comme solution de repli, pour rester utilisable sans backend.
 */
/**
 * Ouvre le PDF du rapport (design complet) dans un nouvel onglet : l'utilisateur
 * y voit le vrai document et l'imprime via la fenêtre d'impression native
 * (Windows). Remplace l'ancienne pop-up d'aperçu maison qui n'affichait pas le
 * design du rapport.
 */
export async function openRapportPdf(rapportId: string): Promise<void> {
  if (API_MODE !== 'live') {
    throw new Error("L'aperçu du rapport nécessite le backend (mode live).");
  }
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  const response = await fetch(`${API_BASE_URL}/rapports/${rapportId}/pdf`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new Error('Impossible de générer le rapport.');
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  // L'onglet garde le blob affiché ; on libère l'URL après un délai large.
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

export function useRapportPdf(rapportId: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (API_MODE !== 'live' || !rapportId) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    fetch(`${API_BASE_URL}/rapports/${rapportId}/pdf`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`pdf ${r.status}`))))
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        // Backend éteint/403 : on reste sur l'aperçu local de repli.
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rapportId]);

  return url;
}
