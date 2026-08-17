import io
import re
import time
import urllib.request
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    Image,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from ..deps import get_current_identity, require_permission, require_role
from ..notifications import create_notification
from ..schemas.web import CommentRequest, NewRapportInput, Rapport, RapportUpdateInput
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/rapports", tags=["rapports"])

# ---------------------------------------------------------------------------
# Charte CONTEOPRO SAV (verte) — alignée sur web-app/tailwind.config.ts.
# ---------------------------------------------------------------------------
GREEN_NIGHT = colors.HexColor("#051D15")
GREEN_DARK = colors.HexColor("#0F4030")
GREEN_MID = colors.HexColor("#2E7D5B")
GREEN_ACCENT = colors.HexColor("#6E9F3A")  # vert olive/lime des icônes du modèle
GREEN_SOFT = colors.HexColor("#F4F8F5")
LINE = colors.HexColor("#DDE7E0")
INK = colors.HexColor("#1B2A20")
MUTED = colors.HexColor("#6B756F")

# Bucket Supabase Storage où sont rangées les pièces jointes des rapports.
BUCKET = "rapports"

# Colonnes ajoutées par docs/database/rapport_fields.sql. Le code réessaie sans
# elles si la migration n'a pas encore été appliquée (dégradation gracieuse).
EXTENDED_FIELDS = ("contexte", "resultats", "difficultes", "competences")


def _evals_by_mission(sb, mission_ids: list[str]) -> dict[str, dict]:
    """{mission_id: {note, commentaire}} pour l'évaluation client de chaque mission."""
    ids = [i for i in {i for i in mission_ids if i}]
    if not ids:
        return {}
    rows = sb.table("evaluations").select("mission_id,note,commentaire").in_("mission_id", ids).execute().data
    # Si plusieurs évaluations pour une mission, on garde la dernière rencontrée.
    return {r["mission_id"]: {"note": r.get("note"), "commentaire": r.get("commentaire")} for r in rows}


def _row_to_rapport(row: dict, evaluation: dict | None = None) -> Rapport:
    mission_titre = (row.get("missions") or {}).get("titre", "") if isinstance(row.get("missions"), dict) else row.get("mission", "")
    piece = {"nom": row["piece_jointe_nom"], "url": row.get("piece_jointe_url") or ""} if row.get("piece_jointe_nom") else None
    # Liste des pièces jointes (jsonb `pieces_jointes`) avec repli sur l'unique legacy.
    pieces = row.get("pieces_jointes")
    if not pieces:
        pieces = [piece] if piece else []
    return Rapport(
        id=row["id"],
        technicienId=row["technicien_id"],
        mission=mission_titre,
        date=row["date_intervention"],
        dureeEffective=row["duree_effective"],
        description=row["description"],
        conclusion=row["conclusion"],
        statutValidation=row["statut_validation"],
        pieceJointe=piece,
        piecesJointes=pieces,
        contexte=row.get("contexte") or "",
        resultats=row.get("resultats") or "",
        difficultes=row.get("difficultes") or "",
        competences=row.get("competences") or "",
        evaluationNote=(evaluation or {}).get("note"),
        evaluationCommentaire=(evaluation or {}).get("commentaire"),
    )


def _is_missing_column_error(exc: Exception) -> bool:
    """Vrai si l'erreur PostgREST signale une colonne enrichie encore absente."""
    msg = str(exc).lower()
    return "pgrst204" in msg or "schema cache" in msg or "could not find" in msg or "does not exist" in msg


def _insert_rapport(sb, payload: dict) -> dict:
    try:
        return sb.table("rapports").insert(payload).execute().data[0]
    except Exception as exc:  # noqa: BLE001
        if _is_missing_column_error(exc):
            base = {k: v for k, v in payload.items() if k not in EXTENDED_FIELDS}
            return sb.table("rapports").insert(base).execute().data[0]
        raise


def _update_rapport_row(sb, rapport_id: str, payload: dict) -> list:
    try:
        return sb.table("rapports").update(payload).eq("id", rapport_id).execute().data
    except Exception as exc:  # noqa: BLE001
        if _is_missing_column_error(exc):
            base = {k: v for k, v in payload.items() if k not in EXTENDED_FIELDS}
            return sb.table("rapports").update(base).eq("id", rapport_id).execute().data
        raise


