from fastapi import APIRouter, Depends

from ..deps import require_role
from ..schemas.web import OrgSettings, OrgSettingsPatch
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/organization/settings", tags=["settings"])

# `organization_settings` (docs/database/schema.sql) n'a qu'une seule ligne (id=true).
_ROW_ID = True


def _row_to_settings(row: dict) -> OrgSettings:
    return OrgSettings(
        orgName=row["org_name"], timezone=row["timezone"], notifEmail=row["notif_email"], notifTickets=row["notif_tickets"], whatsappNumber=row.get("whatsapp_number") or ""
    )


@router.get("", response_model=OrgSettings)
def get_settings(identity: Identity = Depends(require_role("manager"))) -> OrgSettings:
    if not supabase_enabled():
        return OrgSettings(**store.settings)
    sb = get_supabase()
    row = sb.table("organization_settings").select("*").eq("id", _ROW_ID).limit(1).execute().data[0]
    return _row_to_settings(row)


@router.patch("", response_model=OrgSettings)
def update_settings(body: OrgSettingsPatch, identity: Identity = Depends(require_role("manager"))) -> OrgSettings:
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if not supabase_enabled():
        store.settings.update(patch)
        return OrgSettings(**store.settings)

    sb = get_supabase()
    db_patch = {
        "orgName": "org_name",
        "timezone": "timezone",
        "notifEmail": "notif_email",
        "notifTickets": "notif_tickets",
        "whatsappNumber": "whatsapp_number",
    }
    db_row_patch = {db_patch[k]: v for k, v in patch.items() if k in db_patch}
    row = sb.table("organization_settings").update(db_row_patch).eq("id", _ROW_ID).execute().data[0]
    return _row_to_settings(row)
