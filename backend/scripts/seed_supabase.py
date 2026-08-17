"""
Peuple un projet Supabase NEUF (schéma docs/database/schema.sql déjà exécuté)
avec les mêmes données de démonstration que le mode mock (backend/app/data/seed.py)
— mêmes personnes, missions, tickets, rapports... — pour que le mode "live"
soit utilisable pour une démo/soutenance sans repartir de zéro.

Pourquoi un script séparé plutôt qu'un simple fichier .sql : les comptes
(table `people`) doivent être de VRAIS comptes Supabase Auth (people.id
référence auth.users.id, voir schema.sql), donc il faut passer par
`supabase.auth.admin.create_user()` (API, pas du SQL brut) pour chaque
personne avant de pouvoir écrire la moindre ligne dans les autres tables.

Utilisation (depuis backend/, avec .env déjà rempli — SUPABASE_URL et
SUPABASE_SERVICE_ROLE_KEY) :

    source .venv/bin/activate
    python -m scripts.seed_supabase

Le script est conçu pour être rejoué sans dupliquer les données : si un
compte existe déjà (email déjà enregistré dans Supabase Auth), il est
réutilisé au lieu d'échouer. En revanche missions/tickets/rapports/etc. sont
ré-insérés à chaque exécution (pas de déduplication) — à réserver à un
projet Supabase neuf, ou nettoyer les tables manuellement avant de relancer.

TODO (périmètre futur) : ce script ne fait aucune détection avancée
d'idempotence sur les données "métier" (missions, tickets...), seulement sur
les comptes. Un vrai script de migration versionnée (ex. Alembic-like, ou
Supabase migrations) serait préférable pour un usage en production continue.
"""

import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings  # noqa: E402
from app.data import seed  # noqa: E402

# Mot de passe temporaire commun à tous les comptes de démo créés par ce
# script — à communiquer aux utilisateurs de test, PAS destiné à un vrai
# déploiement en production (voir NewUserModal côté frontend pour le vrai
# flux "mot de passe temporaire à changer" utilisé pour un compte créé
# individuellement par un manager).
DEMO_PASSWORD = "Canopee2026!"

# L'enum `mission_type` déployé ne contient que ces trois valeurs (schema.sql),
# alors que le code/frontend en utilise six — on ramène les types non couverts
# à "Autre" au moment de l'écriture (voir aussi routers/missions.py).
DB_MISSION_TYPES = {"Installation", "Formation", "Autre"}


def _db_mission_type(t: str) -> str:
    return t if t in DB_MISSION_TYPES else "Autre"


def _client():
    from supabase import create_client

    if not settings.supabase_url or not settings.supabase_service_role_key:
        print("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquants dans backend/.env — abandon.")
        sys.exit(1)
    return create_client(settings.supabase_url, settings.supabase_service_role_key)


def _find_existing_auth_user(sb, email: str) -> str | None:
    """Cherche un compte Supabase Auth déjà créé pour cet email (rejouabilité)."""
    page = 1
    while True:
        result = sb.auth.admin.list_users(page=page, per_page=200)
        users = result if isinstance(result, list) else getattr(result, "users", result)
        if not users:
            return None
        for u in users:
            if u.email and u.email.lower() == email.lower():
                return u.id
        if len(users) < 200:
            return None
        page += 1


def seed_people(sb) -> tuple[dict[str, str], dict[str, str]]:
    """Crée les comptes Auth + table people/person_roles. Renvoie (mock_id -> uuid, nom -> uuid)."""
    id_map: dict[str, str] = {}
    name_map: dict[str, str] = {}
    people = seed.build_people()

    print(f"--- Comptes Supabase Auth ({len(people)}) ---")
    for idx, p in enumerate(people):
        existing = _find_existing_auth_user(sb, p["email"])
        if existing:
            real_id = existing
            print(f"  = {p['email']:<35} déjà existant, réutilisé")
        else:
            result = sb.auth.admin.create_user({"email": p["email"], "password": DEMO_PASSWORD, "email_confirm": True})
            real_id = result.user.id
            print(f"  + {p['email']:<35} créé (mot de passe : {DEMO_PASSWORD})")

        id_map[p["id"]] = real_id
        name_map[p["nom"]] = real_id

        # `upsert` : rejouable sans dupliquer la ligne `people`, contrairement
        # à un `insert` simple qui échouerait sur la contrainte unique(email).
        # `users` (schéma déployé) exige prenom + numero NOT NULL, non fournis
        # par le seed d'origine : on dérive le prénom et on génère un numéro
        # unique déterministe (contrainte unique(numero)).
        sb.table("users").upsert(
            {
                "id": real_id,
                "nom": p["nom"],
                "prenom": p["nom"].split(" ")[0],
                "numero": f"+221 77 000 {idx:04d}",
                "email": p["email"],
                "initials": p["initials"],
                "statut": "Actif",
            }
        ).execute()
        sb.table("person_roles").delete().eq("person_id", real_id).execute()
        sb.table("person_roles").insert([{"person_id": real_id, "role": r} for r in p["roles"]]).execute()

    return id_map, name_map


