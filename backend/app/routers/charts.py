"""
Diagrammes du dashboard — générés CÔTÉ SERVEUR avec matplotlib pour un rendu
professionnel et homogène, quel que soit le navigateur.

Architecture : le frontend n'embarque aucune bibliothèque de graphiques ; il
affiche simplement l'image (SVG ou PNG) renvoyée par ces endpoints, avec son
jeton en Bearer comme pour n'importe quel appel API (voir
web-app/src/api/charts.ts). Le SVG est le format par défaut : vectoriel, il
reste net à toutes les tailles d'écran (cohérent avec le travail responsive).

Quatre diagrammes :
  - GET /dashboard/charts/satisfaction            (manager : tous les techniciens ; technicien : sa propre courbe) — RG31
  - GET /dashboard/charts/tickets-mensuels        (développeur : ses tickets validés par mois)
  - GET /dashboard/charts/tickets-par-technicien  (manager : tickets de retour dev créés par technicien)
  - GET /dashboard/charts/charge-travail          (manager : missions/tickets par semaine)

Double mode (voir supabase_client.py) : en direct, les données viennent des
mêmes tables que les endpoints JSON correspondants (satisfaction.py,
ext_tickets.py, missions.py) — seule la source change, pas le dessin. Les
couleurs par personne (fixes dans data/seed.py pour le mock) n'existent pas
en base : une palette cyclique est générée à la place en direct.
"""

import io
import math
from collections import defaultdict
from datetime import date

import matplotlib

# Backend "Agg" obligatoire AVANT l'import de pyplot : pas d'écran sur un
# serveur, on ne fait que produire des images en mémoire.
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402  (l'import doit suivre matplotlib.use)
from fastapi import APIRouter, Depends, HTTPException, Response  # noqa: E402

from ..data.seed import MONTHS, SATISFACTION, TECHS  # noqa: E402
from ..deps import get_current_identity, require_role  # noqa: E402
from ..repositories import satisfaction as satisfaction_repo  # noqa: E402
from ..store import Identity, store  # noqa: E402
from ..supabase_client import get_supabase, supabase_enabled  # noqa: E402

router = APIRouter(prefix="/dashboard/charts", tags=["charts"])

# Palette Canopée — mêmes couleurs que le frontend pour une identité visuelle cohérente.
BRAND_DEEP = "#7A1E35"
BRAND_PALE = "#C97F91"
INK_MUTED = "#6B756F"
GRID = "#EEF1EE"
AXIS = "#D9E0DA"
# Cyclique, utilisée en direct où les couleurs par personne ne sont pas stockées en base.
_PALETTE = ["#7A1E35", "#B23A55", "#C97F91", "#C9A227", "#B2703D", "#5C7A5A", "#8A6FA3"]


def _color_for(index: int) -> str:
    return _PALETTE[index % len(_PALETTE)]


def _week_of(date_str: str) -> int:
    """Numéro de semaine — même formule que web-app/src/pages/manager/DashboardPage.tsx::weekOf, pour rester cohérent avec le repli local."""
    d = date.fromisoformat(date_str[:10])
    first = date(d.year, 1, 1)
    days = (d - first).days
    first_day = first.isoweekday() % 7  # 0 = dimanche ... 6 = samedi, comme JS Date.getDay()
    return math.ceil((days + first_day + 1) / 7)


def _style_axes(ax) -> None:
    """Style commun « épuré » : pas de cadre, grille horizontale discrète, ticks gris doux."""
    ax.set_facecolor("none")
    for side in ("top", "right", "left"):
        ax.spines[side].set_visible(False)
    ax.spines["bottom"].set_color(AXIS)
    ax.grid(axis="y", color=GRID, linewidth=1)
    ax.set_axisbelow(True)  # la grille derrière les courbes, pas devant
    ax.tick_params(colors=INK_MUTED, labelsize=9, length=0)


def _render(fig, fmt: str) -> Response:
    """Sérialise la figure en SVG (vectoriel, net partout) ou PNG, puis la libère (sinon fuite mémoire côté serveur)."""
    if fmt not in ("svg", "png"):
        raise HTTPException(status_code=400, detail="Format inconnu : utilisez svg ou png.")
    buf = io.BytesIO()
    fig.savefig(buf, format=fmt, transparent=True, bbox_inches="tight", dpi=200 if fmt == "png" else None)
    plt.close(fig)
    media = "image/svg+xml" if fmt == "svg" else "image/png"
    return Response(content=buf.getvalue(), media_type=media)


@router.get("/satisfaction")
def satisfaction_chart(format: str = "svg", identity: Identity = Depends(get_current_identity)) -> Response:
    """
    RG31 — évolution mensuelle de la note client. Le manager voit tous les
    techniciens ; un technicien ne voit que sa propre courbe (mêmes données
    que l'endpoint JSON /dashboard/satisfaction, mais dessinées ici).
    """
    fig, ax = plt.subplots(figsize=(7.4, 3.0))
    _style_axes(ax)

    if not supabase_enabled():
        if "manager" in identity.roles:
            techs = TECHS
        elif "technicien" in identity.roles:
            techs = [t for t in TECHS if t["id"] == identity.id]
        else:
            raise HTTPException(status_code=403, detail={"error": "forbidden"})
        for tech in techs:
            series = SATISFACTION.get(tech["id"])
            if not series:
                continue
            last = series[-1]
            ax.plot(MONTHS[: len(series)], series, color=tech["color"], linewidth=2.2, marker="o", markersize=3.5, label=f"{tech['name']}  {last:.1f}")
        nb_series = len(techs)
    else:
        if "manager" not in identity.roles and "technicien" not in identity.roles:
            raise HTTPException(status_code=403, detail={"error": "forbidden"})
        months, series_by_tech, _ = satisfaction_repo.aggregate()
        if "technicien" in identity.roles and "manager" not in identity.roles:
            series_by_tech = {k: v for k, v in series_by_tech.items() if k == identity.id}
        sb = get_supabase()
        names = {p["id"]: p["nom"] for p in sb.table("users").select("id,nom").execute().data} if series_by_tech else {}
        for i, (person_id, series) in enumerate(series_by_tech.items()):
            last = next((v for v in reversed(series) if v), 0.0)
            ax.plot(months, series, color=_color_for(i), linewidth=2.2, marker="o", markersize=3.5, label=f"{names.get(person_id, person_id)}  {last:.1f}")
        nb_series = len(series_by_tech)

    ax.set_ylim(3.4, 5.05)
    ax.set_yticks([3.5, 4.0, 4.5, 5.0])
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.14), ncol=3 if nb_series > 1 else 1, frameon=False, fontsize=8.5, labelcolor="#17211B")
    return _render(fig, format)


