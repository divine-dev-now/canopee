"""
Ticket de retour développeur (RG16-21) — la ressource fusionnée. Deux
routeurs séparés ici :

- `me_router` : uniquement `/me` au format extension (`User`), monté SEULEMENT
  sous /api/v1 dans main.py — le web-app a son propre `/me` (`AuthUser`) dans
  web_auth.py, les deux ne doivent pas se chevaucher.
- `tickets_router` : tout ce qui concerne `/tickets...`, monté à la fois sous
  /api/v1 (extension, vscode-extension/API.md) et /api (web-app,
  web-app/src/api/tickets.ts) — même store, même contrat pour les deux.

Double mode (voir supabase_client.py) : les tables `dev_tickets` +
`dev_ticket_history` + `dev_ticket_attachments` (docs/database/schema.sql)
remplacent `store.ext_tickets` quand Supabase est configuré. Le "code"
affiché ("DEV-042", utilisé comme identifiant dans toutes les URLs) est une
colonne distincte de l'uuid primaire — voir `_find_ticket_row`.
"""

import io
import re
from datetime import date as date_cls

from fastapi import APIRouter, Depends, HTTPException, UploadFile

from ..data.seed import DEVS
from ..deps import get_current_identity, require_role
from ..notifications import create_notification
from ..schemas.ext import (
    ActionRequest,
    CommentRequest,
    CorrectionSubmission,
    GitLinkPayload,
    HistoryEntry,
    ImportPreviewResult,
    ImportTicketsRequest,
    ManagerValidationRequest,
    NewTicketRequest,
    SimilarTicket,
    Ticket,
    TicketDetail,
    User,
    ValidationRequest,
)
from ..services.embeddings import embed_text, embeddings_enabled, ticket_text, ticket_text_from_row
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled


def _store_embedding(sb, dev_ticket_uuid: str, text: str) -> None:
    """Calcule et stocke l'embedding d'un ticket (best-effort — jamais bloquant)."""
    if not embeddings_enabled():
        return
    vec = embed_text(text)
    if not vec:
        return
    try:
        sb.table("dev_tickets").update({"embedding": vec}).eq("id", dev_ticket_uuid).execute()
    except Exception:  # noqa: BLE001 — colonne embedding absente (SQL non appliqué) : sans gravité
        pass

# Colonnes ajoutées par docs/database/dev_ticket_import.sql (import .docx).
_IMPORT_COLS = ("origine", "client_id", "validation_manager", "validation_manager_par", "validation_manager_note")
# Libellés des décisions de validation MANAGER (code stocké -> texte/historique).
_VM_STATUT = {"valider": "valide", "rejeter": "rejete", "reflexion": "reflexion"}
_VM_LABEL = {
    "valide": "a validé la demande client",
    "rejete": "a rejeté la demande client",
    "reflexion": "a mis la demande client en réflexion",
}

me_router = APIRouter(tags=["extension"])
tickets_router = APIRouter(tags=["dev-tickets"])

# RG19 : transition autorisée par action développeur (analyser/corriger).
# "info" ne change pas le statut — juste une trace dans l'historique.
ACTION_STATUT: dict[str, str] = {
    "analyser": "En analyse",
    "corriger": "En correction",
}
ACTION_LABEL: dict[str, str] = {
    "analyser": "a commencé l'analyse",
    "corriger": "a commencé la correction",
    "info": "a demandé des informations complémentaires",
}
# Statut de départ requis pour que l'action soit valide (RG19 : une étape à la fois).
ACTION_REQUIRES: dict[str, str] = {
    "analyser": "Signalé",
    "corriger": "En analyse",
}


def _today() -> str:
    return date_cls.today().isoformat()


# -----------------------------------------------------------------------------
# Helpers Supabase — regroupent les jointures manuelles (noms, historique,
# pièces jointes) utilisées par presque tous les endpoints ci-dessous.
# -----------------------------------------------------------------------------


def _people_names(sb, ids: list[str]) -> dict[str, str]:
    unique_ids = [i for i in {i for i in ids if i}]
    if not unique_ids:
        return {}
    rows = sb.table("users").select("id,nom").in_("id", unique_ids).execute().data
    return {r["id"]: r["nom"] for r in rows}


def _history_for(sb, dev_ticket_id: str) -> list[dict]:
    rows = sb.table("dev_ticket_history").select("utilisateur,action,created_at").eq("dev_ticket_id", dev_ticket_id).order("created_at").execute().data
    return [{"utilisateur": r["utilisateur"], "action": r["action"], "date": str(r["created_at"])[:10]} for r in rows]


