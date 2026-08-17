// Types TypeScript partagés décrivant les objets métier de l'application (missions, tickets, utilisateurs...).
/**
 * RG8 — cycle de vie d'une mission. Lecture retenue pour lever l'ambiguïté
 * du texte d'origine (voir docs/REGLES_GESTION.md) : une mission passe de
 * "Terminé" (rapport rédigé, en attente que le manager génère le lien
 * d'évaluation) à "En cours d'évaluation" (lien généré par le manager,
 * RG13) puis à "Clôturé" (réponse du client reçue, RG14-15). "Annulé" est
 * conservé en plus de ce cycle pour une mission qui n'aura pas lieu.
 */
export type MissionStatus = 'Planifié' | 'En cours' | 'Terminé' | "En cours d'évaluation" | 'Clôturé' | 'Annulé';
/** RG7 — type d'intervention d'une mission. */
export type MissionType = 'Installation' | 'Configuration' | 'Formation' | 'Maintenance' | 'Assistance' | 'Autre';
/**
 * RG17 — statut du ticket de retour développeur. Ressource FUSIONNÉE :
 * avant, l'extension VS Code et le web-app avaient chacun leur propre
 * modèle de "ticket" avec des statuts différents ; RG16-21 donne un
 * vocabulaire unique, donc les deux plateformes partagent maintenant la
 * même ressource backend (voir docs/REGLES_GESTION.md et backend/README.md).
 */
export type TicketStatus = 'Signalé' | 'En analyse' | 'En correction' | 'À tester' | 'Validé';
export type Priorite = 'Haute' | 'Moyenne' | 'Basse';
/** RG1 — Technicien et Développeur sont cumulables sur un même compte ; Manager est toujours exclusif. */
export type UserRole = 'Technicien' | 'Développeur' | 'Manager';
export type UserStatus = 'Actif' | 'Inactif';

/** Rôle applicatif — c'est ce champ (porté par le compte/le token) qui pilote le menu et les accès. */
export type Role = 'manager' | 'technicien' | 'developpeur';

export interface AuthUser {
  id: string;
  nom: string;
  email: string;
  initials: string;
  /**
   * Espace actif : celui affiché/naviguable en ce moment (menu, routes).
   * RG1 — un compte peut cumuler technicien + développeur ("double rôle") ;
   * `role` n'est alors qu'un choix d'affichage parmi `roles`, pas une
   * restriction de droits — voir `roles` ci-dessous et AuthContext.switchRole.
   * Le rôle manager, lui, est toujours seul dans `roles` (jamais cumulé).
   */
  role: Role;
  /** Tous les espaces accessibles à ce compte (RG1). Longueur 1 la plupart du temps. */
  roles: Role[];
  /** Permissions effectives (rôle + droits accordés individuellement). Pilote l'affichage des actions. */
  permissions?: string[];
  /** True tant que le mot de passe par défaut (1re connexion) n'a pas été changé — force l'écran de changement. */
  mustChangePassword?: boolean;
}

export interface Tech {
  id: string;
  name: string;
  color: string;
}

export interface Mission {
  id: string;
  ordre: string;
  titre: string;
  type: MissionType; // RG7 — type principal (compat)
  types?: MissionType[]; // tous les types (multi-sélection)
  client: string;
  techIds: string[];
  statut: MissionStatus;
  priorite: Priorite;
  dateDebut: string;
  dateFin: string;
  checked: boolean;
  /** RG13 — présent uniquement une fois que le manager a généré le lien d'évaluation (statut "En cours d'évaluation" ou "Clôturé"). */
  evaluationToken?: string;
  /** Motif d'un démarrage / arrêt anticipé (saisi par le technicien) — visible par le manager. */
  demarrageMotif?: string;
  arretMotif?: string;
}

/** Une entrée de la timeline d'un ticket — action de workflow OU commentaire, mélangés dans un seul flux chronologique (comme côté extension). */
export interface HistoryEntry {
  utilisateur: string;
  action: string;
  date: string;
}

export interface Attachment {
  nom: string;
  url: string;
}

