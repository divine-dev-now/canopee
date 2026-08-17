"""
Servi sous /api/auth/login et /api/me — SEUL point d'entrée d'authentification
pour le frontend (RG5). Architecture voulue : le frontend ne parle jamais à
Supabase directement, il ne connaît que cette API ; Supabase est un détail
d'implémentation du backend (clés en variables d'environnement serveur
uniquement, jamais exposées au navigateur).

Double mode, choisi automatiquement selon la config (voir supabase_client.py) :

- Démo (Supabase non configuré) : n'importe quel mot de passe non vide
  connecte au compte correspondant dans le store mock — exactement comme le
  mock frontend de web-app/src/api/auth.ts. C'est le mode par défaut, pour
  que l'app reste utilisable sans rien configurer.
- Réel (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY renseignées) : le mot de
  passe est vérifié via supabase.auth.sign_in_with_password, PUIS le profil
  applicatif (nom, rôles...) est lu dans la table `people` (voir
  repositories/people.py et docs/database/schema.sql) — jamais dans le store
  mock, même en mode réel (c'était un bug des versions précédentes de ce
  fichier).

Dans les deux cas, le jeton renvoyé au frontend est notre JWT maison
(app/security.py), jamais le jeton Supabase brut — le frontend ne voit qu'un
Bearer token opaque, `GET /me` résout toujours le rôle côté serveur.
"""

from fastapi import APIRouter, Depends, HTTPException

from pydantic import BaseModel

from ..deps import get_current_identity, require_role
from ..permissions import effective_permissions
from ..repositories import people as people_repo
from ..schemas.web import AuthUser, ExtensionTokenResponse, LoginRequest, LoginResponse
from ..security import create_access_token
from ..store import Identity
from ..supabase_client import get_auth_client, get_supabase, supabase_enabled

router = APIRouter(tags=["web-auth"])


class ChangePasswordInput(BaseModel):
    newPassword: str


@router.post("/auth/change-password")
def change_password(body: ChangePasswordInput, identity: Identity = Depends(get_current_identity)) -> dict:
    """Change le mot de passe du compte connecté et lève le drapeau « à changer à la 1re connexion »."""
    if len(body.newPassword.strip()) < 6:
        raise HTTPException(status_code=400, detail="Le mot de passe doit contenir au moins 6 caractères.")
    if not supabase_enabled():
        return {"ok": True}
    try:
        get_supabase().auth.admin.update_user_by_id(
            identity.id, {"password": body.newPassword, "user_metadata": {"must_change_password": False}}
        )
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="Impossible de mettre à jour le mot de passe.")
    return {"ok": True}

EXTENSION_TOKEN_DAYS = 365


def _must_change_password(person_id: str) -> bool:
    """Lit le drapeau `must_change_password` des métadonnées Supabase Auth.

    Posé à True à la création d'un compte avec le mot de passe par défaut
    (voir routers/users.py) et remis à False dès que l'utilisateur change son
    mot de passe (voir change_password ci-dessus). Résilient : en cas d'échec
    (Supabase indisponible, compte de démo sans métadonnée…) on renvoie False
    pour ne jamais bloquer une connexion légitime.
    """
    if not supabase_enabled():
        return False
    try:
        res = get_supabase().auth.admin.get_user_by_id(person_id)
        return bool((res.user.user_metadata or {}).get("must_change_password"))
    except Exception:  # noqa: BLE001
        return False


def _to_auth_user(identity: Identity) -> AuthUser:
    # roles[0] devient l'espace affiché par défaut à la connexion ; le
    # frontend propose une bascule si `roles` en contient plus d'un (RG1).
    return AuthUser(
        id=identity.id,
        nom=identity.nom,
        email=identity.email,
        initials=identity.initials,
        role=identity.roles[0],
        roles=identity.roles,
        permissions=effective_permissions(identity.roles, identity.id),
        mustChangePassword=_must_change_password(identity.id),
    )


@router.post("/auth/login", response_model=LoginResponse)
def login(body: LoginRequest) -> LoginResponse:
    if supabase_enabled():
        # Mode réel : le mot de passe est vérifié par Supabase Auth, via un
        # client d'auth SÉPARÉ (voir supabase_client.get_auth_client) pour ne
        # pas polluer la session du client service_role qui lira `users`.
        try:
            result = get_auth_client().auth.sign_in_with_password({"email": body.email, "password": body.password})
        except Exception:
            raise HTTPException(status_code=401, detail="Identifiants invalides.")
        if result.user is None:
            raise HTTPException(status_code=401, detail="Identifiants invalides.")
        identity = people_repo.find_person_by_email(body.email)
        if not identity:
            # Le compte existe dans Supabase Auth mais pas dans `User` —
            # voir docs/database/schema.sql, une ligne `people` doit exister
            # pour chaque utilisateur Supabase Auth (même id).
            raise HTTPException(status_code=403, detail="Compte authentifié mais aucun profil Canopée associé.")
    else:
        # Mode démo : n'importe quel mot de passe non vide fonctionne.
        if not body.password.strip():
            raise HTTPException(status_code=400, detail="Mot de passe requis.")
        identity = people_repo.find_person_by_email(body.email)
        if not identity:
            raise HTTPException(status_code=401, detail="Aucun compte ne correspond à cet email.")

    token = create_access_token(identity.id)
    return LoginResponse(access_token=token, user=_to_auth_user(identity))


@router.get("/me", response_model=AuthUser)
def me(identity: Identity = Depends(get_current_identity)) -> AuthUser:
    return _to_auth_user(identity)


@router.post("/auth/extension-token", response_model=ExtensionTokenResponse)
def generate_extension_token(identity: Identity = Depends(require_role("developpeur"))) -> ExtensionTokenResponse:
    """
    RG22 — jeton d'accès personnel pour l'extension VS Code (Canopée
    Tickets: Se connecter). Même mécanisme que le jeton de session web (JWT
    signé, voir security.py) mais avec une durée de vie longue (1 an) : ce
    jeton est collé une seule fois dans VS Code et doit y rester valide,
    contrairement au jeton de session web qui expire toutes les
    JWT_EXPIRE_MINUTES (480 min par défaut).

    TODO : pas de révocation dans cette version — regénérer un jeton ici
    n'invalide pas les précédents (il faudrait un compteur de version par
    compte, vérifié dans deps.py::get_current_identity, pour un vrai
    "regénérer = invalider l'ancien").
    """
    token = create_access_token(identity.id, expires_minutes=60 * 24 * EXTENSION_TOKEN_DAYS)
    return ExtensionTokenResponse(access_token=token, expiresInDays=EXTENSION_TOKEN_DAYS)
