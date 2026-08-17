"""
Notifications applicatives, par rôle ou par utilisateur.

`create_notification` est appelé depuis les routers au fil des événements du
workflow (rapport soumis, rapport validé, ticket assigné, mission démarrée…).
C'est du best-effort : si la table n'existe pas encore (voir
docs/database/notifications.sql) ou si Supabase est indisponible, on n'échoue
JAMAIS l'action métier en cours — on log simplement.

Pas de diffusion temps réel dédiée ici : comme une notification est toujours
créée PENDANT une requête de mutation, le middleware `broadcast_mutations`
(main.py) émet déjà un événement « invalidate » à la fin de la requête, et le
frontend refetch alors ses notifications. Une seule source de vérité.
"""

from typing import Optional

from .supabase_client import get_supabase, supabase_enabled

# Correspondance rôle interne (minuscule) — l'enum app_role côté DB.
Role = str


def create_notification(
    *,
    type: str,
    title: str,
    body: str,
    recipient_id: Optional[str] = None,
    recipient_role: Optional[Role] = None,
    mission_id: Optional[str] = None,
) -> None:
    if not supabase_enabled():
        return
    if not recipient_id and not recipient_role:
        return
    try:
        get_supabase().table("notifications").insert(
            {
                "recipient_id": recipient_id,
                "recipient_role": recipient_role,
                "type": type,
                "title": title,
                "body": body,
                "mission_id": mission_id,
            }
        ).execute()
    except Exception as exc:  # noqa: BLE001 — ne jamais casser l'action métier
        print(f"[notifications] création ignorée ({exc}). La table existe-t-elle ? Voir docs/database/notifications.sql")
