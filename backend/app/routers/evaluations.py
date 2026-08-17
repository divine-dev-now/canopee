"""
RG14 — endpoints publics (sans authentification), consommés par la page
/evaluation/:token du web-app. Le token identifie la mission — c'est la
seule "clé" nécessaire pour lire ou soumettre l'évaluation, exactement comme
un lien de réinitialisation de mot de passe classique.

Double mode : en direct, la soumission écrit vraiment dans la table
`evaluations` (docs/database/schema.sql) — ce que le mock ne faisait pas
(TODO historique, maintenant résolu ici), consommé ensuite par
satisfaction.py::satisfaction pour l'agrégat RG31.
"""

from fastapi import APIRouter, HTTPException

from ..schemas.web import EvaluationInfo, EvaluationSubmission
from ..store import store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/evaluations", tags=["evaluations"])


@router.get("/{token}", response_model=EvaluationInfo)
def get_evaluation_info(token: str) -> EvaluationInfo:
    if not supabase_enabled():
        mission = store.find_mission_by_evaluation_token(token)
        return EvaluationInfo(
            client=mission["client"],
            titre=mission["titre"],
            date=mission["dateFin"],
            alreadySubmitted=mission["statut"] == "Clôturé",  # RG15
        )

    sb = get_supabase()
    rows = sb.table("missions").select("titre,date_fin,statut,clients(nom)").eq("evaluation_token", token).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Lien invalide.")
    row = rows[0]
    return EvaluationInfo(client=(row.get("clients") or {}).get("nom", "—"), titre=row["titre"], date=row["date_fin"], alreadySubmitted=row["statut"] == "Clôturé")


@router.post("/{token}")
def submit_evaluation(token: str, body: EvaluationSubmission) -> dict:
    if not supabase_enabled():
        mission = store.find_mission_by_evaluation_token(token)
        if mission["statut"] == "Clôturé":
            # RG15 — une seule soumission par mission, jamais un deuxième avis sur le même lien.
            raise HTTPException(status_code=409, detail="Cette évaluation a déjà été soumise.")
        mission["statut"] = "Clôturé"
        return {"ok": True}

    sb = get_supabase()
    rows = sb.table("missions").select("id,statut").eq("evaluation_token", token).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Lien invalide.")
    if rows[0]["statut"] == "Clôturé":
        raise HTTPException(status_code=409, detail="Cette évaluation a déjà été soumise.")
    mission_id = rows[0]["id"]
    sb.table("evaluations").insert({"mission_id": mission_id, "note": body.note, "commentaire": body.commentaire}).execute()
    sb.table("missions").update({"statut": "Clôturé"}).eq("id", mission_id).execute()
    return {"ok": True}
