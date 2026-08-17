"""
Tests UNITAIRES — fonctions pures, sans app ni réseau.

Ils couvrent la logique métier isolée : validation des dates de mission,
détection d'anticipation, dérivation de titre et parsing .docx des rapports,
règles de permissions, effets des actions sur les tickets importés, et le
service d'embeddings (normalisation de vecteur, construction d'URL).
"""

import io
from datetime import date

import pytest
from fastapi import HTTPException


# ---------------------------------------------------------------------------
# missions : validation des dates + démarrage/arrêt anticipé
# ---------------------------------------------------------------------------
from app.routers import missions as m


def test_validate_dates_ok_quand_fin_apres_debut():
    m._validate_dates("2026-09-01", "2026-09-05")  # ne lève rien


def test_validate_dates_ok_quand_champ_vide():
    m._validate_dates(None, "2026-09-05")
    m._validate_dates("2026-09-05", None)


def test_validate_dates_rejette_fin_avant_debut():
    with pytest.raises(HTTPException) as exc:
        m._validate_dates("2026-09-10", "2026-09-05")
    assert exc.value.status_code == 400


def test_est_anticipe():
    aujourdhui = date(2026, 8, 15)
    assert m._est_anticipe("2026-08-20", aujourdhui) is True  # avant la date prévue
    assert m._est_anticipe("2026-08-10", aujourdhui) is False
    assert m._est_anticipe("2026-08-15", aujourdhui) is False  # le jour même = pas anticipé
    assert m._est_anticipe(None, aujourdhui) is False  # date invalide -> pas anticipé


def test_jours_entre():
    assert m._jours_entre("2026-09-01", "2026-09-05") == 4
    assert m._jours_entre("2026-09-05", "2026-09-05") == 1  # minimum 1
    assert m._jours_entre("nawak", "2026-09-05") == 1  # repli


# ---------------------------------------------------------------------------
# rapports : nom de fichier sûr, détection colonne manquante
# ---------------------------------------------------------------------------
from app.routers import rapports as r


def test_safe_name():
    assert r._safe_name("mon fichier (1).png") == "mon_fichier_1.png"
    assert r._safe_name("   ") == "fichier"


def test_is_missing_column_error():
    assert r._is_missing_column_error(Exception("PGRST204 could not find column")) is True
    assert r._is_missing_column_error(Exception("column x does not exist")) is True
    assert r._is_missing_column_error(Exception("timeout")) is False


# ---------------------------------------------------------------------------
# ext_tickets : titre dérivé d'un point + parsing .docx d'un import
# ---------------------------------------------------------------------------
def test_derive_title_court_et_long():
    assert et._derive_title("Bug de paiement") == "Bug de paiement"
    long = "x" * 200
    titre = et._derive_title(long)
    assert len(titre) <= 81 and titre.endswith("…")
    assert et._derive_title("") == "Point importé"


def test_parse_docx_points():
    from docx import Document

    doc = Document()
    doc.add_paragraph("Titre du document")  # paragraphe normal -> ignoré
    doc.add_paragraph("Le paiement plante sur la page de validation.", style="List Number")
    doc.add_paragraph("Les montants sont en euros au lieu du FCFA.", style="List Number")
    doc.add_paragraph("Ajouter un filtre par date.", style="List Bullet")
    buf = io.BytesIO()
    doc.save(buf)
    points = et._parse_docx_points(buf.getvalue())
    assert len(points) == 3
    assert points[0].startswith("Le paiement plante")
    # les marqueurs de liste sont retirés
    assert not points[0].startswith(("-", "1", "•"))


# ---------------------------------------------------------------------------
# permissions : rôle manager = tout ; autres rôles = rien par défaut
# ---------------------------------------------------------------------------
from app import permissions as perms


def test_role_permissions():
    assert perms.role_permissions(["manager"]) == set(perms.PERMISSIONS)
    assert perms.role_permissions(["technicien"]) == set()
    assert perms.role_permissions(["developpeur", "technicien"]) == set()


def test_effective_permissions_manager_a_tout():
    eff = perms.effective_permissions(["manager"], "mgr1")
    assert "missions.creer" in eff and "users.gerer" in eff


# ---------------------------------------------------------------------------
# ext_tickets : effets d'une action dev sur un ticket importé "demande client"
# ---------------------------------------------------------------------------
from app.routers import ext_tickets as et


def test_import_action_effects_non_import_rien():
    assert et._import_action_effects("manuel", None, "analyser", None, "Dev", "DEV-1") == (None, None, None)


def test_import_action_effects_rejete_sans_motif_leve_422():
    with pytest.raises(HTTPException) as exc:
        et._import_action_effects("import", "rejete", "analyser", None, "Dev", "DEV-1")
    assert exc.value.status_code == 422


def test_import_action_effects_rejete_avec_motif():
    label, titre, corps = et._import_action_effects("import", "rejete", "analyser", "je pense que c'est utile", "Dev", "DEV-1")
    assert "motif" in label and "DEV-1" in corps and titre


def test_import_action_effects_en_attente_notifie_manager():
    label, titre, corps = et._import_action_effects("import", "en_attente", "analyser", None, "Dev", "DEV-1")
    assert label is None and titre and "DEV-1" in corps


# ---------------------------------------------------------------------------
# embeddings : normalisation du vecteur + construction d'URL HF
# ---------------------------------------------------------------------------
from app.services import embeddings as emb


def test_ticket_text_concatene_les_champs():
    txt = emb.ticket_text("Titre", "Desc", "attendu", "obtenu", ["étape 1", "étape 2"])
    assert "Titre" in txt and "Desc" in txt and "attendu" in txt and "étape 1" in txt


def test_to_vector_liste_plate_bonne_dimension():
    from app.config import settings

    vec = emb._to_vector([0.1] * settings.embedding_dim)
    assert vec is not None and len(vec) == settings.embedding_dim


def test_to_vector_mauvaise_dimension_renvoie_none():
    assert emb._to_vector([0.1, 0.2, 0.3]) is None  # trop court -> None


def test_to_vector_mean_pooling_token_level():
    from app.config import settings

    # 2 "tokens" de dimension embedding_dim -> moyenne
    tokens = [[1.0] * settings.embedding_dim, [3.0] * settings.embedding_dim]
    vec = emb._to_vector(tokens)
    assert vec is not None and abs(vec[0] - 2.0) < 1e-9


def test_hf_url_routeur_ajoute_le_suffixe_pipeline(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "embedding_api_url", "https://router.huggingface.co/hf-inference/models/")
    monkeypatch.setattr(settings, "embedding_model", "the-model")
    assert emb._hf_url() == "https://router.huggingface.co/hf-inference/models/the-model/pipeline/feature-extraction"
