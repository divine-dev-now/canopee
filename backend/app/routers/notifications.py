"""
Notifications de l'utilisateur connecté (par son id OU son/ses rôle(s)).
Lecture ouverte à tout utilisateur authentifié ; chacun ne voit QUE les siennes.
"""

from fastapi import APIRouter, Depends, HTTPException

from ..deps import get_current_identity
from ..store import Identity
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _row_to_notif(row: dict) -> dict:
    return {
        "id": row["id"],
        "type": row["type"],
        "title": row["title"],
        "body": row["body"],
        "missionId": row.get("mission_id"),
        "read": row["read"],
        "createdAt": str(row["created_at"]),
    }


@router.get("")
def list_notifications(identity: Identity = Depends(get_current_identity)) -> list[dict]:
    """Notifications adressées à ce compte (recipient_id) OU à l'un de ses rôles (recipient_role)."""
    if not supabase_enabled():
        return []
    sb = get_supabase()
    roles = ",".join(identity.roles)
    try:
        rows = (
            sb.table("notifications")
            .select("*")
            .or_(f"recipient_id.eq.{identity.id},recipient_role.in.({roles})")
            .order("created_at", desc=True)
            .limit(50)
            .execute()
            .data
        )
    except Exception:  # noqa: BLE001 — table absente : dégrade en liste vide
        return []
    return [_row_to_notif(r) for r in rows]


@router.patch("/{notif_id}/read")
def mark_read(notif_id: str, identity: Identity = Depends(get_current_identity)) -> dict:
    if not supabase_enabled():
        return {"ok": True}
    sb = get_supabase()
    rows = sb.table("notifications").update({"read": True}).eq("id", notif_id).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Notification introuvable.")
    return {"ok": True}


@router.post("/read-all")
def mark_all_read(identity: Identity = Depends(get_current_identity)) -> dict:
    if not supabase_enabled():
        return {"ok": True}
    sb = get_supabase()
    roles = ",".join(identity.roles)
    # On ne marque comme lues que CELLES de l'utilisateur (par id ou par rôle).
    sb.table("notifications").update({"read": True}).or_(
        f"recipient_id.eq.{identity.id},recipient_role.in.({roles})"
    ).eq("read", False).execute()
    return {"ok": True}
