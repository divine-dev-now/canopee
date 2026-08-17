"""
Models mirroring web-app/src/types.ts exactly — served at /api/* (distinct
prefix from the extension's /api/v1/*, matching web-app/src/api/config.ts's
own API_BASE_URL default of http://localhost:8000/api).
"""

from typing import Literal, Optional

from pydantic import BaseModel, Field

# RG8 : voir la clarification retenue dans docs/REGLES_GESTION.md (fusion des
# deux états "en attente d'évaluation" / "en cours d'évaluation" du texte
# d'origine, qui décrivaient la même situation).
MissionStatus = Literal["Planifié", "En cours", "Terminé", "En cours d'évaluation", "Clôturé", "Annulé"]
MissionType = Literal["Installation", "Configuration", "Formation", "Maintenance", "Assistance", "Autre"]  # RG7
TicketStatus = Literal["Ouvert", "En cours", "Résolu", "Fermé"]
Priorite = Literal["Haute", "Moyenne", "Basse"]
UserRole = Literal["Technicien", "Développeur", "Manager"]  # RG1 : Technicien+Développeur cumulables, Manager toujours seul
UserStatus = Literal["Actif", "Inactif"]
Role = Literal["manager", "technicien", "developpeur"]


class AuthUser(BaseModel):
    id: str
    nom: str
    email: str
    initials: str
    role: Role  # espace actif par défaut (roles[0]) — pilote la navigation initiale
    roles: list[Role] = []  # RG1 : tous les espaces accessibles à ce compte (double rôle possible)
    permissions: list[str] = []  # permissions effectives (rôle + droits accordés) — pilote l'affichage des actions
    mustChangePassword: bool = False  # true tant que le mot de passe par défaut n'est pas changé (1re connexion)


class LoginRequest(BaseModel):
    email: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AuthUser


class ExtensionTokenResponse(BaseModel):
    """ jeton d'accès personnel pour l'extension VS Code ( routers/web_auth.py)"""

    access_token: str
    expiresInDays: int


class Mission(BaseModel):
    id: str
    ordre: str
    titre: str
    type: MissionType  # type principal (1er) — conservé pour compat
    types: list[MissionType] = []  # tous les types de la mission (multi-sélection)
    client: str
    techIds: list[str]
    statut: MissionStatus
    priorite: Priorite
    dateDebut: str
    dateFin: str
    checked: bool
    evaluationToken: Optional[str] = None
    # Motif d'un démarrage / arrêt ANTICIPÉ (voir docs/database/mission_motif.sql) — visible par le manager.
    demarrageMotif: Optional[str] = None
    arretMotif: Optional[str] = None


class MissionStatusUpdate(BaseModel):
    statut: MissionStatus  # cycle de vie de la mission


class MissionTerminerInput(BaseModel):
    # Justification demandée SI la mission est terminée AVANT son échéance
    # (date de fin non atteinte = arrêt anticipé) — voir workflow RG8.
    justification: Optional[str] = None


class MissionDemarrerInput(BaseModel):
    # Justification demandée SI la mission est démarrée AVANT sa date de début
    # planifiée (démarrage anticipé) — voir workflow RG8.
    justification: Optional[str] = None


class NewMissionInput(BaseModel):
    titre: str
    type: MissionType  # type principal (1er sélectionné) — compat
    types: list[MissionType] = []  # multi-sélection (l'un OU l'autre est fourni)
    client: str
    techIds: list[str]
    dateDebut: str  
    dateFin: str  
    nombreJours: int  
    priorite: Priorite
    description: str = ""  


class HistoryEntry(BaseModel):
    user: str
    action: str
    date: str


class TicketComment(BaseModel):
    author: str
    initials: str
    date: str
    text: str


class Ticket(BaseModel):
    id: str
    idLabel: str
    titre: str
    signalePar: str
    signaleParId: str
    assigneA: str
    assigneAId: str
    statut: TicketStatus
    priorite: Priorite
    date: str
    description: str
    history: list[HistoryEntry]
    comments: list[TicketComment]


class NewTicketInput(BaseModel):
    titre: str
    priorite: Priorite
    description: str


class CommentRequest(BaseModel):
    text: str


class StatusUpdateRequest(BaseModel):
    statut: TicketStatus


class Client(BaseModel):
    id: str
    nom: str
    contact: str
    email: str
    tel: str
    missions: int
    statut: Literal["Actif", "Inactif"]


class NewClientInput(BaseModel):
    nom: str
    contact: str
    email: str
    tel: str


class AppUser(BaseModel):
    id: str
    nom: str
    email: str
    prenom: str = ""
    numero: str = ""
    roles: list[UserRole]  #  cumulable (Technicien + Développeur sur un même compte)
    statut: UserStatus
    permissions: list[str] = []  # permissions supplémentaires accordées (hors rôle)


class NewUserInput(BaseModel):
    nom: str
    prenom: str
    email: str
    numero: str
    roles: list[UserRole]
    permissions: list[str] = []  # droits "manager" accordés à un tech/dev


class UserUpdateInput(BaseModel):
    nom: str
    prenom: str
    numero: str
    roles: list[UserRole]
    permissions: list[str] = []


RapportValidationStatus = Literal["En attente de validation", "Validé"]  


