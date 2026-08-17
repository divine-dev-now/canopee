"""
Agent IA (RG22-28) — endpoint UNIQUE par lequel l'extension VS Code pose ses
questions : POST /api/v1/ai/assistant.

Architecture : le modèle IA (peu importe le fournisseur) est appelé ICI,
côté backend — la clé API n'existe qu'en variable d'environnement serveur
(app/config.py), jamais dans l'extension. L'extension envoie simplement
{ticketId, message} et affiche la réponse.

Comportement :
- AI_API_KEY vide (défaut)  -> réponse SIMULÉE construite à partir du ticket
  (mêmes réponses pré-écrites que le prototype — l'extension marche telle quelle).
- AI_API_KEY renseignée     -> décommenter le bloc "vrai modèle" ci-dessous ;
  AI_BASE_URL/AI_MODEL permettent de choisir n'importe quel fournisseur
  compatible OpenAI (OpenAI, Mistral, Groq, OpenRouter, Ollama local...).

RG22 : réservé aux développeurs. RG23 : uniquement sur un ticket existant.
RG27 : chaque appel est historisé automatiquement ici (plus fiable que de
compter sur un second appel du client). RG28 : la réponse est une suggestion,
le prompt système le rappelle explicitement.
"""

import time
from datetime import date

from fastapi import APIRouter, Depends

from ..config import settings
from ..deps import require_role
from ..schemas.ai import AssistantAskRequest, AssistantReply
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(tags=["ai-assistant"])

# RG24-26/RG28 — cadrage envoyé au vrai modèle une fois branché. Gardé ici
# (et pas dans l'extension) pour pouvoir l'ajuster sans republier l'extension.
SYSTEM_PROMPT = (
    "Tu es l'assistant IA de Canopée, intégré à l'extension VS Code des développeurs. "
    "Tu aides à analyser des tickets de retour développeur : résumé du ticket, recherche de tickets "
    "similaires, suggestion de fichiers/modules concernés, stratégie de correction, idées de tests. "
    "Tes réponses sont des suggestions sans valeur décisionnelle : la responsabilité de la correction "
    "reste entièrement au développeur (RG28). Réponds en français, de façon concise et actionnable."
)


def _build_ticket_context(ticket: dict) -> str:
    """Contexte du ticket injecté dans le prompt (RG23 : l'agent ne parle que d'un ticket existant)."""
    etapes = "\n".join(f"  {i + 1}. {e}" for i, e in enumerate(ticket["etapesReproduction"])) or "  (non renseignées)"
    return (
        f"Ticket {ticket['id']} — {ticket['titre']}\n"
        f"Projet : {ticket['projet']} | Priorité : {ticket['priorite']} | Statut : {ticket['statut']}\n"
        f"Environnement : {ticket['environnement']}\n"
        f"Description : {ticket['description']}\n"
        f"Résultat attendu : {ticket['resultatAttendu'] or '(non renseigné)'}\n"
        f"Résultat obtenu : {ticket['resultatObtenu'] or '(non renseigné)'}\n"
        f"Étapes de reproduction :\n{etapes}"
    )