@router.get("/tickets-mensuels")
def monthly_tickets_chart(format: str = "svg", identity: Identity = Depends(require_role("developpeur"))) -> Response:
    """Tickets de retour développeur VALIDÉS par mois pour le développeur connecté (page Indicateurs)."""
    counts = [0] * len(MONTHS)
    if not supabase_enabled():
        for t in store.ext_tickets.values():
            if t["assigneAId"] == identity.id and t["statut"] == "Validé":
                month = int(t["dateCreation"][5:7]) - 1  # "2026-03-14" -> 2 (mars)
                if 0 <= month < len(counts):
                    counts[month] += 1
    else:
        sb = get_supabase()
        rows = sb.table("dev_tickets").select("date_creation").eq("assigne_a_id", identity.id).eq("statut", "Validé").execute().data
        for r in rows:
            month = int(str(r["date_creation"])[5:7]) - 1
            if 0 <= month < len(counts):
                counts[month] += 1

    fig, ax = plt.subplots(figsize=(7.4, 2.8))
    _style_axes(ax)
    bars = ax.bar(MONTHS, counts, color=BRAND_DEEP, width=0.55)
    ax.bar_label(bars, fontsize=9, color="#17211B", fontweight="bold", padding=3)
    ax.set_ylim(0, max(counts + [1]) * 1.25)  # marge au-dessus des étiquettes
    ax.set_yticks([])  # les valeurs sont déjà écrites sur les barres
    return _render(fig, format)


