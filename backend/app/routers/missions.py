import io
import secrets
import time
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from ..config import settings
from ..data.seed import TECHS
from ..deps import get_current_identity, require_permission, require_role
from ..notifications import create_notification
from ..schemas.web import (
    EvaluationLinkResponse,
    ExportMissionsInput,
    Mission,
    MissionDemarrerInput,
    MissionStatusUpdate,
    MissionTerminerInput,
    NewMissionInput,
)
from ..services.notifications import send_evaluation_email
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/missions", tags=["missions"])


def _jours_entre(debut: str, fin: str) -> int:
    """Nombre de jours entre deux dates ISO (min 1) — repli si le formulaire n'a pas fourni nombre_jours."""
    try:
        return max(1, (date.fromisoformat(fin) - date.fromisoformat(debut)).days)
    except (ValueError, TypeError):
        return 1


def _validate_dates(debut: str | None, fin: str | None) -> None:
    """Rejette une date de fin antérieure à la date de début (garde-fou serveur)."""
    if not debut or not fin:
        return
    try:
        if date.fromisoformat(str(fin)[:10]) < date.fromisoformat(str(debut)[:10]):
            raise HTTPException(status_code=400, detail="La date de fin ne peut pas être antérieure à la date de début.")
    except ValueError:
        return  # dates non ISO : on ne bloque pas ici (validation Pydantic/frontend en amont)


def _load_tech_ids(sb, mission_ids: list[str]) -> dict[str, list[str]]:
    if not mission_ids:
        return {}
    rows = sb.table("mission_techniciens").select("mission_id,person_id").in_("mission_id", mission_ids).execute().data
    result: dict[str, list[str]] = {}
    for r in rows:
        result.setdefault(r["mission_id"], []).append(r["person_id"])
    return result


def _row_to_mission(row: dict, tech_ids: list[str]) -> Mission:
    # `clients(nom)` : jointure embarquée PostgREST (select("*, clients(nom)")) — voir list_missions.
    client_nom = row["clients"]["nom"] if isinstance(row.get("clients"), dict) else row.get("client", "")
    # Types multiples (colonne `types` texte "A,B") avec repli sur le type unique.
    types_str = row.get("types")
    types_list = [t.strip() for t in str(types_str).split(",") if t.strip()] if types_str else ([row["type"]] if row.get("type") else [])
    return Mission(
        id=row["id"],
        ordre=row["ordre"],
        titre=row["titre"],
        type=row["type"],
        types=types_list,
        client=client_nom,
        techIds=tech_ids,
        statut=row["statut"],
        priorite=row["priorite"],
        dateDebut=row["date_debut"],
        dateFin=row["date_fin"],
        checked=False,  # sélection de ligne, purement côté frontend (voir AppDataContext.toggleMissionChecked)
        evaluationToken=row.get("evaluation_token"),
        demarrageMotif=row.get("demarrage_motif"),
        arretMotif=row.get("arret_motif"),
    )


@router.get("", response_model=list[Mission])
def list_missions(identity: Identity = Depends(get_current_identity)) -> list[Mission]:
    if not supabase_enabled():
        return [Mission(**m) for m in store.missions]

    sb = get_supabase()
    rows = sb.table("missions").select("*, clients(nom)").order("created_at", desc=True).execute().data
    tech_ids_by_mission = _load_tech_ids(sb, [r["id"] for r in rows])
    return [_row_to_mission(r, tech_ids_by_mission.get(r["id"], [])) for r in rows]


