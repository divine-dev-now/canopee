"""RG27 — historisation des interactions avec l'agent IA (implémenté côté extension en réponses simulées, voir vscode-extension/src/ticketPanel/ticketPanelManager.ts::cannedAiReply)."""

from pydantic import BaseModel


class AiInteractionRequest(BaseModel):
    ticketId: str
    queryType: str  # ex. "Analyser le ticket", "Résumer", ou le message libre tapé par le développeur
    message: str


class AiInteraction(BaseModel):
    id: str
    ticketId: str
    developpeurId: str
    developpeurNom: str
    queryType: str
    message: str
    date: str


class AssistantAskRequest(BaseModel):
    """Question posée à l'agent IA depuis l'extension (RG22/23) — le modèle est appelé côté backend, jamais côté client."""

    ticketId: str
    message: str


class AssistantReply(BaseModel):
    reply: str
