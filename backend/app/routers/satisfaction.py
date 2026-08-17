from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Depends

from ..data.seed import MONTHS, SATISFACTION
from ..deps import get_current_identity, require_role
from ..repositories import satisfaction as satisfaction_repo
from ..schemas.web import DevTicketStats, SatisfactionData
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/satisfaction", response_model=SatisfactionData)
def satisfaction(identity: Identity = Depends(get_current_identity)) -> SatisfactionData:
    # Lecture ouverte à tout utilisateur authentifié : le manager voit toutes
    # les courbes, le technicien filtre la sienne côté frontend (par son UUID).
    """
    RG31. En direct, agrège les vraies notes soumises via /evaluations/{token}
    (table `evaluations`, voir repositories/satisfaction.py) — contrairement
    au mock qui reste sur la série statique de seed.py (TODO historique,
    résolu ici). Note : avant toute évaluation réellement soumise, cet
    endpoint renvoie des séries vides — attendu sur un projet Supabase neuf.
    """
    if not supabase_enabled():
        latest = [series[-1] for series in SATISFACTION.values()]
        overall = sum(latest) / len(latest)
        return SatisfactionData(months=MONTHS, seriesByTech=SATISFACTION, overallScore=overall)

    months, series_by_tech, overall = satisfaction_repo.aggregate()
    return SatisfactionData(months=months or MONTHS, seriesByTech=series_by_tech, overallScore=overall)


@router.get("/dev-ticket-stats", response_model=DevTicketStats)
def dev_ticket_stats(identity: Identity = Depends(require_role("manager"))) -> DevTicketStats:
    """RG29/30/32 — calculés sur la ressource fusionnée des tickets de retour développeur."""
    if not supabase_enabled():
        tickets = list(store.ext_tickets.values())
        validated = [t for t in tickets if t["statut"] == "Validé"]

        # RG29 : délai moyen création -> validation, en jours.
        durations = []
        for t in validated:
            validated_entry = next((h for h in reversed(t["historique"]) if "validé" in h["action"]), None)
            if not validated_entry:
                continue
            start = date.fromisoformat(t["dateCreation"][:10])
            end = date.fromisoformat(validated_entry["date"][:10])
            durations.append(max(0, (end - start).days))
        temps_moyen = round(sum(durations) / len(durations), 1) if durations else 0.0

        # RG30 : validé sans jamais avoir été renvoyé en correction (RG20 "renvoyer").
        first_time_right = sum(1 for t in validated if not any("renvoyé" in h["action"] for h in t["historique"]))
        taux = round((first_time_right / len(validated)) * 100, 1) if validated else 0.0

        # RG32 : charge en cours (tout ce qui n'est pas encore "Validé"), par développeur.
        charge: dict[str, int] = {}
        for t in tickets:
            if t["statut"] != "Validé":
                charge[t["assigneA"]] = charge.get(t["assigneA"], 0) + 1

        return DevTicketStats(tempsMoyenTraitement=temps_moyen, tauxValidationPremierCoup=taux, chargeParDeveloppeur=charge)

    sb = get_supabase()
    tickets = sb.table("dev_tickets").select("id,statut,date_creation,assigne_a_id").execute().data
    validated_ids = [t["id"] for t in tickets if t["statut"] == "Validé"]

    history_by_ticket: dict[str, list[dict]] = defaultdict(list)
    if validated_ids:
        rows = sb.table("dev_ticket_history").select("dev_ticket_id,action,created_at").in_("dev_ticket_id", validated_ids).order("created_at").execute().data
        for h in rows:
            history_by_ticket[h["dev_ticket_id"]].append(h)

    durations = []
    first_time_right = 0
    validated_count = 0
    for t in tickets:
        if t["statut"] != "Validé":
            continue
        validated_count += 1
        hist = history_by_ticket.get(t["id"], [])
        validated_entry = next((h for h in reversed(hist) if "validé" in h["action"]), None)
        if validated_entry:
            start = date.fromisoformat(str(t["date_creation"])[:10])
            end = date.fromisoformat(str(validated_entry["created_at"])[:10])
            durations.append(max(0, (end - start).days))
        if not any("renvoyé" in h["action"] for h in hist):
            first_time_right += 1
    temps_moyen = round(sum(durations) / len(durations), 1) if durations else 0.0
    taux = round((first_time_right / validated_count) * 100, 1) if validated_count else 0.0

    names = {p["id"]: p["nom"] for p in sb.table("users").select("id,nom").execute().data}
    charge: dict[str, int] = {}
    for t in tickets:
        if t["statut"] != "Validé":
            dev_nom = names.get(t["assigne_a_id"], t["assigne_a_id"])
            charge[dev_nom] = charge.get(dev_nom, 0) + 1

    return DevTicketStats(tempsMoyenTraitement=temps_moyen, tauxValidationPremierCoup=taux, chargeParDeveloppeur=charge)
