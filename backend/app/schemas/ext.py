"""
Ticket de retour développeur (RG16-21) — ressource FUSIONNÉE, servie à la
fois sous /api/v1/* (extension VS Code, vscode-extension/API.md) et sous
/api/* (web-app, web-app/src/api/tickets.ts). Les deux frontends doivent
rester alignés sur ces mêmes champs — voir docs/REGLES_GESTION.md.
"""

from typing import Literal, Optional

from pydantic import BaseModel

Priorite = Literal["Haute", "Moyenne", "Basse"]
#  statut unique, remplace les deux vocabulaires séparés qui existaient avant la fusion.
Statut = Literal["Signalé", "En analyse", "En correction", "À tester", "Validé"]
ResultatTests = Literal["Réussi", "Échoué", "Partiel"]
# le développeur (extension) ne peut avancer que d'une étape ; RG20
# réserve "valider"/"renvoyer" au technicien (voir ValidationRequest plus bas).
TicketAction = Literal["analyser", "corriger", "info"]
ValidationDecision = Literal["valider", "renvoyer"]
# Décision du MANAGER sur un ticket importé "demande client" (distinct de la
# validation technicien ci-dessus). Label séparé : n'empêche pas le dev de traiter.
ValidationManagerDecision = Literal["valider", "rejeter", "reflexion"]
# État de validation manager stocké (colonne dev_tickets.validation_manager).
ValidationManagerStatut = Literal["en_attente", "valide", "rejete", "reflexion"]


class User(BaseModel):
    id: str
    nom: str
    initiales: str
    role: str  # rôle "principal" affiché par défaut (roles[0]) — conservé pour compat
    roles: list[str] = []  # RG1 : tous les rôles cumulés par ce compte


class Ticket(BaseModel):
    id: str
    titre: str
    priorite: Priorite
    statut: Statut
    projet: str
    dateCreation: str
    branche: str
    signalePar: str
    signaleParId: str
    assigneA: str
    assigneAId: str
    # Import .docx -> tickets (voir ext_tickets.py::import_tickets).
    origine: str = "manuel"  # "manuel" | "import"
    clientNom: Optional[str] = None  # client concerné (import "demande client")
    validationManager: Optional[str] = None  # en_attente | valide | rejete | reflexion
    validationManagerPar: Optional[str] = None  # nom du manager ayant statué
    validationManagerNote: Optional[str] = None  # note/motif de la décision définitive


class Attachment(BaseModel):
    nom: str
    url: str


class HistoryEntry(BaseModel):
    utilisateur: str
    action: str
    date: str


class TicketDetail(Ticket):
    environnement: str
    description: str
    resultatAttendu: str
    resultatObtenu: str
    etapesReproduction: list[str]
    piecesJointes: list[Attachment]
    historique: list[HistoryEntry]
    assistanceTicketId: Optional[str] = None  # RG21


class NewTicketRequest(BaseModel):
    """RG16 — création par un technicien (depuis le web-app), champs alignés sur l'extension dev."""

    titre: str
    priorite: Priorite
    description: str
    assistanceTicketId: Optional[str] = None  # RG21
    environnement: str = "Production"
    resultatAttendu: str = ""
    resultatObtenu: str = ""
    etapesReproduction: list[str] = []


class ActionRequest(BaseModel):
    action: TicketAction
    # Motif OBLIGATOIRE quand le dev traite un ticket importé que le manager a
    # rejeté ou mis en réflexion (voir ext_tickets.py::apply_action).
    motif: Optional[str] = None


class ImportPreviewResult(BaseModel):
    """Points extraits d'un .docx (aperçu avant création — rien n'est créé)."""

    points: list[str]


class ImportTicketsRequest(BaseModel):
    """Création des tickets à partir des points (édités) de l'aperçu."""

    concerneClient: bool
    clientId: Optional[str] = None  # requis si concerneClient
    devId: str  # développeur associé
    priorite: Priorite = "Moyenne"
    points: list[str]


class ManagerValidationRequest(BaseModel):
    decision: ValidationManagerDecision


class SimilarTicket(BaseModel):
    """Un ticket proche (recherche sémantique pgvector)."""

    code: str
    titre: str
    statut: str
    score: float  # 1 = identique, 0 = sans rapport
    # Note libre OPTIONNELLE : mémo de la décision, remonté au dev et au
    # technicien (historique + notification).
    motif: Optional[str] = None


class ValidationRequest(BaseModel):
    """RG20 — la seule action que le technicien peut effectuer, uniquement quand le ticket est "À tester"."""

    decision: ValidationDecision


class CommentRequest(BaseModel):
    texte: str


class GitLinkPayload(BaseModel):
    branche: Optional[str] = None
    commits: Optional[list[str]] = None


class CorrectionSubmission(BaseModel):
    resume: str
    branche: str
    commits: str
    fichiers: str
    tests: str
    resultatTests: ResultatTests
    commentaire: str