/**
 * RG16-21 — ticket de retour développeur, ressource FUSIONNÉE partagée par
 * l'extension VS Code (backend/app/routers/ext_tickets.py, /api/v1/tickets)
 * et le web-app (même router, monté aussi sous /api/tickets). Un technicien
 * le crée depuis le web-app ; un développeur le corrige depuis l'extension ;
 * seul un technicien peut le faire passer de "À tester" à "Validé" (RG20).
 */
export interface Ticket {
  id: string; // format "DEV-042"
  titre: string;
  priorite: Priorite;
  statut: TicketStatus;
  projet: string;
  dateCreation: string;
  branche: string;
  signalePar: string;
  signaleParId: string;
  assigneA: string;
  assigneAId: string;
  environnement: string;
  description: string;
  resultatAttendu: string;
  resultatObtenu: string;
  etapesReproduction: string[];
  piecesJointes: Attachment[];
  /** RG21 — rattachement optionnel à un ticket d'assistance d'origine. */
  assistanceTicketId?: string;
  historique: HistoryEntry[];
  /** Origine : 'manuel' (création classique) ou 'import' (issu d'un .docx). */
  origine?: TicketOrigine;
  /** Client concerné (import « demande client »). */
  clientNom?: string;
  /** Label de validation manager (import « demande client »). */
  validationManager?: ValidationManagerStatut;
  /** Nom du manager ayant statué (affiché : « validé par … »). */
  validationManagerPar?: string;
  /** Note/motif de la décision définitive (validé/rejeté), mise en évidence dans le détail. */
  validationManagerNote?: string;
}

/** Résultat de la recherche de tickets similaires (sémantique, pgvector). */
export interface SimilarTicket {
  code: string;
  titre: string;
  statut: TicketStatus;
  score: number; // 1 = identique, 0 = sans rapport
}

export type TicketOrigine = 'manuel' | 'import';
export type ValidationManagerStatut = 'en_attente' | 'valide' | 'rejete' | 'reflexion';
export type ManagerValidationDecision = 'valider' | 'rejeter' | 'reflexion';

/** Import d'un .docx : création d'un ticket de retour dev par point. */
export interface ImportTicketsInput {
  concerneClient: boolean;
  clientId?: string;
  devId: string;
  priorite: Priorite;
  points: string[];
}

export interface Client {
  id: string;
  nom: string;
  contact: string;
  email: string;
  tel: string;
  missions: number;
  statut: 'Actif' | 'Inactif';
}

export interface AppUser {
  id: string;
  nom: string;
  email: string;
  prenom?: string;
  numero?: string;
  /** RG1 — cumulable : un même compte peut être Technicien ET Développeur. */
  roles: UserRole[];
  statut: UserStatus;
  /** Permissions "manager" accordées individuellement (division du rôle). */
  permissions?: string[];
}

/** Note client moyenne par technicien, un point par mois (voir src/data/seed.ts). */
export type SatisfactionSeries = Record<string, number[]>;

export interface NewMissionInput {
  titre: string;
  type: MissionType; // RG7 — type principal (compat)
  types?: MissionType[]; // multi-sélection
  client: string;
  techIds: string[];
  dateDebut: string; // -> missions.date_debut
  dateFin: string; // -> missions.date_fin
  nombreJours: number; // -> missions.nombre_jours
  priorite: Priorite;
  description: string;
}

export interface NewClientInput {
  nom: string;
  contact: string;
  email: string;
  tel: string;
}

export interface NewUserInput {
  nom: string;
  prenom: string; // -> users.prenom
  email: string;
  numero: string; // -> users.numero
  roles: UserRole[];
  /** Permissions "manager" accordées à un tech/dev (division du rôle). */
  permissions?: string[];
}

/** Édition d'un utilisateur (sans email, non modifiable). */
export interface UserUpdateInput {
  nom: string;
  prenom: string;
  numero: string;
  roles: UserRole[];
  permissions: string[];
}

export interface ExportMissionsInput {
  mode: 'period' | 'selection';
  from?: string;
  to?: string;
  missionIds?: string[];
  emails: string;
}

/** RG12 — statut de validation du rapport par le manager (RG12bis, ajout utilisateur). */
export type RapportValidationStatus = 'En attente de validation' | 'Validé';

