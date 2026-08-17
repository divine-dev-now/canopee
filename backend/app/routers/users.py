import time

from fastapi import APIRouter, Depends, HTTPException

from ..data.seed import initials as compute_initials
from ..deps import get_current_identity, require_permission
from ..permissions import grants_for, set_grants
from ..schemas.web import AppUser, NewUserInput, UserUpdateInput
from ..store import Identity, store
from ..supabase_client import get_supabase, supabase_enabled

router = APIRouter(prefix="/users", tags=["users"])

# Mot de passe par défaut d'un compte créé — à changer OBLIGATOIREMENT à la
# première connexion (marqué dans les métadonnées Supabase Auth).
DEFAULT_PASSWORD = "123456"

# `person_roles.role` (DB, minuscules, voir schema.sql) <-> UserRole affiché
# (majuscules, voir schemas/web.py) — deux vocabulaires distincts pour la
# même notion de rôle, RG1 (Technicien+Développeur cumulables, Manager seul).
ROLE_DISPLAY_TO_DB = {"Technicien": "technicien", "Développeur": "developpeur", "Manager": "manager"}
ROLE_DB_TO_DISPLAY = {v: k for k, v in ROLE_DISPLAY_TO_DB.items()}


@router.get("", response_model=list[AppUser])
def list_users(identity: Identity = Depends(get_current_identity)) -> list[AppUser]:
    if not supabase_enabled():
        return [AppUser(**u) for u in store.users]

    sb = get_supabase()
    people_rows = sb.table("users").select("id,nom,email,prenom,numero,statut").execute().data
    roles_rows = sb.table("person_roles").select("person_id,role").execute().data
    roles_by_person: dict[str, list[str]] = {}
    for r in roles_rows:
        roles_by_person.setdefault(r["person_id"], []).append(ROLE_DB_TO_DISPLAY.get(r["role"], r["role"]))
    # Permissions accordées, en UNE requête groupée (table facultative).
    perms_by_person: dict[str, list[str]] = {}
    try:
        for pp in sb.table("user_permissions").select("person_id,permission").execute().data:
            perms_by_person.setdefault(pp["person_id"], []).append(pp["permission"])
    except Exception:  # noqa: BLE001 — table absente
        pass
    return [
        AppUser(
            id=p["id"],
            nom=p["nom"],
            email=p["email"],
            prenom=p.get("prenom") or "",
            numero=p.get("numero") or "",
            roles=roles_by_person.get(p["id"], []),
            statut=p["statut"],
            permissions=perms_by_person.get(p["id"], []),
        )
        for p in people_rows
    ]


@router.post("", response_model=AppUser)
def create_user(body: NewUserInput, identity: Identity = Depends(require_permission("users.gerer"))) -> AppUser:
    # RG1 : un compte doit avoir au moins un rôle métier.
    if not body.roles:
        raise HTTPException(status_code=400, detail="Au moins un rôle est requis.")

    if not supabase_enabled():
        user = {"id": f"u{int(time.time() * 1000)}", "nom": body.nom, "email": body.email, "roles": body.roles, "statut": "Actif"}
        store.users.insert(0, user)
        return AppUser(**user)

    sb = get_supabase()
    # Compte Supabase Auth avec le mot de passe PAR DÉFAUT "123456" ; l'utilisateur
    # devra le changer à sa 1re connexion (métadonnée must_change_password).
    auth_result = sb.auth.admin.create_user(
        {"email": body.email, "password": DEFAULT_PASSWORD, "email_confirm": True, "user_metadata": {"must_change_password": True}}
    )
    person_id = auth_result.user.id
    prenom = body.prenom.strip() or body.nom.split(" ")[0]
    numero = body.numero.strip() or f"+221-{person_id[:8]}"
    sb.table("users").insert(
        {
            "id": person_id,
            "nom": body.nom,
            "prenom": prenom,
            "numero": numero,
            "email": body.email,
            "initials": compute_initials(body.nom),
            "statut": "Actif",
        }
    ).execute()
    sb.table("person_roles").insert([{"person_id": person_id, "role": ROLE_DISPLAY_TO_DB[r]} for r in body.roles]).execute()
    # Permissions "manager" accordées à ce compte (division du rôle).
    set_grants(person_id, body.permissions)
    return AppUser(id=person_id, nom=body.nom, email=body.email, roles=body.roles, statut="Actif", permissions=body.permissions)


@router.patch("/{user_id}", response_model=AppUser)
def update_user(user_id: str, body: UserUpdateInput, identity: Identity = Depends(require_permission("users.gerer"))) -> AppUser:
    """Édition d'un utilisateur : nom/prénom/numéro, rôles et permissions accordées."""
    if not body.roles:
        raise HTTPException(status_code=400, detail="Au moins un rôle est requis.")
    if not supabase_enabled():
        for u in store.users:
            if u["id"] == user_id:
                u.update({"nom": body.nom, "roles": body.roles})
                return AppUser(**u)
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")

    sb = get_supabase()
    rows = sb.table("users").select("email,statut").eq("id", user_id).limit(1).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    sb.table("users").update(
        {"nom": body.nom, "prenom": body.prenom, "numero": body.numero, "initials": compute_initials(body.nom)}
    ).eq("id", user_id).execute()
    sb.table("person_roles").delete().eq("person_id", user_id).execute()
    sb.table("person_roles").insert([{"person_id": user_id, "role": ROLE_DISPLAY_TO_DB[r]} for r in body.roles]).execute()
    set_grants(user_id, body.permissions)
    return AppUser(
        id=user_id,
        nom=body.nom,
        email=rows[0]["email"],
        prenom=body.prenom,
        numero=body.numero,
        roles=body.roles,
        statut=rows[0]["statut"],
        permissions=body.permissions,
    )


@router.patch("/{user_id}/toggle-status", response_model=AppUser)
def toggle_status(user_id: str, identity: Identity = Depends(require_permission("users.gerer"))) -> AppUser:
    if not supabase_enabled():
        for u in store.users:
            if u["id"] == user_id:
                u["statut"] = "Inactif" if u["statut"] == "Actif" else "Actif"
                return AppUser(**u)
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")

    sb = get_supabase()
    row_resp = sb.table("users").select("id,nom,email,statut").eq("id", user_id).limit(1).execute()
    if not row_resp.data:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    row = row_resp.data[0]
    new_statut = "Inactif" if row["statut"] == "Actif" else "Actif"
    sb.table("users").update({"statut": new_statut}).eq("id", user_id).execute()
    roles = [ROLE_DB_TO_DISPLAY.get(r["role"], r["role"]) for r in sb.table("person_roles").select("role").eq("person_id", user_id).execute().data]
    return AppUser(id=row["id"], nom=row["nom"], email=row["email"], roles=roles, statut=new_statut, permissions=sorted(grants_for(user_id)))
