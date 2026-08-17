"""
Nouveau module — tickets d'assistance créés par des clients (hôtels,
restaurants), indépendant du ticket de retour développeur (RG16-21) et du
lien d'évaluation de satisfaction (RG13-15).

Deux façons de créer un ticket, sur le MÊME endpoint :
- lien public direct (`/assistance` côté web-app) — aucune authentification ;
- API sécurisée pour un logiciel de gestion hôtel/restaurant tiers — en-tête
  `X-Api-Key` (clé globale, voir app/config.py::assistance_api_key). Le
  logiciel appelant transmet lui-même établissement/demandeur (RG — pas de
  gestion de clé par établissement dans cette version, cf. décision globale).

Double mode (voir supabase_client.py) : table `assistance_tickets`
(docs/database/schema.sql) — le "code" affiché ("AST-105") est une colonne
distincte de l'uuid primaire, même principe que dev_tickets.code.

TODO (périmètre futur, voir docs/REGLES_GESTION.md) : fournir un numéro de
ticket + lien sécurisé à jeton unique par email pour que le client suive
l'état de sa demande sans authentification complète.
"""

from datetime import date

from fastapi import APIRouter, Depends, Header, HTTPException

from ..config import settings
from ..deps import get_current_identity, require_role
from ..schemas.web import (
    AssistanceStats,
    AssistanceStatusUpdate,
    AssistanceTicket,
    NewAssistanceTicketInput,
    ReassignRequest,
)
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(tags=["assistance-tickets"])


def _row_to_ticket(row: dict, assigne_nom: str | None) -> dict:
    return {
        # Le schéma déployé n'a pas de colonne `code` : l'identifiant public du
        # ticket est donc l'uuid primaire (au lieu d'un "AST-105" lisible).
        "id": row["id" ],
        "dateCreation": str(row["date_creation"])[:10],
        "etablissement": row["etablissement"],
        "demandeurNom": row["demandeur_nom"],
        "demandeurPrenom": row["demandeur_prenom"],
        "demandeurFonction": row["demandeur_fonction"],
        "description": row["description"],
        "statut": row["statut"],
        "priorite": row["priorite"],
        "assigneA": assigne_nom,
        "assigneAId": row.get("assigne_a_id"),
        "source": row["source"],
        "dateAttribution": str(row["date_attribution"])[:10] if row.get("date_attribution") else None,
        "dateResolution": str(row["date_resolution"])[:10] if row.get("date_resolution") else None,
    }