def _attachments_for(sb, dev_ticket_id: str) -> list[dict]:
    rows = sb.table("dev_ticket_attachments").select("nom,url").eq("dev_ticket_id", dev_ticket_id).execute().data
    return [{"nom": r["nom"], "url": r["url"]} for r in rows]


def _add_history(sb, dev_ticket_id: str, utilisateur_id: str, utilisateur: str, action: str) -> None:
    sb.table("dev_ticket_history").insert(
        {"dev_ticket_id": dev_ticket_id, "utilisateur_id": utilisateur_id, "utilisateur": utilisateur, "action": action}
    ).execute()


def _find_ticket_row(sb, code: str) -> dict:
    rows = sb.table("dev_tickets").select("*").eq("code", code).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail=f"Ticket {code} introuvable.")
    return rows[0]


def _client_names(sb, ids: list[str]) -> dict[str, str]:
    unique_ids = [i for i in {i for i in ids if i}]
    if not unique_ids:
        return {}
    rows = sb.table("clients").select("id,nom").in_("id", unique_ids).execute().data
    return {r["id"]: r["nom"] for r in rows}


def _derive_title(text: str) -> str:
    """Titre court dérivé du point (souvent une description brute) : 1re phrase, ~70 car."""
    clean = " ".join((text or "").split())
    if not clean:
        return "Point importé"
    first = re.split(r"(?<=[.!?])\s", clean)[0]
    candidate = first if len(first) <= 80 else clean
    return candidate if len(candidate) <= 80 else candidate[:77].rstrip() + "…"


def _parse_docx_points(data: bytes) -> list[str]:
    """Extrait les points d'un .docx : items de liste (numéros/puces) + lignes de tableau."""
    from docx import Document  # import local : dépendance optionnelle (python-docx)

    doc = Document(io.BytesIO(data))
    marker = re.compile(r"^\s*(\d+[.)]|[-•*–—])\s+")
    points: list[str] = []
    for p in doc.paragraphs:
        text = (p.text or "").strip()
        if not text:
            continue
        style = (p.style.name if p.style else "") or ""
        is_list = "list" in style.lower() or bool(marker.match(text))
        if is_list:
            points.append(marker.sub("", text).strip())
    for table in doc.tables:
        for tr in table.rows:
            cells = [c.text.strip() for c in tr.cells if c.text.strip()]
            if cells:
                points.append(" — ".join(dict.fromkeys(cells)))  # dédoublonne les cellules fusionnées
    # Repli : si aucun item de liste détecté, on prend tous les paragraphes non vides.
    if not points:
        points = [(p.text or "").strip() for p in doc.paragraphs if (p.text or "").strip()]
    return points