def _canned_reply(message: str, ticket: dict) -> str:
    """Réponses simulées — mêmes cas que le prototype (voir vscode-extension/src/ticketPanel/ticketPanelManager.ts)."""
    if message == "Analyser le ticket":
        return (
            f"Ticket analysé : « {ticket['titre']} ». Priorité {ticket['priorite']}, statut {ticket['statut']}. "
            "Voir l'onglet Description pour le contexte complet."
        )
    if message == "Résumer":
        return f"Résumé : {ticket['resultatObtenu'] or ticket['description']}"
    if message == "Expliquer l'erreur":
        return (
            f"Comportement observé : {ticket['resultatObtenu']}"
            if ticket["resultatObtenu"]
            else "Aucun résultat obtenu détaillé n'est renseigné pour ce ticket."
        )
    if message == "Rechercher fichiers concernés":
        return (
            "Consultez les pièces jointes et l'historique du ticket pour identifier les fichiers concernés — "
            "cette version simulée ne scanne pas encore le code source automatiquement."
        )
    if message == "Proposer une stratégie":
        return (
            f"Stratégie suggérée : reproduire les étapes décrites, comparer le résultat attendu "
            f"(« {ticket['resultatAttendu']} ») au résultat obtenu, puis isoler la première étape qui diverge."
        )
    if message == "Générer des tests":
        return "Tests suggérés : cas nominal, cas limite décrit dans la reproduction, et non-régression sur le comportement attendu."
    if message == "Analyser les modifications":
        return "Aucune modification locale détectée pour le moment sur la branche active."
    return (
        "Assistant IA simulé : aucun modèle réel n'est configuré (AI_API_KEY vide côté backend). "
        "Renseignez AI_API_KEY / AI_BASE_URL / AI_MODEL dans backend/.env et décommentez le bloc "
        "« vrai modèle » dans backend/app/routers/ai_assistant.py pour brancher le fournisseur de votre choix."
    )


@router.post("/ai/assistant", response_model=AssistantReply)
def ask_assistant(body: AssistantAskRequest, identity: Identity = Depends(require_role("developpeur"))) -> AssistantReply:
    # RG23 — l'agent ne peut être sollicité que sur un ticket existant (404 sinon).
    if supabase_enabled():
        # Lecture du ticket réel (dev_tickets) via les helpers de ext_tickets —
        # renvoie un dict aux mêmes clés camelCase que le store mock.
        from .ext_tickets import _find_ticket_row, _full_detail

        sb = get_supabase()
        ticket = _full_detail(sb, _find_ticket_row(sb, body.ticketId))
    else:
        ticket = store.find_ext_ticket(body.ticketId)

    # RG27 — historisation systématique, faite ici côté serveur pour ne
    # jamais dépendre du bon vouloir du client.
    store.ai_interactions.append(
        {
            "id": f"ai{int(time.time() * 1000)}",
            "ticketId": body.ticketId,
            "developpeurId": identity.id,
            "developpeurNom": identity.nom,
            "queryType": body.message,
            "message": body.message,
            "date": date.today().isoformat(),
        }
    )

    # ------------------------------------------------------------------
    # VRAI MODÈLE — à décommenter une fois AI_API_KEY renseignée.
    #
    # Option A (recommandée) : n'importe quel fournisseur compatible OpenAI
    # (OpenAI, Mistral, Groq, OpenRouter, Ollama local...). Ajouter
    # `openai` à requirements.txt puis :
    #
    # if settings.ai_api_key:
    #     from openai import OpenAI
    #     client = OpenAI(api_key=settings.ai_api_key, base_url=settings.ai_base_url)
    #     completion = client.chat.completions.create(
    #         model=settings.ai_model,
    #         messages=[
    #             {"role": "system", "content": SYSTEM_PROMPT},
    #             {"role": "user", "content": f"{_build_ticket_context(ticket)}\n\nDemande du développeur : {body.message}"},
    #         ],
    #         max_tokens=600,
    #     )
    #     return AssistantReply(reply=completion.choices[0].message.content or "")
    #
    # Option B : Anthropic (Claude). Ajouter `anthropic` à requirements.txt puis :
    #
    # if settings.ai_api_key:
    #     import anthropic
    #     client = anthropic.Anthropic(api_key=settings.ai_api_key)
    #     response = client.messages.create(
    #         model=settings.ai_model,  # ex. "claude-sonnet-5"
    #         system=SYSTEM_PROMPT,
    #         max_tokens=600,
    #         messages=[{"role": "user", "content": f"{_build_ticket_context(ticket)}\n\nDemande du développeur : {body.message}"}],
    #     )
    #     return AssistantReply(reply=response.content[0].text)
    # ------------------------------------------------------------------

    # Mode simulé (défaut) — l'extension fonctionne sans aucune clé configurée.
    return AssistantReply(reply=_canned_reply(body.message, ticket))
