import os

from dotenv import load_dotenv

load_dotenv()


class Settings:
    secret_key: str = os.getenv("JWT_SECRET_KEY", "dev-secret-change-me")
    algorithm: str = "HS256"
    access_token_expire_minutes: int = int(os.getenv("JWT_EXPIRE_MINUTES", "480"))
    cors_origins: list[str] = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5174").split(",")
        if origin.strip()
    ]

    # URL du web-app, utilisée pour construire les liens publics envoyés au
    # client (RG13 — lien d'évaluation ; module Tickets d'assistance — lien
    # de suivi futur). Pas de "/" final.
    frontend_url: str = os.getenv("FRONTEND_URL", "http://localhost:5174")

    # Clé API globale (RG — intégration logiciel hôtel/restaurant) : à
    # remplacer par une vraie gestion de clés si besoin d'un système
    # multi-établissements. TODO pour une évolution future.
    assistance_api_key: str = os.getenv("ASSISTANCE_API_KEY", "dev-assistance-key-change-me")

    # ------------------------------------------------------------------
    # Agent IA (RG22-28) — branchement d'un vrai modèle, AU CHOIX.
    #
    # La clé API du modèle reste ICI, côté serveur — jamais dans l'extension
    # ni le web-app. Tant que AI_API_KEY est vide, le backend répond avec
    # des réponses simulées (voir app/routers/ai_assistant.py), donc tout
    # fonctionne sans configuration.
    #
    # AI_BASE_URL permet d'utiliser n'importe quel fournisseur compatible
    # avec l'API OpenAI (la quasi-totalité du marché) :
    #   - OpenAI        : https://api.openai.com/v1        (modèle ex. gpt-4o-mini)
    #   - Mistral       : https://api.mistral.ai/v1        (modèle ex. mistral-small-latest)
    #   - Groq          : https://api.groq.com/openai/v1   (modèle ex. llama-3.3-70b-versatile)
    #   - OpenRouter    : https://openrouter.ai/api/v1     (tous les modèles du marché)
    #   - Ollama local  : http://localhost:11434/v1        (modèle ex. llama3.2 — AI_API_KEY="ollama")
    # Pour Anthropic (Claude), voir le bloc commenté dédié dans
    # app/routers/ai_assistant.py (SDK différent).
    # ------------------------------------------------------------------
    ai_api_key: str = os.getenv("AI_API_KEY", "")
    ai_base_url: str = os.getenv("AI_BASE_URL", "https://api.openai.com/v1")
    ai_model: str = os.getenv("AI_MODEL", "gpt-4o-mini")

    # Envoi du lien d'évaluation par email (RG13) via Resend
    # (https://resend.com). Tant que RESEND_API_KEY est vide, l'envoi reste
    # simulé (log serveur uniquement) — voir app/services/notifications.py.
    # Le WhatsApp, lui, ne passe pas par le backend (voir
    # web-app/src/api/missions.ts::buildWhatsappEvaluationUrl) : aucune clé
    # ne peut envoyer "depuis" un numéro personnel sans un vrai compte
    # WhatsApp Business API (Meta/Twilio) — la solution retenue ouvre le
    # lien wa.me pour que le manager envoie depuis SON propre WhatsApp.
    resend_api_key: str = os.getenv("RESEND_API_KEY", "")
    resend_from_email: str = os.getenv("RESEND_FROM_EMAIL", "Canopée <onboarding@resend.dev>")

    # Supabase — authentification réelle (voir app/routers/web_auth.py).
    # Tant que supabase_url est vide, /auth/login reste en mode démo. Les
    # autres ressources (missions, tickets...) continuent de tourner sur le
    # store en mémoire (app/store.py) — seule l'authentification est
    # branchée sur Supabase pour le moment, voir docs/database/README.md
    # pour migrer le reste des tables.
    supabase_url: str = os.getenv("SUPABASE_URL", "")
    supabase_service_role_key: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    supabase_anon_key: str = os.getenv("SUPABASE_ANON_KEY", "")

    # ------------------------------------------------------------------
    # Recherche de tickets similaires (pgvector) — embeddings via l'API
    # HuggingFace Inference (gratuite). La clé reste ICI, côté serveur.
    # Tant que EMBEDDING_API_KEY est vide, la fonctionnalité est INACTIVE
    # (l'endpoint /tickets/{code}/similaires renvoie une liste vide) — rien
    # ne casse. Voir app/services/embeddings.py + docs/RECHERCHE_SIMILAIRES.md.
    #   1. Créer un jeton gratuit sur https://huggingface.co/settings/tokens
    #   2. Le mettre dans backend/.env : EMBEDDING_API_KEY=hf_xxx
    # Le modèle par défaut (paraphrase-multilingual-MiniLM-L12-v2) produit des
    # vecteurs de dimension 384 — cohérent avec docs/database/similar_search.sql.
    # ------------------------------------------------------------------
    # EMBEDDING_PROVIDER : "ollama" (local, recommandé) ou "hf" (HuggingFace).
    #   - ollama : 100% local, aucune clé. Prérequis : Ollama installé + lancé,
    #     et `ollama pull all-minilm` (modèle 384 dims, cohérent avec le SQL).
    #     -> EMBEDDING_PROVIDER=ollama, EMBEDDING_MODEL=all-minilm
    #   - hf     : API HuggingFace. L'ancienne URL /pipeline/... est décommissionnée ;
    #     utiliser le routeur : EMBEDDING_API_URL=https://router.huggingface.co/hf-inference/models/
    #     (le service ajoute "{model}/pipeline/feature-extraction").
    embedding_provider: str = os.getenv("EMBEDDING_PROVIDER", "ollama")
    embedding_api_key: str = os.getenv("EMBEDDING_API_KEY", "")
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "all-minilm")
    embedding_api_url: str = os.getenv("EMBEDDING_API_URL", "http://localhost:11434/api/embeddings")
    embedding_dim: int = int(os.getenv("EMBEDDING_DIM", "384"))

    # ------------------------------------------------------------------
    # Idempotence des écritures (POST/PUT/PATCH) — voir app/idempotency.py.
    # Le client envoie un en-tête « Idempotency-Key » ; si le backend a déjà
    # traité cette clé (même utilisateur, même route) dans la fenêtre ci-dessous,
    # il REJOUE la réponse mémorisée au lieu de recréer la ressource. Protège
    # contre les doublons accidentels (double-clic, rejeu réseau).
    # TTL volontairement court : ce sont des doublons ACCIDENTELS que l'on vise,
    # pas un système de retry longue durée (passé ce délai, un envoi identique
    # est de nouveau accepté).
    idempotency_ttl_seconds: int = int(os.getenv("IDEMPOTENCY_TTL_SECONDS", "300"))
    idempotency_enabled: bool = os.getenv("IDEMPOTENCY_ENABLED", "1") not in ("0", "false", "False", "")


settings = Settings()
