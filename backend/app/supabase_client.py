"""
Clients Supabase du backend — UN client par thread (thread-local).

Pourquoi thread-local et pas un singleton partagé : FastAPI exécute les routes
synchrones dans un pool de threads, et le frontend déclenche ~10 requêtes en
parallèle au chargement. Un client Supabase unique partagé = une seule
connexion HTTP/2 utilisée par plusieurs threads à la fois → course sur le
socket (`httpx.ReadError [WinError 10035]` sous Windows) et 500 intermittents.
En donnant à chaque thread SON client (donc sa propre connexion), plus aucun
partage de connexion entre threads → plus d'erreur.

Double mode : tant que SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY sont vides,
`supabase_enabled()` renvoie False et chaque router garde son comportement mock
(app/store.py). Dès qu'elles sont renseignées, tous les routers basculent sur
de vraies requêtes `supabase.table(...)`.
"""

import threading

from supabase import Client, create_client

from .config import settings

# Stockage par thread : chaque thread du pool aura ses propres clients, créés à
# la première utilisation.
_local = threading.local()


def supabase_enabled() -> bool:
    # Basé sur la config (pas sur l'existence d'un client), car les clients sont
    # désormais créés paresseusement par thread.
    return bool(settings.supabase_url and settings.supabase_service_role_key)


def _create(key: str) -> Client:
    return create_client(settings.supabase_url, key)


def get_supabase() -> Client:
    """Client service_role du thread courant (accès total, bypass RLS)."""
    client = getattr(_local, "service", None)
    if client is None:
        if not (settings.supabase_url and settings.supabase_service_role_key):
            raise RuntimeError("Supabase non configuré — vérifiez SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY dans .env.")
        client = _create(settings.supabase_service_role_key)
        _local.service = client
    return client


def get_auth_client() -> Client:
    """
    Client d'auth SÉPARÉ (clé anon) du thread courant. Indispensable : appeler
    `sign_in_with_password` mute la session du client ; ses requêtes `.table()`
    partiraient alors avec le jeton utilisateur (soumis à RLS) au lieu de la clé
    service_role. On l'isole donc du client service (get_supabase).
    """
    client = getattr(_local, "auth", None)
    if client is None:
        key = settings.supabase_anon_key or settings.supabase_service_role_key
        if not (settings.supabase_url and key):
            raise RuntimeError("Supabase non configuré — vérifiez SUPABASE_URL/SUPABASE_ANON_KEY dans .env.")
        client = _create(key)
        _local.auth = client
    return client
