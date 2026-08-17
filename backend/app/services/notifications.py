"""
Envoi du lien d'évaluation (RG13) au client, en dehors du simple "copier-
coller" manuel côté manager.

- Email : RÉEL via Resend (https://resend.com) si RESEND_API_KEY est
  configurée (voir app/config.py) — sinon simulé (juste un log serveur),
  même principe que l'agent IA (app/routers/ai_assistant.py) : l'app
  fonctionne sans clé, et bascule sur le vrai envoi dès qu'une clé est
  fournie, sans rien changer côté frontend.
- WhatsApp : PAS géré ici. Il n'existe aucune API qui envoie "depuis" un
  numéro WhatsApp personnel sans que ce numéro soit enregistré comme numéro
  WhatsApp Business (processus Meta, payant, avec templates à valider) — ce
  n'est pas raisonnable à brancher automatiquement pour ce projet. La
  solution retenue (voir web-app/src/api/missions.ts::buildWhatsappEvaluationUrl)
  ouvre un lien wa.me : le message part réellement, mais depuis le compte
  WhatsApp du manager connecté sur son navigateur/téléphone — c'est lui qui
  clique "Envoyer" dans WhatsApp, exactement comme s'il l'avait tapé à la main.
"""

import httpx

from ..config import settings


def send_evaluation_email(to_email: str, client_nom: str, mission_titre: str, url: str) -> bool:
    """Renvoie True si un envoi réel a eu lieu (Resend configuré), False si simulé (log serveur uniquement)."""
    if not settings.resend_api_key:
        print(f"[notifications] (simulé, RESEND_API_KEY absente) email évaluation -> {to_email} : {url}")
        return False

    response = httpx.post(
        "https://api.resend.com/emails",
        headers={"Authorization": f"Bearer {settings.resend_api_key}"},
        json={
            "from": settings.resend_from_email,
            "to": [to_email],
            "subject": f"Votre avis sur notre intervention — {mission_titre}",
            "html": (
                f"<p>Bonjour {client_nom},</p>"
                f"<p>Merci de prendre un instant pour évaluer notre intervention « {mission_titre} ».</p>"
                f'<p><a href="{url}">Donner mon avis</a></p>'
                "<p>Ce lien est à usage unique.</p>"
                "<p>— L'équipe Canopée</p>"
            ),
        },
        timeout=10,
    )
    response.raise_for_status()
    return True
