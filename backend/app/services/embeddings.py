"""
Embeddings pour la recherche de tickets similaires (pgvector).

Le vecteur d'un ticket est produit par un modèle de langue multilingue servi
par l'API HuggingFace Inference (gratuite). La clé (EMBEDDING_API_KEY) reste
côté serveur (app/config.py). Sans clé, `embed_text` renvoie None et la
recherche de similaires est simplement INACTIVE (dégradation gracieuse).

Voir docs/RECHERCHE_SIMILAIRES.md pour l'explication complète.
"""

import time
from typing import Optional

import httpx

from ..config import settings


def _provider() -> str:
    return (settings.embedding_provider or "hf").lower()


def embeddings_enabled() -> bool:
    """Active : Ollama (local, pas de clé) OU HuggingFace avec une clé."""
    if _provider() == "ollama":
        return True
    return bool(settings.embedding_api_key)


def ticket_text(titre: str = "", description: str = "", resultat_attendu: str = "", resultat_obtenu: str = "", etapes=None) -> str:
    """Texte représentatif d'un ticket (concaténation des champs porteurs de sens)."""
    parts = [titre or "", description or "", resultat_attendu or "", resultat_obtenu or ""]
    if etapes:
        parts.append(" ".join(str(e) for e in etapes))
    return " ".join(p for p in parts if p).strip()


def ticket_text_from_row(row: dict) -> str:
    """Idem, depuis une ligne dev_tickets (clés snake_case) ou un ticket normalisé (camelCase)."""
    return ticket_text(
        row.get("titre", ""),
        row.get("description", ""),
        row.get("resultat_attendu", row.get("resultatAttendu", "")),
        row.get("resultat_obtenu", row.get("resultatObtenu", "")),
        row.get("etapes_reproduction", row.get("etapesReproduction", [])) or [],
    )


def _to_vector(data) -> Optional[list[float]]:
    """Normalise la réponse HF en un vecteur plat. Gère le cas token-level (mean-pooling)."""
    if isinstance(data, list) and data and isinstance(data[0], (int, float)):
        vec = [float(x) for x in data]
    elif isinstance(data, list) and data and isinstance(data[0], list) and data[0] and isinstance(data[0][0], (int, float)):
        # Vecteurs par token -> moyenne (mean-pooling) pour obtenir la phrase.
        cols = zip(*data)
        vec = [float(sum(c) / len(c)) for c in cols]
    else:
        return None
    # La dimension doit correspondre à la colonne vector(384) (sinon incohérence modèle/BDD).
    if len(vec) != settings.embedding_dim:
        return None
    return vec


def _hf_url() -> str:
    """URL HF selon le format : routeur (…/models/) => suffixe pipeline ; sinon ancien base+model."""
    base = settings.embedding_api_url.rstrip("/")
    if "router.huggingface.co" in base or base.endswith("/models"):
        return f"{base}/{settings.embedding_model}/pipeline/feature-extraction"
    return f"{base}/{settings.embedding_model}"


def _embed(text: str) -> tuple[Optional[list[float]], str]:
    """Renvoie (vecteur|None, détail). `détail` explique l'échec (diagnostic)."""
    if not embeddings_enabled():
        return None, "fournisseur d'embeddings non configuré"
    if not (text or "").strip():
        return None, "texte vide"

    provider = _provider()
    if provider == "ollama":
        # Ollama local : POST {model, prompt} -> {"embedding": [...]}. Aucune clé.
        try:
            resp = httpx.post(settings.embedding_api_url, json={"model": settings.embedding_model, "prompt": text[:4000]}, timeout=45.0)
        except Exception as exc:  # noqa: BLE001
            return None, f"réseau Ollama ({settings.embedding_api_url}) : {str(exc)[:140]} — Ollama est-il lancé ?"
        if resp.status_code != 200:
            return None, f"Ollama HTTP {resp.status_code} : {resp.text[:200]}"
        try:
            data = resp.json()
            vec = _to_vector(data.get("embedding")) if isinstance(data, dict) else None
        except Exception as exc:  # noqa: BLE001
            return None, f"réponse Ollama illisible : {str(exc)[:120]}"
        if vec is None:
            return None, f"dimension inattendue (attendu {settings.embedding_dim} ; modèle {settings.embedding_model}). Essaie `ollama pull all-minilm`."
        return vec, "ok"

    # HuggingFace : POST {inputs, options} -> liste de floats. 503 = modèle en chargement.
    url = _hf_url()
    headers = {"Authorization": f"Bearer {settings.embedding_api_key}"}
    for _ in range(3):
        try:
            resp = httpx.post(url, headers=headers, json={"inputs": text[:4000], "options": {"wait_for_model": True}}, timeout=45.0)
        except Exception as exc:  # noqa: BLE001 — DNS/réseau
            return None, f"réseau ({url}) : {str(exc)[:140]}"
        if resp.status_code == 503:
            time.sleep(3)
            continue
        if resp.status_code != 200:
            return None, f"HTTP {resp.status_code} : {resp.text[:200]}"
        try:
            vec = _to_vector(resp.json())
        except Exception as exc:  # noqa: BLE001
            return None, f"réponse illisible : {str(exc)[:120]}"
        if vec is None:
            return None, f"format/dimension inattendus (attendu {settings.embedding_dim}) : {resp.text[:120]}"
        return vec, "ok"
    return None, "modèle indisponible (503 après plusieurs essais)"


def embed_text(text: str) -> Optional[list[float]]:
    """Renvoie l'embedding du texte, ou None. Ne lève jamais (best-effort)."""
    return _embed(text)[0]


def probe() -> tuple[bool, str]:
    """Un appel de test qui renvoie (succès, message détaillé) — pour le diagnostic."""
    vec, detail = _embed("test de connexion à l'API d'embeddings")
    return (vec is not None), (detail if vec is None else f"ok — vecteur de dimension {len(vec)}")