def _is_missing_col(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "pgrst204" in msg or "schema cache" in msg or "could not find" in msg or "does not exist" in msg


def _insert_ticket(sb, payload: dict) -> dict:
    """Insert résilient : réessaie sans les colonnes d'import si la migration n'est pas appliquée."""
    try:
        return sb.table("dev_tickets").insert(payload).execute().data[0]
    except Exception as exc:  # noqa: BLE001
        if _is_missing_col(exc):
            base = {k: v for k, v in payload.items() if k not in _IMPORT_COLS}
            return sb.table("dev_tickets").insert(base).execute().data[0]
        raise


def _row_to_ticket_full(row: dict, names: dict[str, str], historique: list[dict], pieces: list[dict], client_nom: str | None = None) -> dict:
    return {
        "id": row["code"],
        "titre": row["titre"],
        "priorite": row["priorite"],
        "statut": row["statut"],
        "projet": row["projet"],
        "dateCreation": str(row["date_creation"])[:10],
        "branche": row["branche"] or "",
        "signalePar": names.get(row["signale_par_id"], ""),
        "signaleParId": row["signale_par_id"],
        "assigneA": names.get(row["assigne_a_id"], ""),
        "assigneAId": row["assigne_a_id"],
        "environnement": row["environnement"],
        "description": row["description"],
        "resultatAttendu": row["resultat_attendu"],
        "resultatObtenu": row["resultat_obtenu"],
        "etapesReproduction": row.get("etapes_reproduction") or [],
        "piecesJointes": pieces,
        "assistanceTicketId": row.get("assistance_ticket_id"),
        "historique": historique,
        "origine": row.get("origine") or "manuel",
        "clientNom": client_nom,
        "validationManager": row.get("validation_manager"),
        "validationManagerPar": row.get("validation_manager_par"),
        "validationManagerNote": row.get("validation_manager_note"),
    }


def _full_detail(sb, row: dict) -> dict:
    names = _people_names(sb, [row["signale_par_id"], row["assigne_a_id"]])
    historique = _history_for(sb, row["id"])
    pieces = _attachments_for(sb, row["id"])
    client_nom = _client_names(sb, [row.get("client_id")]).get(row.get("client_id")) if row.get("client_id") else None
    return _row_to_ticket_full(row, names, historique, pieces, client_nom)


@me_router.get("/me", response_model=User)
def me(identity: Identity = Depends(get_current_identity)) -> User:
    # roles[0] sert de rôle "principal" pour compat avec les clients qui ne lisent que `role`.
    return User(id=identity.id, nom=identity.nom, initiales=identity.initials, role=identity.roles[0], roles=identity.roles)


@tickets_router.get("/tickets", response_model=list[TicketDetail])
def list_tickets(
    statut: str | None = None,
    priorite: str | None = None,
    q: str | None = None,
    since: str | None = None,
    identity: Identity = Depends(get_current_identity),
) -> list[TicketDetail]:
    # On renvoie le ticket COMPLET (avec historique) : le web-app affiche le
    # détail directement à partir de cette liste (la modale de détail lit
    # `ticket.historique` — un ticket "slim" faisait planter l'affichage).
    if not supabase_enabled():
        tickets = list(store.ext_tickets.values())
        # Chaque utilisateur ne voit que SES tickets (ceux qui lui sont assignés
        # OU qu'il a signalés) ; seul le manager voit tout. Sans ce filtre, dans
        # l'extension, TOUS les développeurs voyaient les mêmes tickets.
        if "manager" not in identity.roles:
            tickets = [t for t in tickets if t.get("assigneAId") == identity.id or t.get("signaleParId") == identity.id]
        if statut:
            tickets = [t for t in tickets if t["statut"] == statut]
        if priorite:
            tickets = [t for t in tickets if t["priorite"] == priorite]
        if q:
            ql = q.lower()
            tickets = [t for t in tickets if ql in t["id"].lower() or ql in t["titre"].lower()]
        return [TicketDetail(**t) for t in tickets]

    sb = get_supabase()
    query = sb.table("dev_tickets").select("*")
    if statut:
        query = query.eq("statut", statut)
    if priorite:
        query = query.eq("priorite", priorite)
    rows = query.order("created_at", desc=True).execute().data
    # Cf. branche mock : un non-manager ne voit que ses tickets (assignés ou signalés).
    if "manager" not in identity.roles:
        rows = [r for r in rows if r["assigne_a_id"] == identity.id or r["signale_par_id"] == identity.id]
    if q:
        ql = q.lower()
        rows = [r for r in rows if ql in r["code"].lower() or ql in r["titre"].lower()]
    names = _people_names(sb, [r["signale_par_id"] for r in rows] + [r["assigne_a_id"] for r in rows])
    client_names = _client_names(sb, [r.get("client_id") for r in rows])
    # Historique + pièces jointes récupérés en UNE requête chacun (pas N), puis regroupés par ticket.
    ids = [r["id"] for r in rows]
    hist_by_ticket: dict[str, list[dict]] = {}
    pieces_by_ticket: dict[str, list[dict]] = {}
    if ids:
        for h in sb.table("dev_ticket_history").select("dev_ticket_id,utilisateur,action,created_at").in_("dev_ticket_id", ids).order("created_at").execute().data:
            hist_by_ticket.setdefault(h["dev_ticket_id"], []).append({"utilisateur": h["utilisateur"], "action": h["action"], "date": str(h["created_at"])[:10]})
        for p in sb.table("dev_ticket_attachments").select("dev_ticket_id,nom,url").in_("dev_ticket_id", ids).execute().data:
            pieces_by_ticket.setdefault(p["dev_ticket_id"], []).append({"nom": p["nom"], "url": p["url"]})
    return [
        TicketDetail(
            **_row_to_ticket_full(
                r, names, hist_by_ticket.get(r["id"], []), pieces_by_ticket.get(r["id"], []), client_names.get(r.get("client_id"))
            )
        )
        for r in rows
    ]


@tickets_router.get("/tickets/{ticket_id}", response_model=TicketDetail)
def get_ticket(ticket_id: str, identity: Identity = Depends(get_current_identity)) -> TicketDetail:
    if not supabase_enabled():
        return TicketDetail(**store.find_ext_ticket(ticket_id))
    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)
    return TicketDetail(**_full_detail(sb, row))