@router.post("", response_model=Mission)
def create_mission(body: NewMissionInput, identity: Identity = Depends(require_permission("missions.creer"))) -> Mission:
    _validate_dates(body.dateDebut, body.dateFin)
    if not supabase_enabled():
        mission = {
            "id": f"m{int(time.time() * 1000)}",
            "ordre": str(len(store.missions) + 1).zfill(2),
            "titre": body.titre,
            "type": body.type,  # RG7
            "types": body.types or [body.type],
            "client": body.client,
            "techIds": body.techIds if body.techIds else [TECHS[0]["id"]],
            "statut": "Planifié",  # RG8 — une mission créée démarre toujours "Planifié"
            "priorite": body.priorite,
            "dateDebut": body.dateDebut or date.today().isoformat(),
            "dateFin": body.dateFin or body.dateDebut or "—",
            "checked": False,
            "evaluationToken": None,
        }
        store.missions.insert(0, mission)
        return Mission(**mission)

    sb = get_supabase()
    client_rows = sb.table("clients").select("id").eq("nom", body.client).limit(1).execute().data
    if not client_rows:
        raise HTTPException(status_code=400, detail=f"Client inconnu : {body.client}")
    client_id = client_rows[0]["id"]

    count = sb.table("missions").select("id", count="exact").execute().count or 0
    # Dates + nombre de jours viennent désormais du formulaire (voir
    # NewMissionModal / NewMissionInput). Repli défensif si le nombre de jours
    # n'est pas fourni : on le calcule depuis les dates.
    nombre_jours = body.nombreJours if body.nombreJours and body.nombreJours > 0 else _jours_entre(body.dateDebut, body.dateFin)
    # Multi-type : la liste complète va dans `types` (texte), le type "principal"
    # dans l'enum `type` (coercé Installation/Formation/Autre, seuls admis).
    types_list = body.types or [body.type]
    types_joined = ",".join(types_list)
    primary = types_list[0] if types_list else body.type
    db_type = primary if primary in ("Installation", "Formation", "Autre") else "Autre"
    row = (
        sb.table("missions")
        .insert(
            {
                "ordre": str(count + 1).zfill(2),
                "titre": body.titre,
                "type": db_type,
                "client_id": client_id,
                "statut": "Planifié",
                "priorite": body.priorite,
                "date_debut": body.dateDebut or date.today().isoformat(),
                "date_fin": body.dateFin or body.dateDebut or date.today().isoformat(),
                "nombre_jours": nombre_jours,
            }
        )
        .execute()
        .data[0]
    )
    if body.techIds:
        sb.table("mission_techniciens").insert([{"mission_id": row["id"], "person_id": t} for t in body.techIds]).execute()
    # Best-effort : persiste la liste des types si la colonne existe (moyen_batch.sql).
    try:
        sb.table("missions").update({"types": types_joined}).eq("id", row["id"]).execute()
    except Exception:  # noqa: BLE001 — colonne absente : sans gravité
        pass
    return _row_to_mission({**row, "clients": {"nom": body.client}, "types": types_joined}, body.techIds)


def _full_mission(sb, mission_id: str) -> Mission:
    tech_ids = _load_tech_ids(sb, [mission_id]).get(mission_id, [])
    full = sb.table("missions").select("*, clients(nom)").eq("id", mission_id).limit(1).execute().data[0]
    return _row_to_mission(full, tech_ids)