@router.get("/tickets-par-technicien")
def tickets_by_technician_chart(format: str = "svg", identity: Identity = Depends(require_role("manager"))) -> Response:
    """Nombre de tickets de retour développeur créés par chaque technicien (dashboard manager)."""
    if not supabase_enabled():
        counts = {t["id"]: 0 for t in TECHS}
        for tk in store.ext_tickets.values():
            if tk["signaleParId"] in counts:
                counts[tk["signaleParId"]] += 1
        names = [t["name"] for t in TECHS]
        values = [counts[t["id"]] for t in TECHS]
        colors = [t["color"] for t in TECHS]
    else:
        sb = get_supabase()
        tech_rows = sb.table("person_roles").select("person_id, users(nom, created_at)").eq("role", "technicien").execute().data
        tech_rows.sort(key=lambda r: (r.get("users") or {}).get("created_at") or "")
        ids = [r["person_id"] for r in tech_rows]
        counts = {i: 0 for i in ids}
        for tk in sb.table("dev_tickets").select("signale_par_id").execute().data:
            if tk["signale_par_id"] in counts:
                counts[tk["signale_par_id"]] += 1
        names = [(r.get("users") or {}).get("nom", "") for r in tech_rows]
        values = [counts[i] for i in ids]
        colors = [_color_for(i) for i in range(len(ids))]

    fig, ax = plt.subplots(figsize=(7.4, 0.5 * max(len(names), 1) + 0.6))
    _style_axes(ax)
    ax.grid(axis="y", visible=False)
    ax.grid(axis="x", color=GRID, linewidth=1)
    bars = ax.barh(names[::-1], values[::-1], color=colors[::-1], height=0.55)  # inversé : 1er technicien en haut
    ax.bar_label(bars, fontsize=9, color="#17211B", fontweight="bold", padding=4)
    ax.set_xlim(0, max(values + [1]) * 1.2)
    ax.set_xticks([])
    ax.tick_params(axis="y", labelsize=9.5)
    return _render(fig, format)


@router.get("/charge-travail")
def charge_travail_chart(format: str = "svg", identity: Identity = Depends(require_role("manager"))) -> Response:
    """
    Dashboard manager — "Charge de travail" : missions démarrées
    (techniciens) et tickets de retour développeur créés (développeurs), par
    semaine, sur les 5 dernières semaines représentées dans les données.
    """
    tech_par_semaine: dict[int, int] = defaultdict(int)
    dev_par_semaine: dict[int, int] = defaultdict(int)

    if not supabase_enabled():
        for m in store.missions:
            tech_par_semaine[_week_of(m["dateDebut"])] += len(m["techIds"])
        for t in store.ext_tickets.values():
            dev_par_semaine[_week_of(t["dateCreation"])] += 1
    else:
        sb = get_supabase()
        missions_rows = sb.table("missions").select("id,date_debut").execute().data
        tech_counts = defaultdict(int)
        for row in sb.table("mission_techniciens").select("mission_id").execute().data:
            tech_counts[row["mission_id"]] += 1
        for m in missions_rows:
            tech_par_semaine[_week_of(m["date_debut"])] += tech_counts.get(m["id"], 0)
        for t in sb.table("dev_tickets").select("date_creation").execute().data:
            dev_par_semaine[_week_of(t["date_creation"])] += 1

    semaines = sorted(set(tech_par_semaine) | set(dev_par_semaine))[-5:]
    tech_vals = [tech_par_semaine.get(w, 0) for w in semaines]
    dev_vals = [dev_par_semaine.get(w, 0) for w in semaines]

    positions = list(range(len(semaines)))
    width = 0.32
    fig, ax = plt.subplots(figsize=(7.4, 2.9))
    _style_axes(ax)
    ax.bar([p - width / 2 for p in positions], tech_vals, width=width, color=BRAND_DEEP, label="Techniciens")
    ax.bar([p + width / 2 for p in positions], dev_vals, width=width, color=BRAND_PALE, label="Développeurs")
    ax.set_xticks(positions)
    ax.set_xticklabels([f"Sem. {w}" for w in semaines])
    ax.set_yticks([])
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.16), ncol=2, frameon=False, fontsize=8.5, labelcolor="#17211B")
    return _render(fig, format)
