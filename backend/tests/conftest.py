"""
Configuration commune des tests (pytest).

Les tests d'intégration tournent en **mode mock** (store en mémoire, sans
Supabase) pour être **isolés, reproductibles et sans dépendance réseau** :
la fixture `_force_mock_mode` vide SUPABASE_URL/KEY, ce qui fait basculer
`supabase_enabled()` sur False et donc tous les routers sur le store mock
(app/store.py), seedé avec des comptes de démo.

Comptes de démo (n'importe quel mot de passe non vide connecte en mode mock) :
  - manager      : mariama.kane@canopee.sn
  - technicien   : amadou.diallo@canopee.sn
  - developpeur  : cheikh.diouf@canopee.sn
"""

import pytest
from fastapi.testclient import TestClient

MANAGER_EMAIL = "mariama.kane@canopee.sn"
TECH_EMAIL = "amadou.diallo@canopee.sn"
DEV_EMAIL = "cheikh.diouf@canopee.sn"


@pytest.fixture(scope="session", autouse=True)
def _force_mock_mode():
    """Force le mode mock (pas de Supabase) pour toute la session de tests."""
    from app.config import settings

    settings.supabase_url = ""
    settings.supabase_service_role_key = ""
    yield


@pytest.fixture(scope="session")
def client(_force_mock_mode) -> TestClient:
    from app.main import app

    return TestClient(app)


def _login(client: TestClient, email: str) -> str:
    resp = client.post("/api/auth/login", json={"email": email, "password": "test-pass"})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def auth(token: str) -> dict:
    """En-tête Authorization Bearer prêt à passer à client.get/post(..., headers=auth(token))."""
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def manager_token(client) -> str:
    return _login(client, MANAGER_EMAIL)


@pytest.fixture
def tech_token(client) -> str:
    return _login(client, TECH_EMAIL)


@pytest.fixture
def dev_token(client) -> str:
    return _login(client, DEV_EMAIL)