def _require_assigned(sb, mission_id: str, person_id: str) -> dict:
    """Vérifie que le technicien est bien assigné à la mission ; renvoie la ligne mission."""
    rows = sb.table("missions").select("id,titre,statut,date_debut,date_fin").eq("id", mission_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Mission introuvable.")
    assigned = sb.table("mission_techniciens").select("person_id").eq("mission_id", mission_id).eq("person_id", person_id).limit(1).execute().data
    if not assigned:
        raise HTTPException(status_code=403, detail="Vous n'êtes pas assigné à cette mission.")
    return rows[0]


@router.patch("/{mission_id}/statut", response_model=Mission)
def update_mission_status(mission_id: str, body: MissionStatusUpdate, identity: Identity = Depends(require_permission("missions.annuler"))) -> Mission:
    """
    RG8 — le statut n'est PAS librement modifiable : il suit le workflow
    (démarrage/terminaison par le technicien, validation du rapport, évaluation
    client). La seule action manuelle laissée au manager ici est l'ANNULATION.
    """
    if body.statut != "Annulé":
        raise HTTPException(status_code=400, detail="Seule l'annulation est possible manuellement ; le reste du cycle est piloté par le workflow.")
    if not supabase_enabled():
        mission = store.find_mission(mission_id)
        mission["statut"] = body.statut
        return Mission(**mission)

    sb = get_supabase()
    rows = sb.table("missions").update({"statut": "Annulé"}).eq("id", mission_id).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Mission introuvable.")
    for tech_id in _load_tech_ids(sb, [mission_id]).get(mission_id, []):
        create_notification(
            recipient_id=tech_id,
            type="mission_annulee",
            title="Mission annulée",
            body=f"La mission « {rows[0]['titre']} » a été annulée par le manager.",
            mission_id=mission_id,
        )
    return _full_mission(sb, mission_id)


def _est_anticipe(date_planifiee, aujourdhui: date) -> bool:
    """Vrai si l'action a lieu AVANT la date planifiée (démarrage/fin anticipé)."""
    try:
        return aujourdhui < date.fromisoformat(str(date_planifiee)[:10])
    except (ValueError, TypeError):
        return False


@router.post("/{mission_id}/demarrer", response_model=Mission)
def demarrer_mission(
    mission_id: str, body: MissionDemarrerInput | None = None, identity: Identity = Depends(require_role("technicien"))
) -> Mission:
    """
    RG8 — un technicien assigné démarre sa mission planifiée (Planifié → En cours).
    Si le démarrage est ANTICIPÉ (avant la date de début planifiée), un motif
    est requis et transmis au manager.
    """
    body = body or MissionDemarrerInput()
    if not supabase_enabled():
        mission = store.find_mission(mission_id)
        mission["statut"] = "En cours"
        return Mission(**mission)

    sb = get_supabase()
    mission = _require_assigned(sb, mission_id, identity.id)
    if mission["statut"] != "Planifié":
        raise HTTPException(status_code=409, detail=f"La mission n'est pas planifiée (statut actuel : {mission['statut']}).")

    anticipe = _est_anticipe(mission.get("date_debut"), date.today())
    if anticipe and not (body.justification and body.justification.strip()):
        raise HTTPException(status_code=422, detail="Démarrage anticipé : un motif est requis pour démarrer avant la date prévue.")

    sb.table("missions").update({"statut": "En cours"}).eq("id", mission_id).execute()
    # Best-effort (statut déjà changé) : date réelle de démarrage + motif si
    # anticipé — persistés seulement si les colonnes existent (mission_motif.sql).
    extra = {"date_demarrage": date.today().isoformat()}
    if anticipe and body.justification:
        extra["demarrage_motif"] = body.justification.strip()
    try:
        sb.table("missions").update(extra).eq("id", mission_id).execute()
    except Exception:  # noqa: BLE001 — colonnes absentes : sans gravité
        pass
    motif_txt = f" (démarrage anticipé — motif : {body.justification.strip()})" if anticipe and body.justification else ""
    create_notification(
        recipient_role="manager",
        type="mission_demarree",
        title="Mission démarrée" + (" (anticipée)" if anticipe else ""),
        body=f"{identity.nom} a démarré la mission « {mission['titre']} »{motif_txt}.",
        mission_id=mission_id,
    )
    return _full_mission(sb, mission_id)


@router.post("/{mission_id}/terminer", response_model=Mission)
def terminer_mission(mission_id: str, body: MissionTerminerInput, identity: Identity = Depends(require_role("technicien"))) -> Mission:
    """
    RG8 — un technicien assigné marque sa mission terminée (En cours → Terminé).
    Si la fin est ANTICIPÉE (avant la date de fin planifiée = arrêt prématuré),
    un motif est requis et transmis au manager.
    """
    if not supabase_enabled():
        mission = store.find_mission(mission_id)
        mission["statut"] = "Terminé"
        return Mission(**mission)

    sb = get_supabase()
    mission = _require_assigned(sb, mission_id, identity.id)
    if mission["statut"] not in ("En cours", "Planifié"):
        raise HTTPException(status_code=409, detail=f"La mission ne peut pas être terminée depuis le statut « {mission['statut']} ».")

    anticipe = _est_anticipe(mission.get("date_fin"), date.today())
    if anticipe and not (body.justification and body.justification.strip()):
        raise HTTPException(status_code=422, detail="Arrêt anticipé : un motif est requis pour terminer avant la date prévue.")

    sb.table("missions").update({"statut": "Terminé"}).eq("id", mission_id).execute()
    extra = {"date_terminaison": date.today().isoformat()}
    if anticipe and body.justification:
        extra["arret_motif"] = body.justification.strip()
    try:
        sb.table("missions").update(extra).eq("id", mission_id).execute()
    except Exception:  # noqa: BLE001 — colonnes absentes : sans gravité
        pass
    motif_txt = f" (arrêt anticipé — motif : {body.justification.strip()})" if anticipe and body.justification else ""
    create_notification(
        recipient_role="manager",
        type="mission_terminee",
        title="Mission terminée" + (" (anticipée)" if anticipe else ""),
        body=f"{identity.nom} a marqué « {mission['titre']} » terminée{motif_txt}.",
        mission_id=mission_id,
    )
    return _full_mission(sb, mission_id)


@router.patch("/{mission_id}", response_model=Mission)
def update_mission(mission_id: str, body: NewMissionInput, identity: Identity = Depends(require_permission("missions.modifier"))) -> Mission:
    """Édition d'une mission existante — autorisée UNIQUEMENT tant qu'elle est « Planifié »."""
    _validate_dates(body.dateDebut, body.dateFin)
    if not supabase_enabled():
        mission = store.find_mission(mission_id)
        if mission.get("statut") != "Planifié":
            raise HTTPException(status_code=409, detail="Seule une mission « Planifié » peut être modifiée.")
        mission.update(
            {
                "titre": body.titre,
                "type": body.type,
                "types": body.types or [body.type],
                "client": body.client,
                "techIds": body.techIds,
                "priorite": body.priorite,
                "dateDebut": body.dateDebut or mission["dateDebut"],
                "dateFin": body.dateFin or mission["dateFin"],
            }
        )
        return Mission(**mission)

    sb = get_supabase()
    statut_rows = sb.table("missions").select("statut").eq("id", mission_id).limit(1).execute().data
    if not statut_rows:
        raise HTTPException(status_code=404, detail="Mission introuvable.")
    if statut_rows[0]["statut"] != "Planifié":
        raise HTTPException(status_code=409, detail="Seule une mission « Planifié » peut être modifiée.")
    client_rows = sb.table("clients").select("id").eq("nom", body.client).limit(1).execute().data
    if not client_rows:
        raise HTTPException(status_code=400, detail=f"Client inconnu : {body.client}")
    types_list = body.types or [body.type]
    types_joined = ",".join(types_list)
    primary = types_list[0] if types_list else body.type
    db_type = primary if primary in ("Installation", "Formation", "Autre") else "Autre"
    nombre_jours = body.nombreJours if body.nombreJours and body.nombreJours > 0 else _jours_entre(body.dateDebut, body.dateFin)
    rows = (
        sb.table("missions")
        .update(
            {
                "titre": body.titre,
                "type": db_type,
                "client_id": client_rows[0]["id"],
                "priorite": body.priorite,
                "date_debut": body.dateDebut,
                "date_fin": body.dateFin,
                "nombre_jours": nombre_jours,
            }
        )
        .eq("id", mission_id)
        .execute()
        .data
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Mission introuvable.")
    try:
        sb.table("missions").update({"types": types_joined}).eq("id", mission_id).execute()
    except Exception:  # noqa: BLE001 — colonne absente : sans gravité
        pass
    # Remplace la liste des techniciens assignés.
    sb.table("mission_techniciens").delete().eq("mission_id", mission_id).execute()
    if body.techIds:
        sb.table("mission_techniciens").insert([{"mission_id": mission_id, "person_id": t} for t in body.techIds]).execute()
    full = sb.table("missions").select("*, clients(nom)").eq("id", mission_id).limit(1).execute().data[0]
    return _row_to_mission({**full, "types": types_joined}, body.techIds)


@router.delete("/{mission_id}", status_code=204)
def delete_mission(mission_id: str, identity: Identity = Depends(require_permission("missions.supprimer"))) -> None:
    """Supprime une mission et ses dépendances (rapports, techniciens assignés, évaluation)."""
    if not supabase_enabled():
        store.missions = [m for m in store.missions if m["id"] != mission_id]
        return None

    sb = get_supabase()
    # rapports/mission_techniciens/evaluations : on nettoie d'abord (les FK
    # sans ON DELETE CASCADE bloqueraient sinon la suppression de la mission).
    sb.table("rapports").delete().eq("mission_id", mission_id).execute()
    sb.table("mission_techniciens").delete().eq("mission_id", mission_id).execute()
    sb.table("evaluations").delete().eq("mission_id", mission_id).execute()
    sb.table("missions").delete().eq("id", mission_id).execute()
    return None


@router.post("/{mission_id}/evaluation-link", response_model=EvaluationLinkResponse)
def generate_evaluation_link(mission_id: str, identity: Identity = Depends(require_role("manager"))) -> EvaluationLinkResponse:
    """
    RG13 — génération MANUELLE (le manager doit cliquer, ce n'est jamais
    automatique) du lien d'évaluation. Ne fonctionne que sur une mission déjà
    "Terminé" ; la mission passe alors à "En cours d'évaluation" (RG8) en
    attendant la réponse du client via /evaluations/{token} (public, sans auth).
    """
    token = secrets.token_urlsafe(16)

    if not supabase_enabled():
        mission = store.find_mission(mission_id)
        if mission["statut"] != "Terminé":
            raise HTTPException(status_code=409, detail="Le lien ne peut être généré que pour une mission terminée.")
        mission["statut"] = "En cours d'évaluation"
        mission["evaluationToken"] = token
    else:
        sb = get_supabase()
        rows = sb.table("missions").select("id,statut").eq("id", mission_id).limit(1).execute().data
        if not rows:
            raise HTTPException(status_code=404, detail="Mission introuvable.")
        if rows[0]["statut"] != "Terminé":
            raise HTTPException(status_code=409, detail="Le lien ne peut être généré que pour une mission terminée.")
        sb.table("missions").update({"statut": "En cours d'évaluation", "evaluation_token": token}).eq("id", mission_id).execute()

    # TODO backend réel : envoyer aussi cette URL par email au client
    # automatiquement — pour l'instant seul l'envoi manuel (bouton "Par
    # email", voir send_evaluation_link_email ci-dessous) le fait.
    url = f"{settings.frontend_url}/evaluation/{token}"
    return EvaluationLinkResponse(url=url)


@router.post("/{mission_id}/evaluation-link/envoyer-email")
def send_evaluation_link_email(mission_id: str, identity: Identity = Depends(require_role("manager"))) -> dict:
    """
    RG13 — envoi RÉEL du lien d'évaluation par email (Resend si configuré,
    simulé sinon — voir app/services/notifications.py). Distinct de la
    génération du lien (POST .../evaluation-link ci-dessus) : le manager
    génère d'abord, puis choisit s'il l'envoie par email, par WhatsApp (géré
    côté frontend, voir web-app/src/api/missions.ts), ou le copie à la main.
    """
    if not supabase_enabled():
        mission = store.find_mission(mission_id)
        token = mission.get("evaluationToken")
        if not token:
            raise HTTPException(status_code=409, detail="Générez d'abord le lien d'évaluation.")
        client = next((c for c in store.clients if c["nom"] == mission["client"]), None)
        if not client or not client.get("email"):
            raise HTTPException(status_code=400, detail="Aucun email connu pour ce client.")
        client_nom, client_email, mission_titre = client["nom"], client["email"], mission["titre"]
    else:
        sb = get_supabase()
        rows = sb.table("missions").select("titre,evaluation_token,clients(nom,email)").eq("id", mission_id).limit(1).execute().data
        if not rows:
            raise HTTPException(status_code=404, detail="Mission introuvable.")
        row = rows[0]
        token = row.get("evaluation_token")
        if not token:
            raise HTTPException(status_code=409, detail="Générez d'abord le lien d'évaluation.")
        client_info = row.get("clients") or {}
        if not client_info.get("email"):
            raise HTTPException(status_code=400, detail="Aucun email connu pour ce client.")
        client_nom, client_email, mission_titre = client_info["nom"], client_info["email"], row["titre"]

    url = f"{settings.frontend_url}/evaluation/{token}"
    sent = send_evaluation_email(client_email, client_nom, mission_titre, url)
    return {"ok": True, "sent": sent, "destination": client_email}


def _filter_for_export(body: ExportMissionsInput) -> list[dict]:
    if not supabase_enabled():
        if body.mode == "selection" and body.missionIds:
            wanted = set(body.missionIds)
            return [m for m in store.missions if m["id"] in wanted]
        if body.mode == "period":
            return [m for m in store.missions if (not body.from_ or m["dateDebut"] >= body.from_) and (not body.to or m["dateFin"] <= body.to)]
        return list(store.missions)

    sb = get_supabase()
    query = sb.table("missions").select("ordre,titre,type,statut,priorite,date_debut,date_fin,clients(nom)")
    if body.mode == "selection" and body.missionIds:
        query = query.in_("id", body.missionIds)
    elif body.mode == "period":
        if body.from_:
            query = query.gte("date_debut", body.from_)
        if body.to:
            query = query.lte("date_fin", body.to)
    rows = query.execute().data
    return [
        {
            "ordre": r["ordre"],
            "titre": r["titre"],
            "type": r["type"],
            "client": (r.get("clients") or {}).get("nom", ""),
            "statut": r["statut"],
            "priorite": r["priorite"],
            "dateDebut": r["date_debut"],
            "dateFin": r["date_fin"],
        }
        for r in rows
    ]


@router.post("/export")
def export_missions(body: ExportMissionsInput, identity: Identity = Depends(require_role("manager"))) -> dict:
    # TODO backend réel : envoyer le fichier généré par /missions/export/xlsx
    # (ci-dessous) par email aux destinataires (Supabase Edge Function /
    # SMTP) — cet endpoint reste une confirmation simulée, le fichier réel
    # est lui bien généré et téléchargeable via l'autre endpoint.
    return {"ok": True}


@router.post("/export/xlsx")
def export_missions_xlsx(body: ExportMissionsInput, identity: Identity = Depends(require_role("manager"))) -> Response:
    """
    Document RÉEL de l'export missions (bouton "Exporter par email" du
    manager) : un classeur Excel généré ici avec openpyxl, téléchargé
    directement par le frontend — en complément de la confirmation d'email
    simulée ci-dessus (aucun envoi réel tant que le SMTP/Edge Function n'est
    pas branché, TODO explicite).
    """
    missions = _filter_for_export(body)

    wb = Workbook()
    ws = wb.active
    ws.title = "Missions"
    headers = ["Référence", "Titre", "Type", "Client", "Statut", "Priorité", "Date début", "Date fin"]
    ws.append(headers)
    header_fill = PatternFill("solid", fgColor="4A0E1F")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill

    for m in missions:
        ws.append([m["ordre"], m["titre"], m["type"], m["client"], m["statut"], m["priorite"], m["dateDebut"], m["dateFin"]])

    for column_cells in ws.columns:
        length = max((len(str(c.value)) for c in column_cells if c.value is not None), default=8)
        ws.column_dimensions[column_cells[0].column_letter].width = min(length + 2, 40)

    buffer = io.BytesIO()
    wb.save(buffer)
    content = buffer.getvalue()
    buffer.close()
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="missions-canopee.xlsx"'},
    )


# ---------------------------------------------------------------------------
# Export "routing" en PDF — programme des techniciens (missions en cours).
# Design aligné sur le modèle interne, en charte verte CONTEOPRO SAV.
# ---------------------------------------------------------------------------
_MOIS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]