@tickets_router.post("/tickets", response_model=TicketDetail)
def create_ticket(body: NewTicketRequest, identity: Identity = Depends(require_role("technicien"))) -> TicketDetail:
    """RG16 — un technicien crée le ticket ; assigné par défaut au premier développeur (RGc5 : choix du développeur, périmètre futur)."""
    if not supabase_enabled():
        next_index = 100 + len(store.ext_tickets)
        ticket_id = f"DEV-{next_index}"
        # DEVS[0] (pas une recherche dans store.people) : on veut le même
        # "premier développeur" canonique que web-app/src/api/tickets.ts, pas
        # accidentellement un compte à double rôle qui apparaîtrait plus tôt
        # dans la liste des identités (voir data/seed.py::build_people).
        dev = store.find_person(DEVS[0]["id"])
        if dev is None:
            raise HTTPException(status_code=500, detail="Aucun développeur disponible.")

        date = _today()
        ticket = {
            "id": ticket_id,
            "titre": body.titre,
            "priorite": body.priorite,
            "statut": "Signalé",  # RG17 — statut initial
            "projet": "Application Client",
            "dateCreation": date,
            "branche": "",
            "signalePar": identity.nom,
            "signaleParId": identity.id,
            "assigneA": dev.nom,
            "assigneAId": dev.id,
            "environnement": body.environnement or "Production",
            "description": body.description or "Aucune description fournie.",
            "resultatAttendu": body.resultatAttendu,
            "resultatObtenu": body.resultatObtenu,
            "etapesReproduction": body.etapesReproduction,
            "piecesJointes": [],
            "assistanceTicketId": body.assistanceTicketId,
            "historique": [{"utilisateur": identity.nom, "action": "a créé le ticket", "date": date}],
        }
        store.ext_tickets[ticket_id] = ticket
        return TicketDetail(**ticket)

    sb = get_supabase()
    count = sb.table("dev_tickets").select("id", count="exact").execute().count or 0
    code = f"DEV-{100 + count}"
    # "Premier développeur" = celui dont le compte est le plus ancien — même
    # esprit que DEVS[0] côté mock, faute d'une vraie règle d'assignation
    # (RGc5, périmètre futur).
    dev_rows = sb.table("person_roles").select("person_id, users(created_at)").eq("role", "developpeur").execute().data
    dev_rows.sort(key=lambda r: (r.get("users") or {}).get("created_at") or "")
    if not dev_rows:
        raise HTTPException(status_code=500, detail="Aucun développeur disponible.")
    dev_id = dev_rows[0]["person_id"]

    row = (
        sb.table("dev_tickets")
        .insert(
            {
                "code": code,
                "titre": body.titre,
                "priorite": body.priorite,
                "statut": "Signalé",
                "projet": "Application Client",
                "date_creation": _today(),
                "branche": "",
                "signale_par_id": identity.id,
                "assigne_a_id": dev_id,
                "environnement": body.environnement or "Production",
                "description": body.description or "Aucune description fournie.",
                "resultat_attendu": body.resultatAttendu,
                "resultat_obtenu": body.resultatObtenu,
                "etapes_reproduction": body.etapesReproduction,
                "assistance_ticket_id": body.assistanceTicketId,
            }
        )
        .execute()
        .data[0]
    )
    _add_history(sb, row["id"], identity.id, identity.nom, "a créé le ticket")
    # Notifie le développeur assigné qu'un nouveau ticket lui revient.
    create_notification(
        recipient_id=dev_id,
        type="ticket_assigne",
        title="Nouveau ticket assigné",
        body=f"{identity.nom} vous a assigné le ticket {code} : « {body.titre} ».",
    )
    # Embedding pour la recherche de tickets similaires (best-effort).
    _store_embedding(sb, row["id"], ticket_text(body.titre, body.description, body.resultatAttendu, body.resultatObtenu, body.etapesReproduction))
    return TicketDetail(**_full_detail(sb, row))


@tickets_router.get("/tickets/{ticket_id}/similaires", response_model=list[SimilarTicket])
def similar_tickets(ticket_id: str, limit: int = 5, identity: Identity = Depends(get_current_identity)) -> list[SimilarTicket]:
    """
    Tickets les plus proches par le SENS (recherche sémantique pgvector).
    Renvoie une liste vide si la fonctionnalité n'est pas configurée (pas de clé
    d'embedding, SQL similar_search.sql non appliqué…) — jamais d'erreur.
    """
    if not supabase_enabled() or not embeddings_enabled():
        return []
    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)  # 404 si introuvable
    # On réutilise l'embedding stocké du ticket ; à défaut on le calcule à la volée.
    query_vec = row.get("embedding") or embed_text(ticket_text_from_row(row))
    if not query_vec:
        return []
    try:
        res = (
            sb.rpc("match_dev_tickets", {"query_embedding": query_vec, "match_count": max(1, min(limit, 20)), "exclude_id": row["id"]})
            .execute()
            .data
        )
    except Exception:  # noqa: BLE001 — fonction RPC absente (SQL non appliqué) : liste vide
        return []
    return [SimilarTicket(code=r["code"], titre=r["titre"], statut=r["statut"], score=round(float(r["similarity"]), 3)) for r in (res or [])]