def _get_full(rapport_id: str) -> dict:
    """Vue normalisée d'un rapport pour le PDF (mission, client, rédacteur, TOUS les intervenants)."""
    if not supabase_enabled():
        rapport = store.find_rapport(rapport_id)
        mission = next((m for m in store.missions if m["titre"] == rapport["mission"]), None)
        technicien = store.find_person(rapport["technicienId"])
        intervenants = []
        if mission:
            for tid in mission.get("techIds", []):
                p = store.find_person(tid)
                if p:
                    intervenants.append(p.nom)
        return {
            **rapport,
            "client": mission["client"] if mission else "—",
            "technicienNom": technicien.nom if technicien else "—",  # rédacteur
            "intervenants": intervenants or ([technicien.nom] if technicien else []),
        }

    sb = get_supabase()
    # Sélecteur enrichi (dates réelles du cycle) avec repli si les colonnes ne
    # sont pas encore migrées (mission_motif.sql) — sinon le select embarqué casse.
    try:
        rows = (
            sb.table("rapports")
            .select("*, missions(titre, date_demarrage, date_terminaison, clients(nom)), users(nom)")
            .eq("id", rapport_id)
            .limit(1)
            .execute()
            .data
        )
    except Exception:  # noqa: BLE001
        rows = sb.table("rapports").select("*, missions(titre, clients(nom)), users(nom)").eq("id", rapport_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Rapport introuvable.")
    row = rows[0]
    mission_info = row.get("missions") or {}
    client_info = mission_info.get("clients") or {}
    person_info = row.get("users") or {}
    mission_id = row.get("mission_id")
    evaluation = _evals_by_mission(sb, [mission_id]).get(mission_id) if mission_id else None
    rapport = _row_to_rapport(row, evaluation).model_dump()

    # Tous les techniciens ayant participé à la mission (pas seulement le rédacteur).
    intervenants: list[str] = []
    if mission_id:
        links = sb.table("mission_techniciens").select("person_id").eq("mission_id", mission_id).execute().data
        person_ids = [l["person_id"] for l in links]
        if person_ids:
            people = sb.table("users").select("id,nom").in_("id", person_ids).execute().data
            noms_by_id = {p["id"]: p["nom"] for p in people}
            intervenants = [noms_by_id[pid] for pid in person_ids if pid in noms_by_id]
    redacteur = person_info.get("nom", "—")
    return {
        **rapport,
        "client": client_info.get("nom", "—"),
        "technicienNom": redacteur,  # rédacteur du rapport
        "intervenants": intervenants or ([redacteur] if redacteur and redacteur != "—" else []),
        # Période RÉELLE d'intervention (mise « En cours » -> mise « Terminé »).
        "periodeReelleDebut": (str(mission_info.get("date_demarrage"))[:10] if mission_info.get("date_demarrage") else None),
        "periodeReelleFin": (str(mission_info.get("date_terminaison"))[:10] if mission_info.get("date_terminaison") else None),
    }


@router.get("", response_model=list[Rapport])
def list_rapports(identity: Identity = Depends(get_current_identity)) -> list[Rapport]:
    if not supabase_enabled():
        return [Rapport(**r) for r in store.rapports]
    sb = get_supabase()
    rows = sb.table("rapports").select("*, missions(titre)").order("created_at", desc=True).execute().data
    evals = _evals_by_mission(sb, [r.get("mission_id") for r in rows])
    return [_row_to_rapport(r, evals.get(r.get("mission_id"))) for r in rows]


@router.post("", response_model=Rapport)
def create_rapport(body: NewRapportInput, identity: Identity = Depends(require_role("technicien"))) -> Rapport:
    #  seul un technicien assigné à la mission concernée peut en rédiger le rapport.
    if not supabase_enabled():
        assigned = any(m["titre"] == body.mission and identity.id in m["techIds"] for m in store.missions)
        if not assigned:
            raise HTTPException(status_code=403, detail="Vous n'êtes pas assigné à cette mission.")
        if any(r["mission"] == body.mission and r["technicienId"] == identity.id for r in store.rapports):
            raise HTTPException(status_code=409, detail="Vous avez déjà rédigé un rapport pour cette mission.")
        rapport = {
            "id": f"r{int(time.time() * 1000)}",
            "technicienId": identity.id,
            "mission": body.mission,
            "date": body.dateIntervention or date.today().isoformat(),
            "dureeEffective": body.dureeEffective,
            "description": body.description,
            "conclusion": body.conclusion,
            "statutValidation": "En attente de validation",
            "pieceJointe": None,
            "contexte": body.contexte,
            "resultats": body.resultats,
            "difficultes": body.difficultes,
            "competences": body.competences,
        }
        store.rapports.insert(0, rapport)
        return Rapport(**rapport)

    sb = get_supabase()
    mission_rows = sb.table("missions").select("id").eq("titre", body.mission).limit(1).execute().data
    if not mission_rows:
        raise HTTPException(status_code=404, detail="Mission introuvable.")
    mission_id = mission_rows[0]["id"]
    assigned = (
        sb.table("mission_techniciens").select("person_id").eq("mission_id", mission_id).eq("person_id", identity.id).limit(1).execute().data
    )
    if not assigned:
        raise HTTPException(status_code=403, detail="Vous n'êtes pas assigné à cette mission.")
    # Un seul rapport par mission et par technicien (cohérent avec le filtrage
    # du formulaire : une mission déjà rapportée disparaît de la liste).
    existing = sb.table("rapports").select("id").eq("mission_id", mission_id).eq("technicien_id", identity.id).limit(1).execute().data
    if existing:
        raise HTTPException(status_code=409, detail="Vous avez déjà rédigé un rapport pour cette mission.")

    row = _insert_rapport(
        sb,
        {
            "technicien_id": identity.id,
            "mission_id": mission_id,
            "date_intervention": body.dateIntervention or date.today().isoformat(),
            "duree_effective": body.dureeEffective,
            "description": body.description,
            "conclusion": body.conclusion,
            "contexte": body.contexte,
            "resultats": body.resultats,
            "difficultes": body.difficultes,
            "competences": body.competences,
        },
    )
    # Notifie les managers qu'un rapport attend leur validation .
    create_notification(
        recipient_role="manager",
        type="rapport_soumis",
        title="Nouveau rapport à valider",
        body=f"{identity.nom} a soumis un rapport pour « {body.mission} ».",
        mission_id=mission_id,
    )
    return _row_to_rapport({**row, "missions": {"titre": body.mission}})


@router.patch("/{rapport_id}", response_model=Rapport)
def update_rapport(rapport_id: str, body: RapportUpdateInput, identity: Identity = Depends(require_role("technicien"))) -> Rapport:
    """ modification par le technicien auteur, uniquement tant que le rapport n'est pas encore validé."""
    if not supabase_enabled():
        rapport = store.find_rapport(rapport_id)
        if rapport["technicienId"] != identity.id:
            raise HTTPException(status_code=403, detail="Vous n'êtes pas l'auteur de ce rapport.")
        if rapport["statutValidation"] == "Validé":
            raise HTTPException(status_code=409, detail="Ce rapport est déjà validé, il ne peut plus être modifié.")
        rapport["dureeEffective"] = body.dureeEffective
        rapport["description"] = body.description
        rapport["conclusion"] = body.conclusion
        rapport["contexte"] = body.contexte
        rapport["resultats"] = body.resultats
        rapport["difficultes"] = body.difficultes
        rapport["competences"] = body.competences
        return Rapport(**rapport)

    sb = get_supabase()
    rows = sb.table("rapports").select("technicien_id,statut_validation").eq("id", rapport_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Rapport introuvable.")
    if rows[0]["technicien_id"] != identity.id:
        raise HTTPException(status_code=403, detail="Vous n'êtes pas l'auteur de ce rapport.")
    if rows[0]["statut_validation"] == "Validé":
        raise HTTPException(status_code=409, detail="Ce rapport est déjà validé, il ne peut plus être modifié.")
    row = _update_rapport_row(
        sb,
        rapport_id,
        {
            "duree_effective": body.dureeEffective,
            "description": body.description,
            "conclusion": body.conclusion,
            "contexte": body.contexte,
            "resultats": body.resultats,
            "difficultes": body.difficultes,
            "competences": body.competences,
        },
    )[0]
    mission_titre = sb.table("missions").select("titre").eq("id", row["mission_id"]).limit(1).execute().data[0]["titre"]
    return _row_to_rapport({**row, "missions": {"titre": mission_titre}})


@router.patch("/{rapport_id}/valider", response_model=Rapport)
def valider_rapport(rapport_id: str, identity: Identity = Depends(require_permission("rapports.valider"))) -> Rapport:
    """ validation par le manager, statut visible ensuite par le technicien auteur."""
    if not supabase_enabled():
        rapport = store.find_rapport(rapport_id)
        rapport["statutValidation"] = "Validé"
        return Rapport(**rapport)

    sb = get_supabase()
    existing = sb.table("rapports").select("mission_id,technicien_id").eq("id", rapport_id).limit(1).execute().data
    if not existing:
        raise HTTPException(status_code=404, detail="Rapport introuvable.")
    mission_id = existing[0]["mission_id"]
    # GATE : le rapport ne peut être validé que si le client a évalué la mission.
    if not _evals_by_mission(sb, [mission_id]).get(mission_id):
        raise HTTPException(
            status_code=409,
            detail="Le client n'a pas encore évalué cette mission — la validation du rapport nécessite son évaluation.",
        )
    row = (
        sb.table("rapports")
        .update({"statut_validation": "Validé", "validated_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", rapport_id)
        .execute()
        .data
    )
    if not row:
        raise HTTPException(status_code=404, detail="Rapport introuvable.")
    tech_id = row[0]["technicien_id"]
    mission_rows = sb.table("missions").select("titre,statut").eq("id", mission_id).limit(1).execute().data
    mission_titre = mission_rows[0]["titre"] if mission_rows else ""
    # un rapport validé fait passer la mission à "Terminé" (prête pour le
    # lien d'évaluation), tant qu'elle n'est pas déjà en aval du cycle.
    if mission_rows and mission_rows[0]["statut"] in ("Planifié", "En cours"):
        sb.table("missions").update({"statut": "Terminé"}).eq("id", mission_id).execute()
    # Notifie le technicien auteur que son rapport est validé.
    create_notification(
        recipient_id=tech_id,
        type="rapport_valide",
        title="Rapport validé",
        body=f"Votre rapport pour « {mission_titre} » a été validé par le manager.",
        mission_id=mission_id,
    )
    return _row_to_rapport({**row[0], "missions": {"titre": mission_titre}})


@router.post("/{rapport_id}/envoyer-email")
def envoyer_rapport_email(rapport_id: str, body: CommentRequest, identity: Identity = Depends(require_role("technicien"))) -> dict:
    """
     transfert par email, fait par le technicien auteur, saisie
    libre du/des destinataires (réutilise CommentRequest.text pour porter la
    liste d'emails — pas de vrai envoi ici, comme /missions/export).
    """
    if not supabase_enabled():
        store.find_rapport(rapport_id)
    else:
        sb = get_supabase()
        if not sb.table("rapports").select("id").eq("id", rapport_id).limit(1).execute().data:
            raise HTTPException(status_code=404, detail="Rapport introuvable.")
    # TODO backend  : envoi effectif via Resend/SMTP vers body.text (emails séparés par virgule).
    return {"ok": True}


# ---------------------------------------------------------------------------
# Pièce jointe → Supabase Storage (bucket public « rapports »).
# ---------------------------------------------------------------------------
def _safe_name(name: str) -> str:
    """Nom de fichier assaini pour une clé Storage (pas d'espaces/accents exotiques)."""
    name = name.strip().replace(" ", "_")
    return re.sub(r"[^A-Za-z0-9._-]", "", name) or "fichier"


def _ensure_bucket(sb) -> None:
    """Crée le bucket public « rapports » s'il n'existe pas déjà (idempotent)."""
    try:
        buckets = sb.storage.list_buckets()
        names = {getattr(b, "name", None) or (b.get("name") if isinstance(b, dict) else None) for b in buckets}
        if BUCKET in names:
            return
    except Exception:  # noqa: BLE001 — on tente quand même la création ci-dessous
        pass
    try:
        sb.storage.create_bucket(BUCKET, options={"public": True})
    except Exception:  # noqa: BLE001 — existe déjà / course entre requêtes
        pass


@router.patch("/{rapport_id}/piece-jointe", response_model=Rapport)
async def joindre_piece(rapport_id: str, identity: Identity = Depends(require_role("technicien")), file: UploadFile | None = None) -> Rapport:
    """Pièce jointe (photo/PDF) du technicien auteur, réellement stockée dans Supabase Storage."""
    if file is None:
        raise HTTPException(status_code=400, detail="Aucun fichier reçu.")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Fichier vide.")
    filename = file.filename or "image"
    content_type = file.content_type or "application/octet-stream"
    # Uniquement des images (le rapport les affiche/embed comme images).
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Seules les images sont acceptées comme pièce jointe.")

    if not supabase_enabled():
        # Mode démo : pas de vrai stockage, on garde juste le nom (max 3).
        rapport = store.find_rapport(rapport_id)
        current = rapport.get("piecesJointes") or ([rapport["pieceJointe"]] if rapport.get("pieceJointe") else [])
        if len(current) >= 3:
            raise HTTPException(status_code=400, detail="Maximum 3 pièces jointes par rapport.")
        current = current + [{"nom": filename, "url": ""}]
        rapport["piecesJointes"] = current
        rapport["pieceJointe"] = current[0]
        return Rapport(**rapport)

    sb = get_supabase()
    # Pièces jointes existantes (repli sur l'unique legacy si colonne absente) + limite à 3.
    try:
        cur = sb.table("rapports").select("pieces_jointes,piece_jointe_nom,piece_jointe_url").eq("id", rapport_id).limit(1).execute().data
    except Exception:  # noqa: BLE001 — colonne pieces_jointes absente
        cur = sb.table("rapports").select("piece_jointe_nom,piece_jointe_url").eq("id", rapport_id).limit(1).execute().data
    if not cur:
        raise HTTPException(status_code=404, detail="Rapport introuvable.")
    row0 = cur[0]
    existing = row0.get("pieces_jointes") or (
        [{"nom": row0["piece_jointe_nom"], "url": row0.get("piece_jointe_url") or ""}] if row0.get("piece_jointe_nom") else []
    )
    if len(existing) >= 3:
        raise HTTPException(status_code=400, detail="Maximum 3 pièces jointes par rapport.")

    _ensure_bucket(sb)
    path = f"{rapport_id}/{int(time.time())}_{_safe_name(filename)}"
    try:
        sb.storage.from_(BUCKET).upload(path, data, {"content-type": content_type, "upsert": "true"})
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=502, detail="Échec de l'envoi du fichier vers le stockage.")
    public_url = sb.storage.from_(BUCKET).get_public_url(path)

    updated = existing + [{"nom": filename, "url": public_url}]
    payload = {"piece_jointe_nom": updated[0]["nom"], "piece_jointe_url": updated[0]["url"]}
    try:
        sb.table("rapports").update({**payload, "pieces_jointes": updated}).eq("id", rapport_id).execute()
    except Exception:  # noqa: BLE001 — colonne pieces_jointes absente : on garde au moins le legacy
        sb.table("rapports").update(payload).eq("id", rapport_id).execute()

    full = sb.table("rapports").select("*, missions(titre)").eq("id", rapport_id).limit(1).execute().data[0]
    return _row_to_rapport(full)


# ---------------------------------------------------------------------------
# PDF « Rapport de mission » — design aligné sur le modèle CONTEOPRO SAV.
# ---------------------------------------------------------------------------
def _para_styles() -> dict:
    styles = getSampleStyleSheet()
    return {
        "cover_title": ParagraphStyle("CoverTitle", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=40, leading=40, textColor=INK, spaceAfter=0),
        "cover_title_green": ParagraphStyle("CoverTitleGreen", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=40, leading=42, textColor=GREEN_MID, spaceAfter=6),
        "cover_sub": ParagraphStyle("CoverSub", parent=styles["Normal"], fontSize=11, leading=16, textColor=MUTED),
        "meta_label": ParagraphStyle("MetaLabel", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=8, leading=11, textColor=GREEN_DARK),
        "meta_value": ParagraphStyle("MetaValue", parent=styles["Normal"], fontSize=10.5, leading=13, textColor=INK),
        "toc_num": ParagraphStyle("TocNum", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=9, textColor=colors.white, alignment=TA_CENTER),
        "toc_title": ParagraphStyle("TocTitle", parent=styles["Normal"], fontSize=11, leading=15, textColor=INK),
        "section_num": ParagraphStyle("SectionNum", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=13, textColor=colors.white, alignment=TA_CENTER),
        "section_title": ParagraphStyle("SectionTitle", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=14, leading=17, textColor=GREEN_DARK, spaceBefore=0, spaceAfter=0),
        "h_big": ParagraphStyle("HBig", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=20, leading=24, textColor=GREEN_DARK, alignment=TA_CENTER),
        "body": ParagraphStyle("Body", parent=styles["Normal"], fontSize=10.5, leading=15.5, textColor=INK, spaceAfter=4),
        "body_muted": ParagraphStyle("BodyMuted", parent=styles["Normal"], fontSize=10, leading=14, textColor=MUTED),
        "bullet": ParagraphStyle("Bullet", parent=styles["Normal"], fontSize=10.5, leading=15, textColor=INK, leftIndent=16, spaceAfter=3),
        "subhead": ParagraphStyle("Subhead", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=11, leading=15, textColor=GREEN_MID, spaceBefore=6, spaceAfter=3),
    }


def _esc(text: str) -> str:
    return (text or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")


def _section_header(num: int, title: str, st: dict) -> Table:
    """Badge numéroté vert + titre de section (façon modèle)."""
    badge = Paragraph(f"{num:02d}", st["section_num"])
    badge_cell = Table([[badge]], colWidths=[13 * mm], rowHeights=[13 * mm])
    badge_cell.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), GREEN_DARK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("ROUNDEDCORNERS", [3, 3, 3, 3]),
            ]
        )
    )
    header = Table([[badge_cell, Paragraph(title.upper(), st["section_title"])]], colWidths=[16 * mm, 150 * mm])
    header.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LEFTPADDING", (1, 0), (1, 0), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 8)]))
    return header