export interface RapportAttachment {
  nom: string;
  /**
   * TODO : dans cette version mock, `url` est juste un nom de fichier /
   * object URL local (aucun vrai stockage). À brancher plus tard sur un
   * vrai service de stockage (ex. Supabase Storage) côté backend.
   */
  url: string;
}

export interface Rapport {
  id: string;
  technicienId: string;
  mission: string;
  date: string; // RG12 — date d'intervention
  dureeEffective: string; // RG12 — durée effective (ex. "2h30")
  description: string; // RG12 — description des actions menées
  conclusion: string; // RG12 — conclusion
  statutValidation: RapportValidationStatus;
  pieceJointe?: RapportAttachment;
  piecesJointes?: RapportAttachment[]; // jusqu'à 3 images
  // Champs "rapport de mission" enrichis (mis en forme dans le PDF au design du modèle).
  contexte?: string; // contexte et objectifs de la mission
  resultats?: string; // résultats obtenus
  difficultes?: string; // difficultés rencontrées et solutions apportées
  competences?: string; // compétences acquises / mises en œuvre
  // Évaluation client de la mission (remontée dans le rapport) — le manager ne
  // valide qu'une fois cette évaluation présente ; le technicien la voit aussi.
  evaluationNote?: number; // note 1 à 5
  evaluationCommentaire?: string;
}

export interface PlanningSlot {
  time: string;
  titre: string;
  client: string;
}

export interface PlanningDay {
  label: string;
  slots: PlanningSlot[];
}

export interface DevFeedback {
  id: string;
  author: string;
  initials: string;
  date: string;
  text: string;
}

export interface NewTicketInput {
  titre: string;
  priorite: Priorite;
  description: string;
  /** RG21 — rattachement optionnel à un ticket d'assistance d'origine. */
  assistanceTicketId?: string;
  // Champs alignés sur l'extension dev (le technicien les renseigne à la création).
  environnement?: string;
  resultatAttendu?: string;
  resultatObtenu?: string;
  etapesReproduction?: string[];
}

/** RG20 — seule transition que le technicien peut effectuer sur un ticket "À tester". */
export type TicketValidationDecision = 'valider' | 'renvoyer';

export interface NewRapportInput {
  mission: string;
  dateIntervention: string; // -> rapports.date_intervention
  dureeEffective: string;
  description: string;
  conclusion: string;
  contexte?: string;
  resultats?: string;
  difficultes?: string;
  competences?: string;
}

/** RG13 — soumission d'une évaluation de satisfaction par le client, via le lien à usage unique. */
export interface EvaluationSubmission {
  note: number; // 1 à 5
  commentaire?: string;
}

/**
 * Nouveau module — ticket d'assistance créé par un client (hôtel/restaurant),
 * indépendant du ticket de retour développeur (RG16-21) et du lien
 * d'évaluation (RG13). Créé sans authentification, via un lien public ou
 * l'API sécurisée d'intégration (voir backend/README.md).
 */
export type AssistanceTicketStatus = 'Nouveau' | 'Assigné' | 'En cours' | 'Résolu';
export type AssistanceTicketSource = 'lien_direct' | 'api_integree';

export interface AssistanceTicket {
  id: string;
  dateCreation: string;
  etablissement: string;
  demandeurNom: string;
  demandeurPrenom: string;
  demandeurFonction: string;
  description: string;
  statut: AssistanceTicketStatus;
  priorite: Priorite;
  /** Technicien qui a "pris en charge" (verrouillé) le ticket — vide tant que personne ne l'a fait. */
  assigneA?: string;
  assigneAId?: string;
  source: AssistanceTicketSource;
  dateAttribution?: string;
  dateResolution?: string;
}

/** Champs du formulaire public (RG — lien client indépendant du lien d'évaluation). */
export interface NewAssistanceTicketInput {
  etablissement: string;
  demandeurNom: string;
  demandeurPrenom: string;
  demandeurFonction: string;
  description: string;
}

/** RG29/32 — indicateurs manager alimentés par les tickets d'assistance. */
export interface AssistanceStats {
  total: number;
  nonAttribues: number;
  enCours: number;
  resolus: number;
  parTechnicien: Record<string, number>;
  tempsMoyenPriseEnCharge: number; // en heures
  tempsMoyenResolution: number; // en heures
}
