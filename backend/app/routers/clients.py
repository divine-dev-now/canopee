import time

from fastapi import APIRouter, Depends, HTTPException

from ..deps import get_current_identity, require_permission
from ..schemas.web import Client, NewClientInput
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/clients", tags=["clients"])


@router.get("", response_model=list[Client])
def list_clients(identity: Identity = Depends(get_current_identity)) -> list[Client]:
    if not supabase_enabled():
        return [Client(**c) for c in store.clients]

    sb = get_supabase()
    rows = sb.table("clients").select("*").order("created_at", desc=True).execute().data
    # `missions` (nombre de missions du client) n'est pas stocké — calculé ici
    # par un COUNT applicatif plutôt qu'une colonne dénormalisée (voir schema.sql).
    mission_rows = sb.table("missions").select("client_id").execute().data
    counts: dict[str, int] = {}
    for m in mission_rows:
        counts[m["client_id"]] = counts.get(m["client_id"], 0) + 1
    return [
        Client(id=r["id"], nom=r["nom"], contact=r["contact"], email=r["email"], tel=r["tel"], missions=counts.get(r["id"], 0), statut=r["statut"])
        for r in rows
    ]


@router.post("", response_model=Client)
def create_client(body: NewClientInput, identity: Identity = Depends(require_permission("clients.gerer"))) -> Client:
    if not supabase_enabled():
        client = {
            "id": f"c{int(time.time() * 1000)}",
            "nom": body.nom,
            "contact": body.contact,
            "email": body.email,
            "tel": body.tel,
            "missions": 0,
            "statut": "Actif",
        }
        store.clients.insert(0, client)
        return Client(**client)

    sb = get_supabase()
    row = sb.table("clients").insert({"nom": body.nom, "contact": body.contact, "email": body.email, "tel": body.tel}).execute().data[0]
    return Client(id=row["id"], nom=row["nom"], contact=row["contact"], email=row["email"], tel=row["tel"], missions=0, statut=row["statut"])


@router.patch("/{client_id}", response_model=Client)
def update_client(client_id: str, body: NewClientInput, identity: Identity = Depends(require_permission("clients.gerer"))) -> Client:
    """Édition d'une fiche client (société, contact, email, téléphone)."""
    if not supabase_enabled():
        for c in store.clients:
            if c["id"] == client_id:
                c.update({"nom": body.nom, "contact": body.contact, "email": body.email, "tel": body.tel})
                return Client(**c)
        raise HTTPException(status_code=404, detail="Client introuvable")

    sb = get_supabase()
    rows = (
        sb.table("clients")
        .update({"nom": body.nom, "contact": body.contact, "email": body.email, "tel": body.tel})
        .eq("id", client_id)
        .execute()
        .data
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Client introuvable")
    r = rows[0]
    linked = sb.table("missions").select("id", count="exact").eq("client_id", client_id).execute().count or 0
    return Client(id=r["id"], nom=r["nom"], contact=r["contact"], email=r["email"], tel=r["tel"], missions=linked, statut=r["statut"])


@router.delete("/{client_id}", status_code=204)
def delete_client(client_id: str, identity: Identity = Depends(require_permission("clients.gerer"))) -> None:
    """Supprime un client — refusé s'il a encore des missions (intégrité référentielle)."""
    if not supabase_enabled():
        store.clients = [c for c in store.clients if c["id"] != client_id]
        return None

    sb = get_supabase()
    linked = sb.table("missions").select("id", count="exact").eq("client_id", client_id).execute().count or 0
    if linked:
        raise HTTPException(status_code=409, detail=f"Ce client a {linked} mission(s) : supprimez-les ou réaffectez-les d'abord.")
    sb.table("clients").delete().eq("id", client_id).execute()
    return None