# -----------------------------------------------------------------------------
# Import de points (.docx) -> tickets de retour développeur (demande client ou
# constats internes). Le manager importe ; le dev est assigné ; pour une
# "demande client" le ticket part en validation manager (label séparé, RG16bis).
# -----------------------------------------------------------------------------
def _import_action_effects(origine: str, vm: str | None, action: str, motif: str | None, dev_nom: str, code: str):
    """
    Règles côté dev pour un ticket IMPORTÉ, au démarrage du traitement (action
    "analyser"). Renvoie (label_historique|None, notif_titre|None, notif_corps|None)
    à destination du manager, et LÈVE 422 si un motif est requis mais absent.
    """
    if origine != "import" or action != "analyser":
        return None, None, None
    if vm in ("rejete", "reflexion"):
        etat = "rejeté" if vm == "rejete" else "mis en réflexion"
        if not (motif and motif.strip()):
            raise HTTPException(
                status_code=422,
                detail=f"Ce ticket a été {etat} par le manager. Confirmez et indiquez pourquoi vous le traitez quand même.",
            )
        return (
            f"traite le ticket malgré la décision du manager ({etat}) — motif : {motif.strip()}",
            "Ticket traité malgré votre décision",
            f"{dev_nom} traite le ticket {code} bien qu'il soit {etat} — motif : {motif.strip()}.",
        )
    if vm == "en_attente":
        return (None, "Ticket déjà pris en charge", f"{dev_nom} a commencé à traiter le ticket {code} avant votre validation.")
    return None, None, None


@tickets_router.post("/tickets/import/preview", response_model=ImportPreviewResult)
async def import_preview(file: UploadFile | None = None, identity: Identity = Depends(require_role("technicien"))) -> ImportPreviewResult:
    """Analyse un .docx et renvoie les points détectés — APERÇU, ne crée rien. (RG16 : c'est le technicien qui crée les tickets.)"""
    if file is None:
        raise HTTPException(status_code=400, detail="Aucun fichier reçu.")
    if not (file.filename or "").lower().endswith(".docx"):
        raise HTTPException(status_code=400, detail="Format non supporté : fournissez un document Word (.docx).")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Fichier vide.")
    try:
        points = _parse_docx_points(data)
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="Document illisible — vérifiez qu'il s'agit d'un .docx valide.")
    if not points:
        raise HTTPException(status_code=422, detail="Aucun point détecté dans le document.")
    return ImportPreviewResult(points=points)