class RapportAttachment(BaseModel):
    nom: str
    url: str  # TODO :stockage des donne dans un bucker et les afficher  (routers/rapports.py)


class Rapport(BaseModel):
    id: str
    technicienId: str
    mission: str
    date: str
    dureeEffective: str
    description: str
    conclusion: str
    statutValidation: RapportValidationStatus
    pieceJointe: Optional[RapportAttachment] = None  # 1re pièce (compat)
    piecesJointes: list[RapportAttachment] = []  # jusqu'à 3 images
    # Champs "rapport de mission" (mis en forme dans le PDF, voir routers/rapports.py::rapport_pdf).
    # Optionnels : le rapport reste valide sans eux tant que la migration
    # docs/database/rapport_fields.sql n'est pas appliquée (dégradation gracieuse).
    contexte: str = ""  # contexte et objectifs de la mission
    resultats: str = ""  # résultats obtenus
    difficultes: str = ""  # difficultés rencontrées et solutions apportées
    competences: str = ""  # compétences acquises / mises en œuvre
    # Évaluation client de la mission (table evaluations) — remontée dans le
    # rapport ; le manager ne valide qu'une fois cette évaluation présente.
    evaluationNote: Optional[int] = None  # note 1 à 5
    evaluationCommentaire: Optional[str] = None


class NewRapportInput(BaseModel):
    mission: str
    dateIntervention: str
    dureeEffective: str
    description: str
    conclusion: str
    contexte: str = ""
    resultats: str = ""
    difficultes: str = ""
    competences: str = ""


# modification par le technicien auteur, uniquement tant que le
# rapport n'est pas encore validé par le manager (voir routers/rapports.py::update_rapport).
class RapportUpdateInput(BaseModel):
    dureeEffective: str
    description: str
    conclusion: str
    contexte: str = ""
    resultats: str = ""
    difficultes: str = ""
    competences: str = ""


class EvaluationSubmission(BaseModel):
    note: int  # 1 à 5
    commentaire: Optional[str] = None


class EvaluationInfo(BaseModel):
    client: str
    titre: str
    date: str
    alreadySubmitted: bool


class EvaluationLinkResponse(BaseModel):
    url: str


class DevFeedback(BaseModel):
    id: str
    author: str
    initials: str
    date: str
    text: str


class FeedbackRequest(BaseModel):
    text: str


class ExportMissionsInput(BaseModel):
    mode: Literal["period", "selection"]
    from_: Optional[str] = Field(default=None, alias="from")
    to: Optional[str] = None
    missionIds: Optional[list[str]] = None
    emails: str

    model_config = {"populate_by_name": True}


class SatisfactionData(BaseModel):
    months: list[str]
    seriesByTech: dict[str, list[float]]
    overallScore: float


class OrgSettings(BaseModel):
    orgName: str
    timezone: str
    notifEmail: bool
    notifTickets: bool
    # Numéro utilisé pour l'envoi WhatsApp du lien d'évaluation  — voir
    # web-app/src/api/missions.ts::buildWhatsappEvaluationUrl. Purement
    # informatif tant qu'aucune vraie API WhatsApp Business n'est branchée :
    # l'envoi part du WhatsApp du manager, pas de ce numéro.
    whatsappNumber: str = ""


class OrgSettingsPatch(BaseModel):
    orgName: Optional[str] = None
    timezone: Optional[str] = None
    notifEmail: Optional[bool] = None
    notifTickets: Optional[bool] = None
    whatsappNumber: Optional[str] = None


# ---------------------------------------------------------------------------
# Nouveau module — Tickets d'assistance (clients hôtels/restaurants).
# Ressource indépendante du ticket de retour développeur (RG16-21) et du lien
# d'évaluation (RG13) : créée sans authentification par le client final.
# ---------------------------------------------------------------------------

AssistanceTicketStatus = Literal["Nouveau", "Assigné", "En cours", "Résolu"]
AssistanceTicketSource = Literal["lien_direct", "api_integree"]


class AssistanceTicket(BaseModel):
    id: str
    dateCreation: str
    etablissement: str
    demandeurNom: str
    demandeurPrenom: str
    demandeurFonction: str
    description: str
    statut: AssistanceTicketStatus
    priorite: Priorite
    assigneA: Optional[str] = None
    assigneAId: Optional[str] = None
    source: AssistanceTicketSource
    dateAttribution: Optional[str] = None
    dateResolution: Optional[str] = None


class NewAssistanceTicketInput(BaseModel):
    etablissement: str
    demandeurNom: str
    demandeurPrenom: str
    demandeurFonction: str
    description: str


class ReassignRequest(BaseModel):
    technicienId: str


class AssistanceStatusUpdate(BaseModel):
    statut: AssistanceTicketStatus


class AssistanceStats(BaseModel):
    total: int
    nonAttribues: int
    enCours: int
    resolus: int
    parTechnicien: dict[str, int]
    tempsMoyenPriseEnCharge: float
    tempsMoyenResolution: float


class DevTicketStats(BaseModel):
    # indicateurs manager sur le ticket de retour développeur.

    tempsMoyenTraitement: float  #  en jours — création -> validé
    tauxValidationPremierCoup: float  #  en % — validé sans jamais avoir été renvoyé en correction
    chargeParDeveloppeur: dict[str, int]  # tickets non terminaux (hors "Validé") en cours par développeur