def _bullets(text: str, st: dict) -> list:
    """Découpe un texte multi-lignes en puces à coche verte (résultats, compétences…)."""
    out = []
    for line in [l.strip() for l in (text or "").splitlines() if l.strip()]:
        out.append(Paragraph(f'<font color="#6E9F3A">✓</font>&nbsp;&nbsp;{_esc(line)}', st["bullet"]))
    return out


def _prose(text: str, st: dict) -> list:
    text = (text or "").strip()
    if not text:
        return [Paragraph("<i>Non renseigné.</i>", st["body_muted"])]
    return [Paragraph(_esc(text), st["body"])]


def _cover_page(canvas, doc):
    """Bandeau vert supérieur + logo texte + pied de page (page de garde)."""
    w, h = A4
    canvas.saveState()
    # Bande verte supérieure.
    canvas.setFillColor(GREEN_DARK)
    canvas.rect(0, h - 62 * mm, w, 62 * mm, fill=1, stroke=0)
    canvas.setFillColor(GREEN_NIGHT)
    canvas.rect(0, h - 62 * mm, 70 * mm, 62 * mm, fill=1, stroke=0)
    # Logo / wordmark.
    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 22)
    canvas.drawString(20 * mm, h - 30 * mm, "CONTEOPRO")
    canvas.setFont("Helvetica-Bold", 15)
    canvas.setFillColor(GREEN_ACCENT)
    canvas.drawString(20 * mm, h - 38 * mm, "SAV")
    canvas.setFillColor(colors.HexColor("#BFD8C6"))
    canvas.setFont("Helvetica", 9)
    canvas.drawString(20 * mm, h - 45 * mm, "Solutions  ·  Assistance  ·  Valeur")
    _footer(canvas, doc)
    canvas.restoreState()


