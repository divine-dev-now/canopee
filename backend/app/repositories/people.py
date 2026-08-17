"""
Accès aux personnes (tables `people` + `person_roles`, voir
docs/database/schema.sql) — utilisé par deps.py (résolution du jeton) et
web_auth.py (connexion). Double mode : Supabase si configuré, sinon
app/store.py (voir app/supabase_client.py::supabase_enabled).
"""

from typing import Optional

from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled


def _row_to_identity(row: dict, roles: list[str]) -> Identity:
    return Identity(id=row["id"], nom=row["nom"], email=row["email"], initials=row["initials"], roles=roles)


def _roles_for(person_id: str) -> list[str]:
    sb = get_supabase()
    resp = sb.table("person_roles").select("role").eq("person_id", person_id).execute()
    return [r["role"] for r in resp.data]


def find_person(person_id: str) -> Optional[Identity]:
    if not supabase_enabled():
        return store.find_person(person_id)
    sb = get_supabase()
    resp = sb.table("users").select("id,nom,email,initials").eq("id", person_id).limit(1).execute()
    if not resp.data:
        return None
    return _row_to_identity(resp.data[0], _roles_for(person_id))


def find_person_by_email(email: str) -> Optional[Identity]:
    if not supabase_enabled():
        return store.find_person_by_email(email)
    sb = get_supabase()
    resp = sb.table("users").select("id,nom,email,initials").ilike("email", email).limit(1).execute()
    if not resp.data:
        return None
    row = resp.data[0]
    return _row_to_identity(row, _roles_for(row["id"]))
