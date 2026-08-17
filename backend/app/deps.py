import jwt
from fastapi import Depends, Header, HTTPException

from .repositories import people as people_repo
from .security import decode_access_token
from .store import Identity


def _decode(token: str) -> dict:
    try:
        return decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail={"error": "session_expired"})
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail={"error": "invalid_token"})


def get_bearer_token(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail={"error": "invalid_token"})
    return authorization.split(" ", 1)[1].strip()


def get_current_identity(token: str = Depends(get_bearer_token)) -> Identity:
    payload = _decode(token)
    # Bascule Supabase/mock centralisée dans repositories/people.py — même
    # jeton maison dans les deux cas (voir security.py), seule la résolution
    # de l'identité derrière le "sub" du jeton change.
    identity = people_repo.find_person(payload.get("sub", ""))
    if not identity:
        raise HTTPException(status_code=401, detail={"error": "invalid_token"})
    return identity


def require_role(*roles: str):
    """
    Mirrors the page-level RequireRole guards already enforced client-side in
    web-app/src/routes/guards.tsx.

    RG1 (double rôle) : un compte peut cumuler plusieurs rôles (ex. un
    technicien qui est aussi développeur), donc on vérifie une INTERSECTION
    entre les rôles autorisés pour cette route et TOUS les rôles du compte —
    pas une simple égalité avec un unique rôle "actif". Un technicien+développeur
    garde ainsi ses droits technicien même quand il navigue dans l'espace
    développeur.
    """

    def _dep(identity: Identity = Depends(get_current_identity)) -> Identity:
        if not any(r in identity.roles for r in roles):
            raise HTTPException(status_code=403, detail={"error": "forbidden"})
        return identity

    return _dep


def require_permission(permission: str):
    """
    Autorise si l'utilisateur possède la permission — soit par son rôle (le
    manager a tout), soit par un droit accordé individuellement (division du
    rôle manager, voir permissions.py + docs/database/permissions.sql).
    """
    from .permissions import grants_for, role_permissions

    def _dep(identity: Identity = Depends(get_current_identity)) -> Identity:
        if permission in role_permissions(identity.roles):
            return identity
        if permission in grants_for(identity.id):
            return identity
        raise HTTPException(status_code=403, detail="Vous n'avez pas la permission requise pour cette action.")

    return _dep
