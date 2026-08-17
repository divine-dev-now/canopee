"""
RG27 — chaque interaction avec l'agent IA (ticket concerné, type de requête,
horodatage) est historisée à des fins d'analyse, consultable par le manager.

RG24-26 restent simulées côté extension (voir la note dans
docs/REGLES_GESTION.md) : ce endpoint n'historise donc pas la qualité de la
réponse, seulement le fait qu'une interaction a eu lieu — c'est son objet
(RG27), indépendant du contenu simulé de la réponse.
"""

import time
from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from ..deps import require_role
from ..schemas.ai import AiInteraction, AiInteractionRequest
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(tags=["ai-interactions"])


@router.post("/ai-interactions", response_model=AiInteraction)
def log_ai_interaction(body: AiInteractionRequest, identity: Identity = Depends(require_role("developpeur"))) -> AiInteraction:
    if not supabase_enabled():
        entry = {
            "id": f"ai{int(time.time() * 1000)}",
            "ticketId": body.ticketId,
            "developpeurId": identity.id,
            "developpeurNom": identity.nom,
            "queryType": body.queryType,
            "message": body.message,
            "date": date.today().isoformat(),
        }
        store.ai_interactions.append(entry)
        return AiInteraction(**entry)

    sb = get_supabase()
    # `ticketId` (ex. "DEV-042") est le code affiché, pas l'uuid attendu par la FK — résolution nécessaire.
    ticket_rows = sb.table("dev_tickets").select("id").eq("code", body.ticketId).limit(1).execute().data
    if not ticket_rows:
        raise HTTPException(status_code=404, detail="Ticket introuvable.")
    row = (
        sb.table("ai_interactions")
        .insert({"dev_ticket_id": ticket_rows[0]["id"], "developpeur_id": identity.id, "query_type": body.queryType, "message": body.message})
        .execute()
        .data[0]
    )
    return AiInteraction(
        id=row["id"], ticketId=body.ticketId, developpeurId=identity.id, developpeurNom=identity.nom, queryType=body.queryType, message=body.message, date=str(row["created_at"])[:10]
    )


@router.get("/ai-interactions", response_model=list[AiInteraction])
def list_ai_interactions(identity: Identity = Depends(require_role("manager"))) -> list[AiInteraction]:
    if not supabase_enabled():
        return [AiInteraction(**e) for e in store.ai_interactions]

    sb = get_supabase()
    rows = sb.table("ai_interactions").select("*, dev_tickets(code), users(nom)").order("created_at", desc=True).execute().data
    return [
        AiInteraction(
            id=r["id"],
            ticketId=(r.get("dev_tickets") or {}).get("code", ""),
            developpeurId=r["developpeur_id"],
            developpeurNom=(r.get("users") or {}).get("nom", ""),
            queryType=r["query_type"],
            message=r["message"],
            date=str(r["created_at"])[:10],
        )
        for r in rows
    ]