def _content_page(canvas, doc):
    """Filet vert en haut + pied de page numéroté (pages de contenu)."""
    w, h = A4
    canvas.saveState()
    canvas.setFillColor(GREEN_DARK)
    canvas.rect(0, h - 6 * mm, w, 6 * mm, fill=1, stroke=0)
    canvas.setFillColor(GREEN_ACCENT)
    canvas.rect(0, h - 6 * mm, 40 * mm, 6 * mm, fill=1, stroke=0)
    _footer(canvas, doc)
    canvas.restoreState()


def _footer(canvas, doc):
    w, _h = A4
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.6)
    canvas.line(20 * mm, 12 * mm, w - 20 * mm, 12 * mm)
    canvas.setFillColor(MUTED)
    canvas.setFont("Helvetica-Bold", 8)
    canvas.drawString(20 * mm, 7 * mm, "CONTEOPRO SAV")
    # Onglet vert avec le numéro de page (le n° suit le folio reportlab).
    num = f"{doc.page - 1:02d}"  # la couverture = 00
    canvas.setFillColor(GREEN_DARK)
    canvas.rect(w - 32 * mm, 5.5 * mm, 12 * mm, 5.5 * mm, fill=1, stroke=0)
    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 8)
    canvas.drawCentredString(w - 26 * mm, 7 * mm, num)
    canvas.restoreState()