@tickets_router.post("/tickets/import", response_model=list[TicketDetail])
def import_tickets(body: ImportTicketsRequest, identity: Identity = Depends(require_role("technicien"))) -> list[TicketDetail]:
    """RG16 — le TECHNICIEN crée un ticket de retour dev par point (après édition de l'aperçu)."""
    points = [p.strip() for p in body.points if p and p.strip()]
    if not points:
        raise HTTPException(status_code=422, detail="Aucun point à importer.")
    if body.concerneClient and not body.clientId:
        raise HTTPException(status_code=400, detail="Sélectionnez le client concerné (ou décochez « concerne un client »).")

    if not supabase_enabled():
        client_nom = None
        if body.concerneClient:
            client = next((c for c in store.clients if c["id"] == body.clientId), None)
            client_nom = client["nom"] if client else None
        dev = store.find_person(body.devId)
        if dev is None:
            raise HTTPException(status_code=400, detail="Développeur introuvable.")
        base = 100 + len(store.ext_tickets)
        created = []
        for i, point in enumerate(points):
            code = f"DEV-{base + i}"
            ticket = {
                "id": code,
                "titre": _derive_title(point),
                "priorite": body.priorite,
                "statut": "Signalé",
                "projet": "Import client" if body.concerneClient else "Import interne",
                "dateCreation": _today(),
                "branche": "",
                "signalePar": identity.nom,
                "signaleParId": identity.id,
                "assigneA": dev.nom,
                "assigneAId": dev.id,
                "environnement": "Production",
                "description": point,
                "resultatAttendu": "",
                "resultatObtenu": "",
                "etapesReproduction": [],
                "piecesJointes": [],
                "assistanceTicketId": None,
                "historique": [{"utilisateur": identity.nom, "action": "a importé le ticket depuis un document", "date": _today()}],
                "origine": "import",
                "clientNom": client_nom,
                "validationManager": "en_attente" if body.concerneClient else None,
                "validationManagerPar": None,
            }
            store.ext_tickets[code] = ticket
            created.append(TicketDetail(**ticket))
        return created

    sb = get_supabase()
    dev_nom = _people_names(sb, [body.devId]).get(body.devId)
    if not dev_nom:
        raise HTTPException(status_code=400, detail="Développeur introuvable.")
    if body.concerneClient and not _client_names(sb, [body.clientId]).get(body.clientId):
        raise HTTPException(status_code=400, detail="Client introuvable — créez-le d'abord.")

    count = sb.table("dev_tickets").select("id", count="exact").execute().count or 0
    created = []
    for i, point in enumerate(points):
        code = f"DEV-{100 + count + i}"
        payload = {
            "code": code,
            "titre": _derive_title(point),
            "priorite": body.priorite,
            "statut": "Signalé",
            "projet": "Import client" if body.concerneClient else "Import interne",
            "date_creation": _today(),
            "branche": "",
            "signale_par_id": identity.id,
            "assigne_a_id": body.devId,
            "environnement": "Production",
            "description": point,
            "resultat_attendu": "",
            "resultat_obtenu": "",
            "etapes_reproduction": [],
            "origine": "import",
            "client_id": body.clientId if body.concerneClient else None,
            "validation_manager": "en_attente" if body.concerneClient else None,
        }
        row = _insert_ticket(sb, payload)
        _add_history(sb, row["id"], identity.id, identity.nom, "a importé le ticket depuis un document")
        _store_embedding(sb, row["id"], ticket_text(row.get("titre", ""), point))
        create_notification(
            recipient_id=body.devId,
            type="ticket_assigne",
            title="Nouveau ticket importé",
            body=(
                f"{identity.nom} vous a assigné le ticket {code} (demande client — en attente de validation)."
                if body.concerneClient
                else f"{identity.nom} vous a assigné le ticket {code} (issu d'un document)."
            ),
        )
        created.append(TicketDetail(**_full_detail(sb, row)))

    # Demande client : les managers sont notifiés qu'il y a des tickets à valider.
    if body.concerneClient and created:
        client_nom = _client_names(sb, [body.clientId]).get(body.clientId, "")
        create_notification(
            recipient_role="manager",
            type="tickets_a_valider",
            title="Demandes client à valider",
            body=f"{identity.nom} a importé {len(created)} demande(s) de « {client_nom} » — en attente de votre validation.",
        )
    return created


@tickets_router.patch("/tickets/{ticket_id}/validation-manager", response_model=TicketDetail)
def set_manager_validation(ticket_id: str, body: ManagerValidationRequest, identity: Identity = Depends(require_role("manager"))) -> TicketDetail:
    """Décision du manager sur un ticket importé « demande client » : valider / rejeter / réflexion.

    Une note optionnelle est enregistrée dans l'historique (visible par tous) et
    remontée par notification au développeur assigné ET au technicien auteur.
    Réversible : le manager peut re-décider (ex. sortir de « réflexion »).
    """
    statut = _VM_STATUT[body.decision]
    label = _VM_LABEL[statut]
    note = (body.motif or "").strip()
    label_hist = f"{label} — note : {note}" if note else label
    note_suffix = f" Note : {note}" if note else ""

    if not supabase_enabled():
        ticket = store.find_ext_ticket(ticket_id)
        ticket["validationManager"] = statut
        ticket["validationManagerPar"] = identity.nom
        ticket["validationManagerNote"] = note or None
        ticket["historique"] = ticket["historique"] + [{"utilisateur": identity.nom, "action": label_hist, "date": _today()}]
        return TicketDetail(**ticket)

    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)
    try:
        sb.table("dev_tickets").update(
            {"validation_manager": statut, "validation_manager_par": identity.nom, "validation_manager_note": note or None}
        ).eq("id", row["id"]).execute()
    except Exception as exc:  # noqa: BLE001
        if _is_missing_col(exc):
            raise HTTPException(status_code=400, detail="Fonction indisponible : exécutez d'abord docs/database/dev_ticket_import.sql.")
        raise
    row["validation_manager"] = statut
    row["validation_manager_par"] = identity.nom
    row["validation_manager_note"] = note or None
    _add_history(sb, row["id"], identity.id, identity.nom, label_hist)
    # Décision + note remontées au développeur assigné ET au technicien auteur.
    for recipient in {row["assigne_a_id"], row["signale_par_id"]}:
        create_notification(
            recipient_id=recipient,
            type="ticket_validation_manager",
            title="Décision du manager",
            body=f"{identity.nom} {label} du ticket {row['code']}.{note_suffix}",
        )
    return TicketDetail(**_full_detail(sb, row))


