"""
Permissions fines par-dessus les 3 rôles (division du rôle manager).

Un manager a TOUTES les permissions. On peut en accorder certaines à un
technicien/développeur (table `user_permissions`, voir
docs/database/permissions.sql). Best-effort : si la table n'existe pas encore,
`grants_for` renvoie un ensemble vide (aucun droit supplémentaire) sans planter.
"""

from typing import Iterable

from .supabase_client import get_supabase, supabase_enabled

# Catalogue des permissions accordables (clé technique -> libellé affiché).
PERMISSIONS: dict[str, str] = {
    "missions.creer": "Créer des missions",
    "missions.modifier": "Modifier des missions",
    "missions.annuler": "Annuler des missions",
    "missions.supprimer": "Supprimer des missions",
    "clients.gerer": "Gérer les clients (créer, modifier, supprimer)",
    "users.gerer": "Gérer les utilisateurs",
    "rapports.valider": "Valider les rapports de mission",
}


def role_permissions(roles: Iterable[str]) -> set[str]:
    """Le manager a tout ; les autres rôles n'ont aucune permission "manager" par défaut."""
    return set(PERMISSIONS) if "manager" in roles else set()


def grants_for(person_id: str) -> set[str]:
    """Permissions supplémentaires explicitement accordées à cet utilisateur."""
    if not supabase_enabled():
        return set()
    try:
        rows = get_supabase().table("user_permissions").select("permission").eq("person_id", person_id).execute().data
    except Exception:  # noqa: BLE001 — table absente : aucun droit supplémentaire
        return set()
    return {r["permission"] for r in rows}


def effective_permissions(roles: Iterable[str], person_id: str) -> list[str]:
    return sorted(role_permissions(roles) | grants_for(person_id))


def set_grants(person_id: str, permissions: list[str]) -> None:
    """Remplace les permissions accordées à un utilisateur (ignore les clés inconnues)."""
    if not supabase_enabled():
        return
    valid = [p for p in permissions if p in PERMISSIONS]
    try:
        sb = get_supabase()
        sb.table("user_permissions").delete().eq("person_id", person_id).execute()
        if valid:
            sb.table("user_permissions").insert([{"person_id": person_id, "permission": p} for p in valid]).execute()
    except Exception as exc:  # noqa: BLE001
        print(f"[permissions] set_grants ignoré ({exc}). Table user_permissions absente ? Voir docs/database/permissions.sql")