def seed_clients(sb) -> dict[str, str]:
    """Renvoie nom -> uuid (les missions référencent un client par son nom, comme le mock)."""
    print(f"--- Clients ({len(seed.CLIENTS_SEED)}) ---")
    name_to_id: dict[str, str] = {}
    for c in seed.build_clients():
        row = sb.table("clients").insert({"nom": c["nom"], "contact": c["contact"], "email": c["email"], "tel": c["tel"], "statut": c["statut"]}).execute().data[0]
        name_to_id[c["nom"]] = row["id"]
        print(f"  + {c['nom']}")
    return name_to_id


def seed_missions(sb, people_by_id: dict[str, str], clients_by_name: dict[str, str]) -> dict[str, str]:
    print("--- Missions (20) ---")
    mission_id_map: dict[str, str] = {}
    for m in seed.build_missions():
        # `missions.nombre_jours` est NOT NULL (>0) dans le schéma déployé mais
        # absent du seed d'origine — on le calcule à partir des dates.
        try:
            nombre_jours = max(1, (date.fromisoformat(m["dateFin"]) - date.fromisoformat(m["dateDebut"])).days)
        except (ValueError, TypeError):
            nombre_jours = 1
        row = (
            sb.table("missions")
            .insert(
                {
                    "ordre": m["ordre"],
                    "titre": m["titre"],
                    "type": _db_mission_type(m["type"]),
                    "client_id": clients_by_name[m["client"]],
                    "statut": m["statut"],
                    "priorite": m["priorite"],
                    "date_debut": m["dateDebut"],
                    "date_fin": m["dateFin"],
                    "nombre_jours": nombre_jours,
                    "evaluation_token": m["evaluationToken"],
                }
            )
            .execute()
            .data[0]
        )
        mission_id_map[m["id"]] = row["id"]
        if m["techIds"]:
            sb.table("mission_techniciens").insert([{"mission_id": row["id"], "person_id": people_by_id[t]} for t in m["techIds"]]).execute()
    print(f"  + {len(mission_id_map)} missions insérées")
    return mission_id_map


def seed_evaluations(sb, missions_mock: list[dict], mission_id_map: dict[str, str]) -> None:
    """
    Les missions "Clôturé" du jeu de démo ont déjà reçu leur évaluation dans
    la vraie vie (RG13-15) — on la simule ici pour que le graphique de
    satisfaction (RG31) ne soit pas vide dès la première connexion.
    """
    cloturees = [m for m in missions_mock if m["statut"] == "Clôturé"]
    print(f"--- Évaluations de démo ({len(cloturees)}) ---")
    for i, m in enumerate(cloturees):
        note = 5 if i % 2 == 0 else 4
        sb.table("evaluations").insert(
            {"mission_id": mission_id_map[m["id"]], "note": note, "commentaire": "Intervention très satisfaisante." if note == 5 else "Bonne intervention, quelques points à améliorer."}
        ).execute()


def seed_rapports(sb, missions_mock: list[dict], mission_id_map: dict[str, str], people_by_id: dict[str, str]) -> None:
    """Reproduit exactement la logique de seed.build_rapports(), mais en gardant la référence à la mission (uuid) plutôt que son seul titre."""
    print("--- Rapports de mission ---")
    count = 0
    for tech in seed.TECHS:
        tech_missions = [m for m in missions_mock if tech["id"] in m["techIds"] and m["statut"] in ("Terminé", "En cours")]
        for i, m in enumerate(tech_missions[:3]):
            idx = (i + ord(tech["id"][1])) % len(seed.RAPPORT_DESCRIPTIONS)
            sb.table("rapports").insert(
                {
                    "technicien_id": people_by_id[tech["id"]],
                    "mission_id": mission_id_map[m["id"]],
                    "date_intervention": m["dateDebut"],
                    "duree_effective": seed.RAPPORT_DUREES[idx % len(seed.RAPPORT_DUREES)],
                    "description": seed.RAPPORT_DESCRIPTIONS[idx],
                    "conclusion": seed.RAPPORT_CONCLUSIONS[idx],
                    "statut_validation": "Validé" if i == 0 else "En attente de validation",
                }
            ).execute()
            count += 1
    print(f"  + {count} rapports insérés")