def _download_bytes(url: str) -> bytes | None:
    try:
        with urllib.request.urlopen(url, timeout=8) as resp:  # noqa: S310 — URL Supabase de confiance
            return resp.read()
    except Exception:  # noqa: BLE001
        return None


@router.get("/{rapport_id}/pdf")
def rapport_pdf(rapport_id: str, identity: Identity = Depends(get_current_identity)) -> Response:
    """Rapport de mission mis en forme (PDF multi-pages) au design CONTEOPRO SAV."""
    rapport = _get_full(rapport_id)
    st = _para_styles()

    buffer = io.BytesIO()
    doc = BaseDocTemplate(buffer, pagesize=A4, title=f"Rapport de mission {str(rapport['id']).upper()}")
    w, h = A4
    cover_frame = Frame(20 * mm, 15 * mm, w - 40 * mm, h - 62 * mm - 20 * mm, id="cover")
    content_frame = Frame(20 * mm, 15 * mm, w - 40 * mm, h - 6 * mm - 20 * mm, id="content")
    doc.addPageTemplates(
        [
            PageTemplate(id="cover", frames=[cover_frame], onPage=_cover_page),
            PageTemplate(id="content", frames=[content_frame], onPage=_content_page),
        ]
    )

    ref = str(rapport["id"]).upper()
    client = rapport["client"]
    tech = rapport["technicienNom"]  # rédacteur du rapport
    intervenants = rapport.get("intervenants") or ([tech] if tech and tech != "—" else [])
    intervenants_txt = ", ".join(intervenants) if intervenants else "—"

    # ---- Page de garde ---------------------------------------------------
    story: list = [Spacer(1, 18 * mm)]
    story.append(Paragraph("RAPPORT", st["cover_title"]))
    story.append(Paragraph("DE MISSION", st["cover_title_green"]))
    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph(f"Intervention réalisée au sein de <b>{_esc(client)}</b>", st["cover_sub"]))
    story.append(Spacer(1, 12 * mm))

    meta = [
        ("INTERVENANT(S)", intervenants_txt),
        ("RÉDIGÉ PAR", tech),
        ("ÉTABLISSEMENT", client),
        ("PÉRIODE DE MISSION", rapport["date"]),
        ("DURÉE EFFECTIVE", rapport["dureeEffective"] or "—"),
        ("RÉFÉRENCE", ref),
        ("STATUT", rapport["statutValidation"]),
    ]
    meta_rows = [[Paragraph(lbl, st["meta_label"]), Paragraph(_esc(val), st["meta_value"])] for lbl, val in meta]
    meta_table = Table(meta_rows, colWidths=[50 * mm, 105 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LINEBELOW", (0, 0), (-1, -1), 0.6, LINE),
            ]
        )
    )
    story.append(meta_table)
    story.append(NextPageTemplate("content"))
    story.append(PageBreak())

    # ---- Construction des sections (dynamique -> alimente le sommaire) ----
    def intro_block() -> list:
        txt = (
            f"Ce rapport présente les différentes activités réalisées dans le cadre de la mission "
            f"« {_esc(rapport['mission'])} » menée au sein de {_esc(client)}. Il met en évidence les "
            f"travaux effectués, les résultats obtenus, les compétences mises en œuvre ainsi que les "
            f"difficultés rencontrées et les solutions apportées."
        )
        return [Paragraph(txt, st["body"])]

    def structure_block() -> list:
        rows = [
            [Paragraph("Établissement", st["meta_label"]), Paragraph(_esc(client), st["meta_value"])],
            [Paragraph("Intervenant(s)", st["meta_label"]), Paragraph(_esc(intervenants_txt), st["meta_value"])],
            [Paragraph("Rédigé par", st["meta_label"]), Paragraph(_esc(tech), st["meta_value"])],
            [Paragraph("Mission", st["meta_label"]), Paragraph(_esc(rapport["mission"]), st["meta_value"])],
        ]
        t = Table(rows, colWidths=[45 * mm, 110 * mm])
        t.setStyle(TableStyle([("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6), ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE)]))
        return [t]

    def deroulement_block() -> list:
        # Période RÉELLE (mise « En cours » -> « Terminé ») si disponible, sinon
        # la date d'intervention saisie dans le rapport.
        deb = rapport.get("periodeReelleDebut")
        fin = rapport.get("periodeReelleFin")
        periode = f"{deb} → {fin}" if (deb or fin) else rapport["date"]
        rows = [
            [Paragraph("Période d'intervention", st["meta_label"]), Paragraph(_esc(periode), st["meta_value"])],
            [Paragraph("Durée effective", st["meta_label"]), Paragraph(_esc(rapport["dureeEffective"] or "—"), st["meta_value"])],
        ]
        t = Table(rows, colWidths=[45 * mm, 110 * mm])
        t.setStyle(TableStyle([("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6), ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE)]))
        return [t]

    def annexes_block() -> list:
        pieces = rapport.get("piecesJointes") or ([rapport["pieceJointe"]] if rapport.get("pieceJointe") else [])
        if not pieces:
            return [Paragraph("<i>Aucune pièce jointe.</i>", st["body_muted"])]
        out = []
        for piece in pieces[:3]:  # max 3 images
            out.append(Paragraph(f"Pièce jointe : <b>{_esc(piece.get('nom', ''))}</b>", st["body"]))
            url = piece.get("url")
            if url:
                raw = _download_bytes(url)
                if raw:
                    try:
                        reader = ImageReader(io.BytesIO(raw))
                        iw, ih = reader.getSize()
                        ratio = min((150 * mm) / iw, (130 * mm) / ih)  # un peu plus petit : plusieurs images
                        out.append(Spacer(1, 4))
                        out.append(Image(io.BytesIO(raw), width=iw * ratio, height=ih * ratio))
                        out.append(Spacer(1, 8))
                    except Exception:  # noqa: BLE001 — fichier non-image : on ne montre que le nom
                        pass
        return out

    # (titre, flowables). Les sections optionnelles vides sont ignorées.
    sections: list[tuple[str, list]] = [
        ("Introduction", intro_block()),
    ]
    if rapport["contexte"].strip():
        sections.append(("Contexte et objectifs", _prose(rapport["contexte"], st)))
    sections.append(("Présentation de la structure", structure_block()))
    sections.append(("Déroulement de la mission", deroulement_block()))
    sections.append(("Travaux réalisés", _prose(rapport["description"], st)))
    if rapport["resultats"].strip():
        sections.append(("Résultats obtenus", _bullets(rapport["resultats"], st) or _prose(rapport["resultats"], st)))
    if rapport["difficultes"].strip():
        sections.append(("Difficultés rencontrées et solutions apportées", _prose(rapport["difficultes"], st)))
    if rapport["competences"].strip():
        sections.append(("Compétences acquises", _bullets(rapport["competences"], st) or _prose(rapport["competences"], st)))
    sections.append(("Bilan et conclusion", _prose(rapport["conclusion"], st)))

    # Évaluation client (si le client a répondu) : note + commentaire.
    eval_note = rapport.get("evaluationNote")
    eval_comment = rapport.get("evaluationCommentaire")
    if eval_note is not None or (eval_comment and str(eval_comment).strip()):
        eval_flow = []
        if eval_note is not None:
            etoiles = "★" * int(eval_note) + "☆" * (5 - int(eval_note))
            eval_flow.append(Paragraph(f'<font color="#6E9F3A">{etoiles}</font>&nbsp;&nbsp;<b>{eval_note}/5</b>', st["body"]))
        if eval_comment and str(eval_comment).strip():
            eval_flow.append(Paragraph(f'« {_esc(str(eval_comment))} »', st["body"]))
        sections.append(("Évaluation client", eval_flow))

    sections.append(("Annexes", annexes_block()))

    # ---- Sommaire --------------------------------------------------------
    story.append(Paragraph("SOMMAIRE", st["h_big"]))
    story.append(Spacer(1, 8 * mm))
    toc_rows = []
    for i, (title, _flow) in enumerate(sections, start=1):
        num_badge = Table([[Paragraph(f"{i:02d}", st["toc_num"])]], colWidths=[9 * mm], rowHeights=[9 * mm])
        num_badge.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), GREEN_DARK), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("ALIGN", (0, 0), (-1, -1), "CENTER")]))
        toc_rows.append([num_badge, Paragraph(title, st["toc_title"]), Paragraph(f"{i:02d}", st["toc_title"])])
    toc = Table(toc_rows, colWidths=[12 * mm, 130 * mm, 13 * mm])
    toc.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LINEBELOW", (1, 0), (-1, -1), 0.5, LINE),
                ("ALIGN", (2, 0), (2, -1), "RIGHT"),
                ("TEXTCOLOR", (2, 0), (2, -1), MUTED),
            ]
        )
    )
    story.append(toc)
    story.append(PageBreak())

    # ---- Sections --------------------------------------------------------
    for i, (title, flow) in enumerate(sections, start=1):
        story.append(_section_header(i, title, st))
        story.append(Spacer(1, 2 * mm))
        story.extend(flow)
        story.append(Spacer(1, 8 * mm))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return Response(content=pdf_bytes, media_type="application/pdf")