@tickets_router.post("/tickets/{ticket_id}/actions", response_model=TicketDetail)
def apply_action(ticket_id: str, body: ActionRequest, identity: Identity = Depends(require_role("developpeur"))) -> TicketDetail:
    if not supabase_enabled():
        ticket = store.find_ext_ticket(ticket_id)
        # RG3 : un développeur ne peut traiter que les tickets qui lui sont assignés.
        if ticket["assigneAId"] != identity.id:
            raise HTTPException(status_code=403, detail="Ce ticket ne vous est pas assigné.")
        required = ACTION_REQUIRES.get(body.action)
        if required and ticket["statut"] != required:
            # RG19 : pas de saut d'étape (ex. "corriger" alors que le ticket n'est pas encore "En analyse").
            raise HTTPException(status_code=409, detail=f"Cette action nécessite le statut « {required} ».")
        # Ticket importé "demande client" : motif requis si rejeté/réflexion,
        # notif manager si traité avant sa validation (lève 422 si motif manquant).
        extra_label, notif_titre, notif_corps = _import_action_effects(
            ticket.get("origine", "manuel"), ticket.get("validationManager"), body.action, body.motif, identity.nom, ticket["id"]
        )
        next_statut = ACTION_STATUT.get(body.action)
        if next_statut:
            ticket["statut"] = next_statut
        action_label = ACTION_LABEL[body.action]
        if body.action == "info" and body.motif and body.motif.strip():
            action_label = f"{action_label} : {body.motif.strip()}"
        ticket["historique"] = ticket["historique"] + [{"utilisateur": identity.nom, "action": action_label, "date": _today()}]
        if extra_label:
            ticket["historique"] = ticket["historique"] + [{"utilisateur": identity.nom, "action": extra_label, "date": _today()}]
        if notif_corps:
            create_notification(recipient_role="manager", type="ticket_traite", title=notif_titre, body=notif_corps)
        return TicketDetail(**ticket)

    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)
    if row["assigne_a_id"] != identity.id:
        raise HTTPException(status_code=403, detail="Ce ticket ne vous est pas assigné.")
    required = ACTION_REQUIRES.get(body.action)
    if required and row["statut"] != required:
        raise HTTPException(status_code=409, detail=f"Cette action nécessite le statut « {required} ».")
    # Ticket importé "demande client" : motif requis si rejeté/réflexion, notif
    # manager si traité avant sa validation (lève 422 si motif manquant).
    extra_label, notif_titre, notif_corps = _import_action_effects(
        row.get("origine", "manuel"), row.get("validation_manager"), body.action, body.motif, identity.nom, row["code"]
    )
    next_statut = ACTION_STATUT.get(body.action)
    if next_statut:
        sb.table("dev_tickets").update({"statut": next_statut}).eq("id", row["id"]).execute()
        row["statut"] = next_statut
    # "info" (demander plus d'infos) : le motif du développeur est inclus dans
    # l'historique ET la notification, pour que le technicien sache QUOI fournir.
    action_label = ACTION_LABEL[body.action]
    if body.action == "info" and body.motif and body.motif.strip():
        action_label = f"{action_label} : {body.motif.strip()}"
    _add_history(sb, row["id"], identity.id, identity.nom, action_label)
    if extra_label:
        _add_history(sb, row["id"], identity.id, identity.nom, extra_label)
    # Notifie le technicien qui a signalé le ticket (avancée du dev / demande d'infos).
    create_notification(
        recipient_id=row["signale_par_id"],
        type="ticket_info" if body.action == "info" else "ticket_avance",
        title="Informations demandées" if body.action == "info" else "Ticket en cours de traitement",
        body=f"{identity.nom} {action_label} du ticket {row['code']}.",
    )
    if notif_corps:
        create_notification(recipient_role="manager", type="ticket_traite", title=notif_titre, body=notif_corps)
    return TicketDetail(**_full_detail(sb, row))


