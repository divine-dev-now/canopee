import time
from datetime import date

from fastapi import APIRouter, Depends

from ..deps import get_current_identity, require_role
from ..schemas.web import DevFeedback, FeedbackRequest
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/dev-feedback", tags=["dev-feedback"])


@router.get("", response_model=list[DevFeedback])
def list_feedback(identity: Identity = Depends(get_current_identity)) -> list[DevFeedback]:
    if not supabase_enabled():
        return [DevFeedback(**f) for f in store.feedback]
    sb = get_supabase()
    rows = sb.table("dev_feedback").select("*, users(nom,initials)").order("created_at", desc=True).execute().data
    return [
        DevFeedback(
            id=r["id"],
            author=(r.get("users") or {}).get("nom", ""),
            initials=(r.get("users") or {}).get("initials", ""),
            date=str(r["created_at"])[:10],
            text=r["text"],
        )
        for r in rows
    ]


@router.post("", response_model=DevFeedback)
def post_feedback(body: FeedbackRequest, identity: Identity = Depends(require_role("developpeur"))) -> DevFeedback:
    if not supabase_enabled():
        entry = {
            "id": f"fb{int(time.time() * 1000)}",
            "author": identity.nom,
            "initials": identity.initials,
            "date": date.today().isoformat(),
            "text": body.text,
        }
        store.feedback.insert(0, entry)
        return DevFeedback(**entry)

    sb = get_supabase()
    row = sb.table("dev_feedback").insert({"author_id": identity.id, "text": body.text}).execute().data[0]
    return DevFeedback(id=row["id"], author=identity.nom, initials=identity.initials, date=str(row["created_at"])[:10], text=row["text"])