def _find_row(sb, ticket_id: str) -> dict:
    rows = sb.table("assistance_tickets").select("*").eq("id", ticket_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Ticket d'assistance introuvable.")
    return rows[0]


def _person_name(sb, person_id: str | None) -> str | None:
    if not person_id:
        return None
    rows = sb.table("users").select("nom").eq("id", person_id).limit(1).execute().data
    return rows[0]["nom"] if rows else None


@router.post("/assistance-tickets", response_model=dict)
def create_assistance_ticket(body: NewAssistanceTicketInput, x_api_key: str | None = Header(default=None)) -> dict:
    # Pas d'auth utilisateur ici (client final, RG : pas d'authentification
    # requise) — seule la présence d'une clé API valide change la `source`
    # tracée sur le ticket, pour la traçabilité côté manager.
    source = "lien_direct"
    if x_api_key is not None:
        if x_api_key != settings.assistance_api_key:
            raise HTTPException(status_code=401, detail="Clé API invalide.")
        source = "api_integree"

    if not supabase_enabled():
        ticket_id = f"AST-{100 + len(store.assistance_tickets)}"
        ticket = {
            "id": ticket_id,
            "dateCreation": date.today().isoformat(),
            "etablissement": body.etablissement,
            "demandeurNom": body.demandeurNom,
            "demandeurPrenom": body.demandeurPrenom,
            "demandeurFonction": body.demandeurFonction,
            "description": body.description,
            "statut": "Nouveau",
            "priorite": "Moyenne",  # fixée ensuite par le technicien à la prise en charge
            "assigneA": None,
            "assigneAId": None,
            "source": source,
            "dateAttribution": None,
            "dateResolution": None,
        }
        store.assistance_tickets[ticket_id] = ticket
        return {"id": ticket_id}

    sb = get_supabase()
    # Pas de colonne `code` dans le schéma déployé — on renvoie l'uuid généré.
    row = (
        sb.table("assistance_tickets")
        .insert(
            {
                "etablissement": body.etablissement,
                "demandeur_nom": body.demandeurNom,
                "demandeur_prenom": body.demandeurPrenom,
                "demandeur_fonction": body.demandeurFonction,
                "description": body.description,
                "statut": "Nouveau",
                "priorite": "Moyenne",
                "source": source,
            }
        )
        .execute()
        .data[0]
    )
    return {"id": row["id"]}


@router.get("/assistance-tickets", response_model=list[AssistanceTicket])
def list_assistance_tickets(identity: Identity = Depends(require_role("technicien", "manager"))) -> list[AssistanceTicket]:
    if not supabase_enabled():
        return [AssistanceTicket(**t) for t in store.assistance_tickets.values()]

    sb = get_supabase()
    rows = sb.table("assistance_tickets").select("*").order("date_creation", desc=True).execute().data
    names = {}
    ids = [r["assigne_a_id"] for r in rows if r.get("assigne_a_id")]
    if ids:
        names = {p["id"]: p["nom"] for p in sb.table("users").select("id,nom").in_("id", list(set(ids))).execute().data}
    return [AssistanceTicket(**_row_to_ticket(r, names.get(r.get("assigne_a_id")))) for r in rows]


@router.post("/assistance-tickets/{ticket_id}/assign", response_model=AssistanceTicket)
def assign_assistance_ticket(ticket_id: str, identity: Identity = Depends(require_role("technicien"))) -> AssistanceTicket:
    """Un technicien "prend en charge" un ticket — le verrouille (RG : un seul technicien à la fois)."""
    if not supabase_enabled():
        ticket = store.find_assistance_ticket(ticket_id)
        if ticket["assigneAId"] and ticket["assigneAId"] != identity.id:
            raise HTTPException(status_code=409, detail=f"Déjà pris en charge par {ticket['assigneA']}.")
        ticket["assigneA"] = identity.nom
        ticket["assigneAId"] = identity.id
        ticket["statut"] = "Assigné"
        ticket["dateAttribution"] = date.today().isoformat()
        return AssistanceTicket(**ticket)

    sb = get_supabase()
    row = _find_row(sb, ticket_id)
    if row.get("assigne_a_id") and row["assigne_a_id"] != identity.id:
        current_nom = _person_name(sb, row["assigne_a_id"])
        raise HTTPException(status_code=409, detail=f"Déjà pris en charge par {current_nom}.")
    updated = (
        sb.table("assistance_tickets")
        .update({"assigne_a_id": identity.id, "statut": "Assigné", "date_attribution": date.today().isoformat()})
        .eq("id", row["id"])
        .execute()
        .data[0]
    )
    return AssistanceTicket(**_row_to_ticket(updated, identity.nom))


@router.patch("/assistance-tickets/{ticket_id}/reassign", response_model=AssistanceTicket)
def reassign_assistance_ticket(ticket_id: str, body: ReassignRequest, identity: Identity = Depends(get_current_identity)) -> AssistanceTicket:
    """Le technicien titulaire (compétences insuffisantes) ou le manager peut réaffecter à un autre technicien."""
    if not supabase_enabled():
        ticket = store.find_assistance_ticket(ticket_id)
        is_owner = ticket["assigneAId"] == identity.id
        if not is_owner and "manager" not in identity.roles:
            raise HTTPException(status_code=403, detail="Seul le technicien titulaire ou un manager peut réaffecter ce ticket.")
        new_tech = store.find_person(body.technicienId)
        if not new_tech or "technicien" not in new_tech.roles:
            raise HTTPException(status_code=404, detail="Technicien introuvable.")
        ticket["assigneA"] = new_tech.nom
        ticket["assigneAId"] = new_tech.id
        ticket["statut"] = "Assigné"
        return AssistanceTicket(**ticket)

    sb = get_supabase()
    row = _find_row(sb, ticket_id)
    is_owner = row.get("assigne_a_id") == identity.id
    if not is_owner and "manager" not in identity.roles:
        raise HTTPException(status_code=403, detail="Seul le technicien titulaire ou un manager peut réaffecter ce ticket.")
    new_tech_roles = [r["role"] for r in sb.table("person_roles").select("role").eq("person_id", body.technicienId).execute().data]
    if "technicien" not in new_tech_roles:
        raise HTTPException(status_code=404, detail="Technicien introuvable.")
    updated = sb.table("assistance_tickets").update({"assigne_a_id": body.technicienId, "statut": "Assigné"}).eq("id", row["id"]).execute().data[0]
    return AssistanceTicket(**_row_to_ticket(updated, _person_name(sb, body.technicienId)))


@router.patch("/assistance-tickets/{ticket_id}/status", response_model=AssistanceTicket)
def update_assistance_status(ticket_id: str, body: AssistanceStatusUpdate, identity: Identity = Depends(require_role("technicien"))) -> AssistanceTicket:
    if not supabase_enabled():
        ticket = store.find_assistance_ticket(ticket_id)
        if ticket["assigneAId"] != identity.id:
            raise HTTPException(status_code=403, detail="Ce ticket ne vous est pas assigné.")
        ticket["statut"] = body.statut
        if body.statut == "Résolu":
            ticket["dateResolution"] = date.today().isoformat()
        return AssistanceTicket(**ticket)

    sb = get_supabase()
    row = _find_row(sb, ticket_id)
    if row.get("assigne_a_id") != identity.id:
        raise HTTPException(status_code=403, detail="Ce ticket ne vous est pas assigné.")
    patch = {"statut": body.statut}
    if body.statut == "Résolu":
        patch["date_resolution"] = date.today().isoformat()
    updated = sb.table("assistance_tickets").update(patch).eq("id", row["id"]).execute().data[0]
    return AssistanceTicket(**_row_to_ticket(updated, identity.nom))


@router.get("/dashboard/assistance-stats", response_model=AssistanceStats)
def assistance_stats(identity: Identity = Depends(require_role("manager"))) -> AssistanceStats:
    """RG — alimente les indicateurs manager à partir des tickets d'assistance."""
    if not supabase_enabled():
        tickets = list(store.assistance_tickets.values())
    else:
        sb = get_supabase()
        rows = sb.table("assistance_tickets").select("*").execute().data
        names = {}
        ids = [r["assigne_a_id"] for r in rows if r.get("assigne_a_id")]
        if ids:
            names = {p["id"]: p["nom"] for p in sb.table("users").select("id,nom").in_("id", list(set(ids))).execute().data}
        tickets = [_row_to_ticket(r, names.get(r.get("assigne_a_id"))) for r in rows]

    total = len(tickets)
    non_attribues = sum(1 for t in tickets if t["statut"] == "Nouveau")
    en_cours = sum(1 for t in tickets if t["statut"] in ("Assigné", "En cours"))
    resolus = sum(1 for t in tickets if t["statut"] == "Résolu")

    par_technicien: dict[str, int] = {}
    for t in tickets:
        if t["assigneA"]:
            par_technicien[t["assigneA"]] = par_technicien.get(t["assigneA"], 0) + 1

    def _hours_between(d1: str, d2: str) -> float:
        return (date.fromisoformat(d2[:10]) - date.fromisoformat(d1[:10])).days * 24.0

    prise_en_charge_delays = [_hours_between(t["dateCreation"], t["dateAttribution"]) for t in tickets if t.get("dateAttribution")]
    resolution_delays = [_hours_between(t["dateCreation"], t["dateResolution"]) for t in tickets if t.get("dateResolution")]

    return AssistanceStats(
        total=total,
        nonAttribues=non_attribues,
        enCours=en_cours,
        resolus=resolus,
        parTechnicien=par_technicien,
        tempsMoyenPriseEnCharge=round(sum(prise_en_charge_delays) / len(prise_en_charge_delays), 1) if prise_en_charge_delays else 0.0,
        tempsMoyenResolution=round(sum(resolution_delays) / len(resolution_delays), 1) if resolution_delays else 0.0,
    )