def _date_fr(d: date) -> str:
    return f"{d.day:02d} {_MOIS_FR[d.month - 1].capitalize()} {d.year}"


def _fmt_court(iso: str) -> str:
    try:
        d = date.fromisoformat(str(iso)[:10])
        return f"{d.day:02d}/{d.month:02d}"
    except (ValueError, TypeError):
        return str(iso or "—")


def _routing_rows(body: ExportMissionsInput) -> list[dict]:
    """Lignes du routing (client, type, dates, jours, techniciens) selon le filtre demandé."""
    if not supabase_enabled():
        if body.mode == "selection" and body.missionIds:
            wanted = set(body.missionIds)
            ms = [m for m in store.missions if m["id"] in wanted]
        elif body.mode == "period":
            ms = [m for m in store.missions if (not body.from_ or m["dateDebut"] >= body.from_) and (not body.to or m["dateFin"] <= body.to)]
        else:
            ms = list(store.missions)
        return [
            {
                "client": m["client"],
                "type": m["type"],
                "dateDebut": m["dateDebut"],
                "dateFin": m["dateFin"],
                "nombreJours": _jours_entre(m["dateDebut"], m["dateFin"]),
                "techIds": m.get("techIds", []),
                "statut": m.get("statut", ""),
            }
            for m in ms
        ]

    sb = get_supabase()
    query = sb.table("missions").select("id,type,statut,date_debut,date_fin,nombre_jours,clients(nom)")
    if body.mode == "selection" and body.missionIds:
        query = query.in_("id", body.missionIds)
    elif body.mode == "period":
        if body.from_:
            query = query.gte("date_debut", body.from_)
        if body.to:
            query = query.lte("date_fin", body.to)
    rows = query.order("date_debut").execute().data
    tech_by = _load_tech_ids(sb, [r["id"] for r in rows])
    return [
        {
            "client": (r.get("clients") or {}).get("nom", ""),
            "type": r["type"],
            "dateDebut": r["date_debut"],
            "dateFin": r["date_fin"],
            "nombreJours": r.get("nombre_jours") or _jours_entre(r["date_debut"], r["date_fin"]),
            "techIds": tech_by.get(r["id"], []),
            "statut": r.get("statut", ""),
        }
        for r in rows
    ]