def seed_dev_tickets(sb, people_by_id: dict[str, str], name_to_id: dict[str, str]) -> None:
    tickets = seed.build_dev_tickets()
    print(f"--- Tickets de retour développeur ({len(tickets)}) ---")
    for t in tickets.values():
        row = (
            sb.table("dev_tickets")
            .insert(
                {
                    "code": t["id"],
                    "titre": t["titre"],
                    "priorite": t["priorite"],
                    "statut": t["statut"],
                    "projet": t["projet"],
                    "date_creation": t["dateCreation"],
                    "branche": t["branche"],
                    "signale_par_id": people_by_id[t["signaleParId"]],
                    "assigne_a_id": people_by_id[t["assigneAId"]],
                    "environnement": t["environnement"],
                    "description": t["description"],
                    "resultat_attendu": t["resultatAttendu"],
                    "resultat_obtenu": t["resultatObtenu"],
                    "etapes_reproduction": t["etapesReproduction"],
                }
            )
            .execute()
            .data[0]
        )
        history_rows = []
        for h in t["historique"]:
            history_rows.append(
                {
                    "dev_ticket_id": row["id"],
                    "utilisateur_id": name_to_id.get(h["utilisateur"]),
                    "utilisateur": h["utilisateur"],
                    "action": h["action"],
                    "created_at": h["date"],
                }
            )
        if history_rows:
            sb.table("dev_ticket_history").insert(history_rows).execute()
    print(f"  + {len(tickets)} tickets + historique insérés")


def seed_assistance_tickets(sb, people_by_id: dict[str, str]) -> None:
    tickets = seed.build_assistance_tickets()
    print(f"--- Tickets d'assistance ({len(tickets)}) ---")
    for t in tickets.values():
        sb.table("assistance_tickets").insert(
            {
                "date_creation": t["dateCreation"],
                "etablissement": t["etablissement"],
                "demandeur_nom": t["demandeurNom"],
                "demandeur_prenom": t["demandeurPrenom"],
                "demandeur_fonction": t["demandeurFonction"],
                "description": t["description"],
                "statut": t["statut"],
                "priorite": t["priorite"],
                "assigne_a_id": people_by_id.get(t["assigneAId"]) if t["assigneAId"] else None,
                "source": t["source"],
                "date_attribution": t["dateAttribution"],
                "date_resolution": t["dateResolution"],
            }
        ).execute()
    print(f"  + {len(tickets)} tickets d'assistance insérés")


def seed_dev_feedback(sb, name_to_id: dict[str, str]) -> None:
    feedback = seed.build_feedback()
    print(f"--- Retours développeurs ({len(feedback)}) ---")
    for f in feedback:
        sb.table("dev_feedback").insert({"author_id": name_to_id[f["author"]], "text": f["text"], "created_at": f["date"]}).execute()
    print(f"  + {len(feedback)} retours insérés")


def main() -> None:
    sb = _client()

    people_by_id, name_to_id = seed_people(sb)
    clients_by_name = seed_clients(sb)

    missions_mock = seed.build_missions()
    mission_id_map = seed_missions(sb, people_by_id, clients_by_name)
    seed_evaluations(sb, missions_mock, mission_id_map)
    seed_rapports(sb, missions_mock, mission_id_map, people_by_id)

    seed_dev_tickets(sb, people_by_id, name_to_id)
    seed_assistance_tickets(sb, people_by_id)
    seed_dev_feedback(sb, name_to_id)

    print("\nTerminé. Comptes de démo (mot de passe commun : " + DEMO_PASSWORD + ") :")
    for p in seed.build_people():
        print(f"  {p['email']:<35} roles={p['roles']}")


if __name__ == "__main__":
    main()
