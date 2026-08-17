"""
Agrégation RG31 (note client par technicien et par mois), PARTAGÉE entre
satisfaction.py (endpoint JSON /dashboard/satisfaction) et charts.py
(endpoint image /dashboard/charts/satisfaction) — même calcul, deux formats
de sortie différents. Lit la table `evaluations` (docs/database/schema.sql),
alimentée par evaluations.py::submit_evaluation.
"""

from collections import defaultdict

from ..supabase_client import get_supabase

_MONTH_ABBR_FR = {1: "Jan", 2: "Fév", 3: "Mar", 4: "Avr", 5: "Mai", 6: "Juin", 7: "Juil", 8: "Août", 9: "Sep", 10: "Oct", 11: "Nov", 12: "Déc"}


def month_label(year_month: str) -> str:
    return _MONTH_ABBR_FR.get(int(year_month.split("-")[1]), year_month)


def aggregate() -> tuple[list[str], dict[str, list[float]], float]:
    """(months, seriesByTech[personId] -> notes mensuelles, overallScore) à partir des évaluations réellement soumises."""
    sb = get_supabase()
    rows = sb.table("evaluations").select("note,submitted_at,missions(mission_techniciens(person_id))").execute().data
    if not rows:
        return [], {}, 0.0

    overall = sum(r["note"] for r in rows) / len(rows)

    notes_by_tech_month: dict[tuple[str, str], list[int]] = defaultdict(list)
    month_keys: list[str] = []
    for r in rows:
        month_key = str(r["submitted_at"])[:7]  # "YYYY-MM"
        if month_key not in month_keys:
            month_keys.append(month_key)
        for mt in (r.get("missions") or {}).get("mission_techniciens") or []:
            notes_by_tech_month[(mt["person_id"], month_key)].append(r["note"])
    month_keys.sort()

    series_by_tech: dict[str, list[float]] = {}
    for (person_id, month_key), notes in notes_by_tech_month.items():
        series = series_by_tech.setdefault(person_id, [0.0] * len(month_keys))
        series[month_keys.index(month_key)] = round(sum(notes) / len(notes), 2)

    return [month_label(mk) for mk in month_keys], series_by_tech, round(overall, 2)