@router.post("/export/pdf")
def export_missions_routing_pdf(body: ExportMissionsInput, identity: Identity = Depends(require_role("manager"))) -> Response:
    """
    Routing des techniciens en PDF (« Missions en cours ») — même filtre que
    l'export Excel (période/sélection), mais mis en forme comme le document
    interne : cartes d'indicateurs + tableau détaillé + total général.
    Colonnes Localisation / Montant laissées à compléter (non collectées en base).
    """
    rows = _routing_rows(body)

    # Indicateurs d'en-tête.
    nb_missions = len(rows)
    total_jours = sum(int(r.get("nombreJours") or 0) for r in rows)
    techs = {t for r in rows for t in r.get("techIds", [])}
    nb_techs = len(techs)

    GREEN_NIGHT = colors.HexColor("#051D15")
    GREEN_DARK = colors.HexColor("#0F4030")
    SOFT = colors.HexColor("#F4F8F5")
    LINE = colors.HexColor("#DDE7E0")
    INK = colors.HexColor("#1B2A20")
    MUTED = colors.HexColor("#6B756F")

    styles = getSampleStyleSheet()
    st_small = ParagraphStyle("small", parent=styles["Normal"], fontSize=8.5, textColor=MUTED)
    st_title = ParagraphStyle("title", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=22, textColor=GREEN_DARK, spaceAfter=2, alignment=0)
    st_sub = ParagraphStyle("sub", parent=styles["Normal"], fontSize=10, textColor=MUTED, spaceAfter=2)
    st_section = ParagraphStyle("section", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=12, textColor=GREEN_DARK)
    st_stat_num = ParagraphStyle("statnum", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=20, textColor=GREEN_DARK, alignment=TA_CENTER)
    st_stat_lbl = ParagraphStyle("statlbl", parent=styles["Normal"], fontSize=8, textColor=MUTED, alignment=TA_CENTER)
    st_cell = ParagraphStyle("cell", parent=styles["Normal"], fontSize=9, textColor=INK, alignment=TA_CENTER, leading=12)
    st_cell_l = ParagraphStyle("celll", parent=styles["Normal"], fontSize=9, textColor=INK, alignment=0, leading=12)
    st_head = ParagraphStyle("head", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=9, textColor=colors.white, alignment=TA_CENTER)
    st_total = ParagraphStyle("total", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=10, textColor=colors.white, alignment=TA_RIGHT)
    st_total_f = ParagraphStyle("totalf", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=10, textColor=colors.white, alignment=TA_CENTER)

    elements: list = []

    # En-tête : "Programme des Techniciens" | "Date : ..."
    entete = Table(
        [[Paragraph("<b>Programme des Techniciens</b>", st_small), Paragraph(f"Date : {_date_fr(date.today())}", ParagraphStyle('r', parent=st_small, alignment=TA_RIGHT))]],
        colWidths=[100 * mm, 70 * mm],
    )
    entete.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, -1), 1, GREEN_DARK), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
    elements.append(entete)
    elements.append(Spacer(1, 8))
    elements.append(Paragraph("Missions en cours", st_title))
    elements.append(Paragraph("Récapitulatif des interventions actives et budgets associés", st_sub))
    elements.append(Spacer(1, 10))

    # Cartes d'indicateurs.
    def stat(value: str, label: str):
        return Table([[Paragraph(value, st_stat_num)], [Paragraph(label, st_stat_lbl)]], colWidths=[38 * mm])

    stats = Table(
        [[stat(str(nb_missions), "Missions actives"), stat(str(total_jours), "Jours"), stat(str(nb_techs), "Techniciens"), stat("F", "Budget total (FCFA)")]],
        colWidths=[40 * mm, 40 * mm, 40 * mm, 45 * mm],
    )
    stats.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SOFT),
                ("BOX", (0, 0), (0, 0), 0.6, LINE),
                ("BOX", (1, 0), (1, 0), 0.6, LINE),
                ("BOX", (2, 0), (2, 0), 0.6, LINE),
                ("BOX", (3, 0), (3, 0), 0.6, LINE),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    elements.append(stats)
    elements.append(Spacer(1, 14))
    elements.append(Paragraph("Détail des missions", st_section))
    elements.append(Spacer(1, 6))

    # Tableau détaillé.
    header = [
        Paragraph("Client / Site", st_head),
        Paragraph("Localisation", st_head),
        Paragraph("Type d'intervention", st_head),
        Paragraph("Durée", st_head),
        Paragraph("Montant (FCFA)", st_head),
    ]
    data = [header]
    for r in rows:
        duree = f"{_fmt_court(r['dateDebut'])} → {_fmt_court(r['dateFin'])} ({int(r.get('nombreJours') or 0)} j)"
        data.append(
            [
                Paragraph((r.get("client") or "—").upper(), st_cell_l),
                Paragraph("", st_cell),  # Localisation : à compléter (non collectée)
                Paragraph(r.get("type") or "—", st_cell),
                Paragraph(duree, st_cell),
                Paragraph("", st_cell),  # Montant : à compléter
            ]
        )
    if not rows:
        data.append([Paragraph("Aucune mission pour ce filtre.", st_cell_l), Paragraph("", st_cell), Paragraph("", st_cell), Paragraph("", st_cell), Paragraph("", st_cell)])
    # Ligne TOTAL GÉNÉRAL.
    data.append([Paragraph("TOTAL GÉNÉRAL", st_total), "", "", "", Paragraph("F", st_total_f)])

    table = Table(data, colWidths=[38 * mm, 28 * mm, 44 * mm, 35 * mm, 25 * mm], repeatRows=1)
    last = len(data) - 1
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), GREEN_DARK),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("GRID", (0, 0), (-1, last - 1), 0.5, LINE),
                ("ROWBACKGROUNDS", (0, 1), (-1, last - 1), [colors.white, SOFT]),
                # Ligne total.
                ("BACKGROUND", (0, last), (-1, last), GREEN_NIGHT),
                ("SPAN", (0, last), (3, last)),
            ]
        )
    )
    elements.append(table)
    elements.append(Spacer(1, 16))
    elements.append(Paragraph("Document confidentiel — Usage interne", ParagraphStyle("foot", parent=st_small, alignment=TA_CENTER, textColor=MUTED)))

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=16 * mm, bottomMargin=14 * mm, leftMargin=20 * mm, rightMargin=20 * mm, title="Routing des techniciens")
    doc.build(elements)
    content = buffer.getvalue()
    buffer.close()
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="routing-conteopro.pdf"'},
    )
