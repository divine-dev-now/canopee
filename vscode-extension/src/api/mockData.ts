import { TicketDetail, User } from './types';

// Test data reproduced from the Claude Design prototype
// (project/VSCode Extension.dc.html) so the extension is fully usable
// out of the box while no backend exists yet — see client.ts for where
// this gets swapped for real HTTP calls.
//
// RG16-21 : ces tickets sont la même ressource "de retour développeur" que
// web-app/src/data/seed.ts::buildTickets() — statuts, historique et champs
// signalePar/assigneA doivent rester cohérents avec ce fichier.

export const MOCK_USER: User = {
  id: 'd1',
  nom: 'Sékou Traoré',
  initiales: 'ST',
  role: 'developpeur',
  roles: ['developpeur']
};

const GENERIC_DESCRIPTION = 'Ticket remonté par un technicien depuis le terrain, à analyser et corriger.';
const GENERIC_EXPECTED = 'Comportement attendu conforme aux spécifications.';
const GENERIC_ACTUAL = 'Comportement observé différent, à corriger.';
const GENERIC_STEPS = ['Reproduire le contexte utilisateur', "Déclencher l'action concernée", 'Observer le résultat inattendu'];
const GENERIC_REPORTER = 'Amadou Diallo';

function genericTicket(overrides: Partial<TicketDetail> & Pick<TicketDetail, 'id' | 'titre' | 'priorite' | 'statut' | 'projet' | 'dateCreation'>): TicketDetail {
  return {
    signalePar: GENERIC_REPORTER,
    signaleParId: 't1',
    assigneA: MOCK_USER.nom,
    assigneAId: MOCK_USER.id,
    environnement: 'Production',
    description: GENERIC_DESCRIPTION,
    resultatAttendu: GENERIC_EXPECTED,
    resultatObtenu: GENERIC_ACTUAL,
    etapesReproduction: GENERIC_STEPS,
    piecesJointes: [{ nom: 'contexte.txt', url: '' }],
    historique: [{ utilisateur: GENERIC_REPORTER, action: 'a créé le ticket', date: overrides.dateCreation }],
    branche: 'fix/' + overrides.id.toLowerCase() + '-correction',
    ...overrides
  };
}

export const MOCK_TICKETS: TicketDetail[] = [
  {
    id: 'DEV-042',
    titre: "Erreur lors de l'authentification",
    priorite: 'Haute',
    statut: 'En analyse',
    projet: 'Application Client',
    dateCreation: '2026-07-10',
    branche: 'fix/dev-042-authentication-error',
    signalePar: 'Amadou Diallo',
    signaleParId: 't1',
    assigneA: 'Sékou Traoré',
    assigneAId: 'd1',
    environnement: 'Production — iOS 17, App v2.4.1',
    description:
      "Les utilisateurs signalent une déconnexion inattendue lors de la validation du code OTP, empêchant l'accès à l'application après plusieurs tentatives d'authentification.",
    resultatAttendu: "L'utilisateur est authentifié et redirigé vers le tableau de bord après saisie du code OTP valide.",
    resultatObtenu: "Une erreur 401 est renvoyée même avec un code OTP valide, la session n'est jamais créée.",
    etapesReproduction: [
      "Ouvrir l'application et saisir les identifiants",
      'Recevoir et saisir le code OTP reçu par SMS',
      "Valider le formulaire d'authentification"
    ],
    piecesJointes: [
      { nom: 'capture-erreur-401.png', url: '' },
      { nom: 'logs-auth-service.txt', url: '' }
    ],
    historique: [
      { utilisateur: 'Amadou Diallo', action: 'a créé le ticket', date: '2026-07-10 09:14' },
      { utilisateur: 'Sékou Traoré', action: "a commencé l'analyse", date: '2026-07-10 11:02' }
    ]
  },
  genericTicket({ id: 'DEV-041', titre: 'Timeout API paiement', priorite: 'Haute', statut: 'En correction', projet: 'Application Client', dateCreation: '2026-07-08' }),
  genericTicket({ id: 'DEV-039', titre: 'Bug affichage tableau de bord', priorite: 'Moyenne', statut: 'En analyse', projet: 'Portail Manager', dateCreation: '2026-07-05' }),
  genericTicket({ id: 'DEV-037', titre: 'Erreur export PDF', priorite: 'Moyenne', statut: 'À tester', projet: 'Portail Manager', dateCreation: '2026-07-02' }),
  genericTicket({ id: 'DEV-035', titre: 'Crash application mobile', priorite: 'Haute', statut: 'Signalé', projet: 'App Mobile Technicien', dateCreation: '2026-06-29' }),
  genericTicket({ id: 'DEV-033', titre: 'Notification en double', priorite: 'Basse', statut: 'Validé', projet: 'App Mobile Technicien', dateCreation: '2026-06-25' }),
  genericTicket({ id: 'DEV-031', titre: 'Lenteur chargement planning', priorite: 'Moyenne', statut: 'Validé', projet: 'Portail Manager', dateCreation: '2026-06-20' }),
  genericTicket({ id: 'DEV-028', titre: 'Session expirée trop tôt', priorite: 'Basse', statut: 'Signalé', projet: 'Application Client', dateCreation: '2026-06-15' })
];

export function mockDelay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