@tickets_router.patch("/tickets/{ticket_id}/validation", response_model=TicketDetail)
def validate_or_reject(ticket_id: str, body: ValidationRequest, identity: Identity = Depends(require_role("technicien"))) -> TicketDetail:
    """RG20 — uniquement depuis "À tester" ; jamais accessible depuis l'extension (RG19/RG20 séparent les deux rôles)."""
    if not supabase_enabled():
        ticket = store.find_ext_ticket(ticket_id)
        if ticket["statut"] != "À tester":
            raise HTTPException(status_code=409, detail="Ce ticket n'est pas en attente de validation.")
        if body.decision == "valider":
            ticket["statut"] = "Validé"
            label = "a validé le ticket après tests fonctionnels"
        else:
            ticket["statut"] = "En correction"
            label = "a renvoyé le ticket en correction"
        ticket["historique"] = ticket["historique"] + [{"utilisateur": identity.nom, "action": label, "date": _today()}]
        return TicketDetail(**ticket)

    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)
    if row["statut"] != "À tester":
        raise HTTPException(status_code=409, detail="Ce ticket n'est pas en attente de validation.")
    if body.decision == "valider":
        new_statut, label = "Validé", "a validé le ticket après tests fonctionnels"
    else:
        new_statut, label = "En correction", "a renvoyé le ticket en correction"
    sb.table("dev_tickets").update({"statut": new_statut}).eq("id", row["id"]).execute()
    row["statut"] = new_statut
    _add_history(sb, row["id"], identity.id, identity.nom, label)
    # Notifie le développeur assigné du verdict du technicien (validé / renvoyé).
    create_notification(
        recipient_id=row["assigne_a_id"],
        type="ticket_validation",
        title="Ticket validé" if body.decision == "valider" else "Ticket renvoyé en correction",
        body=f"{identity.nom} {label} {row['code']}.",
    )
    return TicketDetail(**_full_detail(sb, row))


@tickets_router.post("/tickets/{ticket_id}/comments", response_model=HistoryEntry)
def add_comment(ticket_id: str, body: CommentRequest, identity: Identity = Depends(get_current_identity)) -> HistoryEntry:
    action = f"a commenté : « {body.texte} »"
    if not supabase_enabled():
        ticket = store.find_ext_ticket(ticket_id)
        entry = {"utilisateur": identity.nom, "action": action, "date": _today()}
        ticket["historique"] = ticket["historique"] + [entry]
        return HistoryEntry(**entry)

    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)
    _add_history(sb, row["id"], identity.id, identity.nom, action)
    return HistoryEntry(utilisateur=identity.nom, action=action, date=_today())


@tickets_router.post("/tickets/{ticket_id}/git-link", status_code=204)
def link_git(ticket_id: str, body: GitLinkPayload, identity: Identity = Depends(require_role("developpeur"))) -> None:
    label = f"a associé le(s) commit(s) {', '.join(body.commits)}" if body.commits else f"a lié la branche {body.branche}"
    if not supabase_enabled():
        ticket = store.find_ext_ticket(ticket_id)
        ticket["historique"] = ticket["historique"] + [{"utilisateur": identity.nom, "action": label, "date": _today()}]
        return None

    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)
    _add_history(sb, row["id"], identity.id, identity.nom, label)
    return None


@tickets_router.post("/tickets/{ticket_id}/corrections", response_model=TicketDetail)
def submit_correction(ticket_id: str, body: CorrectionSubmission, identity: Identity = Depends(require_role("developpeur"))) -> TicketDetail:
    label = f"a soumis une correction pour validation ({body.resultatTests})"
    if not supabase_enabled():
        ticket = store.find_ext_ticket(ticket_id)
        if ticket["assigneAId"] != identity.id:
            raise HTTPException(status_code=403, detail="Ce ticket ne vous est pas assigné.")
        if ticket["statut"] != "En correction":
            # RG19 : la soumission d'une correction est ce qui fait passer le ticket à "À tester" — pas de raccourci.
            raise HTTPException(status_code=409, detail="Ce ticket n'est pas en cours de correction.")
        ticket["statut"] = "À tester"
        ticket["historique"] = ticket["historique"] + [{"utilisateur": identity.nom, "action": label, "date": _today()}]
        return TicketDetail(**ticket)

    sb = get_supabase()
    row = _find_ticket_row(sb, ticket_id)
    if row["assigne_a_id"] != identity.id:
        raise HTTPException(status_code=403, detail="Ce ticket ne vous est pas assigné.")
    if row["statut"] != "En correction":
        raise HTTPException(status_code=409, detail="Ce ticket n'est pas en cours de correction.")
    sb.table("dev_tickets").update({"statut": "À tester"}).eq("id", row["id"]).execute()
    row["statut"] = "À tester"
    _add_history(sb, row["id"], identity.id, identity.nom, label)
    # Notifie le technicien signaleur que la correction est prête à tester (RG20).
    create_notification(
        recipient_id=row["signale_par_id"],
        type="ticket_a_tester",
        title="Correction à tester",
        body=f"{identity.nom} a soumis une correction pour le ticket {row['code']} — à tester.",
    )
    return TicketDetail(**_full_detail(sb, row))
