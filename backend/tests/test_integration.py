"""
Tests d'INTÉGRATION — via l'API HTTP (FastAPI TestClient), en mode mock.

Ils vérifient le câblage bout-en-bout : authentification, autorisations par
rôle/permission, validation des dates de mission, alignement des champs du
ticket technicien, et la dégradation gracieuse de la recherche de similaires.
Voir tests/conftest.py pour le mode mock et les comptes de démo.
"""

from tests.conftest import auth, MANAGER_EMAIL


# ---------------------------------------------------------------------------
# Authentification
# ---------------------------------------------------------------------------
def test_login_ok_renvoie_token_et_role(client):
    resp = client.post("/api/auth/login", json={"email": MANAGER_EMAIL, "password": "peu-importe"})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["access_token"]
    assert data["user"]["role"] == "manager"
    assert "missions.creer" in data["user"]["permissions"]  # manager a tout


def test_login_mot_de_passe_vide_refuse(client):
    resp = client.post("/api/auth/login", json={"email": MANAGER_EMAIL, "password": ""})
    assert resp.status_code in (400, 401)


def test_login_email_inconnu_refuse(client):
    resp = client.post("/api/auth/login", json={"email": "inconnu@example.com", "password": "x"})
    assert resp.status_code == 401


def test_me_renvoie_utilisateur_courant(client, tech_token):
    resp = client.get("/api/me", headers=auth(tech_token))
    assert resp.status_code == 200
    assert resp.json()["role"] == "technicien"


def test_endpoint_protege_sans_token_401(client):
    assert client.get("/api/me").status_code == 401


# ---------------------------------------------------------------------------
# Missions : validation des dates + autorisation
# ---------------------------------------------------------------------------
def _mission_payload(**over):
    base = {
        "titre": "Test intégration",
        "type": "Installation",
        "client": "Client Test",
        "techIds": [],
        "dateDebut": "2026-09-01",
        "dateFin": "2026-09-05",
        "nombreJours": 4,
        "priorite": "Moyenne",
        "description": "",
    }
    base.update(over)
    return base


def test_creation_mission_date_fin_avant_debut_rejetee(client, manager_token):
    resp = client.post("/api/missions", json=_mission_payload(dateDebut="2026-09-10", dateFin="2026-09-05"), headers=auth(manager_token))
    assert resp.status_code == 400


def test_creation_mission_valide_par_manager(client, manager_token):
    resp = client.post("/api/missions", json=_mission_payload(), headers=auth(manager_token))
    assert resp.status_code == 200, resp.text
    assert resp.json()["statut"] == "Planifié"  # RG8 — toujours Planifié à la création


def test_creation_mission_interdite_au_technicien(client, tech_token):
    # Le technicien n'a pas la permission missions.creer -> 403.
    resp = client.post("/api/missions", json=_mission_payload(), headers=auth(tech_token))
    assert resp.status_code == 403


# ---------------------------------------------------------------------------
# Tickets de retour dev : alignement des champs + rôle
# ---------------------------------------------------------------------------
def test_creation_ticket_par_technicien_avec_champs_alignes(client, tech_token):
    payload = {
        "titre": "Bug paiement",
        "priorite": "Haute",
        "description": "Le paiement échoue.",
        "environnement": "Production",
        "resultatAttendu": "Le paiement passe.",
        "resultatObtenu": "Erreur 500.",
        "etapesReproduction": ["Ouvrir la page", "Cliquer payer"],
    }
    resp = client.post("/api/tickets", json=payload, headers=auth(tech_token))
    assert resp.status_code == 200, resp.text
    t = resp.json()
    assert t["environnement"] == "Production"
    assert t["resultatAttendu"] == "Le paiement passe."
    assert t["etapesReproduction"] == ["Ouvrir la page", "Cliquer payer"]
    assert t["statut"] == "Signalé"  # RG17 — statut initial


def test_creation_ticket_interdite_au_manager(client, manager_token):
    # RG16 — seul un technicien crée un ticket de retour dev.
    resp = client.post("/api/tickets", json={"titre": "x", "priorite": "Basse", "description": "y"}, headers=auth(manager_token))
    assert resp.status_code == 403


def test_liste_tickets(client, dev_token):
    resp = client.get("/api/tickets", headers=auth(dev_token))
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


def test_liste_tickets_filtree_par_developpeur(client, manager_token):
    # Le manager voit TOUS les tickets.
    total = len(client.get("/api/tickets", headers=auth(manager_token)).json())
    assert total >= 5
    # Un développeur ne voit QUE ses tickets (assignés ou signalés) — c'était le bug
    # « tous les dev voient les mêmes tickets » dans l'extension.
    login = client.post("/api/auth/login", json={"email": "sekou.traore@canopee.sn", "password": "x"}).json()
    tok = login["access_token"]
    uid = client.get("/api/me", headers=auth(tok)).json()["id"]
    mine = client.get("/api/tickets", headers=auth(tok)).json()
    assert 0 < len(mine) < total  # un sous-ensemble strict
    assert all(t["assigneAId"] == uid or t["signaleParId"] == uid for t in mine)


# ---------------------------------------------------------------------------
# Recherche de tickets similaires : dégradation gracieuse (mode mock)
# ---------------------------------------------------------------------------
def test_similaires_liste_vide_si_non_configure(client, dev_token):
    resp = client.get("/api/tickets/DEV-100/similaires", headers=auth(dev_token))
    assert resp.status_code == 200
    assert resp.json() == []  # pas de pgvector/embeddings en mode mock -> []


# ---------------------------------------------------------------------------
# Idempotence des écritures : un rejeu avec la même Idempotency-Key ne
# recrée pas la ressource (il rejoue la 1re réponse).
# ---------------------------------------------------------------------------
def test_idempotence_rejeu_ne_cree_pas_de_doublon(client, tech_token):
    headers = {**auth(tech_token), "Idempotency-Key": "clef-test-unique-123"}
    payload = {"titre": "Bug idempotent", "priorite": "Moyenne", "description": "Test idempotence."}

    avant = len(client.get("/api/tickets", headers=auth(tech_token)).json())
    r1 = client.post("/api/tickets", json=payload, headers=headers)
    r2 = client.post("/api/tickets", json=payload, headers=headers)  # même clé -> rejeu
    apres = len(client.get("/api/tickets", headers=auth(tech_token)).json())

    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.json() == r2.json()                 # réponse rejouée à l'identique
    assert r2.headers.get("Idempotent-Replay") == "true"
    assert apres == avant + 1                      # un seul ticket créé, pas deux


def test_idempotence_absente_sans_entete(client, tech_token):
    # Sans en-tête Idempotency-Key : comportement normal (deux créations distinctes).
    payload = {"titre": "Sans clef", "priorite": "Basse", "description": "x"}
    avant = len(client.get("/api/tickets", headers=auth(tech_token)).json())
    client.post("/api/tickets", json=payload, headers=auth(tech_token))
    client.post("/api/tickets", json=payload, headers=auth(tech_token))
    apres = len(client.get("/api/tickets", headers=auth(tech_token)).json())
    assert apres == avant + 2
