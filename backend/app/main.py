import hashlib

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.responses import Response

from .config import settings
from .idempotency import store as idempotency_store
from .realtime import broadcaster
from .security import decode_access_token
from .routers import (
    ai_assistant,
    ai_interactions,
    assistance_tickets,
    charts,
    clients,
    evaluations,
    ext_tickets,
    feedback,
    missions,
    notifications,
    rapports,
    satisfaction,
    settings as settings_router,
    users,
    web_auth,
)

app = FastAPI(
    title="Canopée Backend",
    description="Single FastAPI service backing both the VS Code extension (/api/v1/*) and the web app (/api/*).",
    version="0.1.0",
)

@app.middleware("http")
async def broadcast_mutations(request: Request, call_next):
    """
    Temps réel : après CHAQUE mutation réussie (POST/PATCH/PUT/DELETE hors
    authentification), diffuse un événement « invalidate » à tous les clients
    WebSocket connectés. Le frontend refetch alors la ressource concernée →
    mise à jour en direct, multi-onglets / multi-utilisateurs.
    """
    response = await call_next(request)
    if (
        request.method in ("POST", "PATCH", "PUT", "DELETE")
        and response.status_code < 400
        and request.url.path.startswith("/api")
        and "/auth/" not in request.url.path
    ):
        await broadcaster.publish({"type": "invalidate", "path": request.url.path, "method": request.method})
    return response


# Aligné sur le TTL configuré (peut être surchargé par IDEMPOTENCY_TTL_SECONDS).
idempotency_store.ttl = settings.idempotency_ttl_seconds


@app.middleware("http")
async def idempotency(request: Request, call_next):
    """
    Idempotence des écritures : si la requête porte un en-tête « Idempotency-Key »
    et qu'on a DÉJÀ traité cette clé (même utilisateur + méthode + chemin) dans
    la fenêtre TTL, on REJOUE la réponse mémorisée sans ré-exécuter l'endpoint —
    donc pas de doublon. Déclaré APRÈS broadcast_mutations pour être le middleware
    le PLUS EXTERNE : un rejeu court-circuite tout (y compris la diffusion temps
    réel, déjà émise au premier passage). Voir app/idempotency.py.
    """
    key = request.headers.get("idempotency-key")
    if (
        not settings.idempotency_enabled
        or not key
        or request.method not in ("POST", "PUT", "PATCH")
        or not request.url.path.startswith("/api")
        or "/auth/" in request.url.path
    ):
        return await call_next(request)

    # Portée : la clé seule ne suffit pas — on la lie à la méthode, au chemin et
    # au jeton (évite qu'une même clé collée sur deux routes/utilisateurs collisionne).
    auth = request.headers.get("authorization", "")
    scope = hashlib.sha256(f"{key}|{request.method}|{request.url.path}|{auth}".encode("utf-8")).hexdigest()

    state, entry = await idempotency_store.begin(scope)
    if state == "hit":
        status_code, body, content_type, _ = entry
        return Response(content=body, status_code=status_code, media_type=content_type, headers={"Idempotent-Replay": "true"})
    if state == "inflight":
        return JSONResponse({"detail": "Requête identique déjà en cours de traitement."}, status_code=409)

    try:
        response = await call_next(request)
    except Exception:
        await idempotency_store.abort(scope)  # échec non capturé : on laisse réessayer
        raise

    body = b""
    async for chunk in response.body_iterator:
        body += chunk
    content_type = response.headers.get("content-type", "application/json")
    # On ne mémorise QUE les réponses réussies : sur erreur (400/403/409/5xx) on
    # libère la clé pour qu'un nouvel essai — corrigé — soit possible.
    if response.status_code < 400:
        await idempotency_store.complete(scope, response.status_code, body, content_type)
    else:
        await idempotency_store.abort(scope)

    headers = dict(response.headers)
    headers.pop("content-length", None)  # recalculé par Response
    return Response(content=body, status_code=response.status_code, headers=headers)


# CORS déclaré EN DERNIER = middleware le plus EXTERNE : il enveloppe
# l'idempotence, donc même une réponse REJOUÉE (qui court-circuite les
# middlewares internes) reçoit bien ses en-têtes CORS. Sinon le navigateur
# bloquerait le rejeu (Access-Control-Allow-Origin manquant).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    # Filet de sécurité pour le dev local : accepte localhost ET 127.0.0.1 sur
    # n'importe quel port, quelle que soit la façon dont on ouvre le frontend
    # (évite les erreurs CORS dues à un simple écart localhost/127.0.0.1).
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.websocket("/api/ws")
async def realtime_ws(ws: WebSocket) -> None:
    """
    Canal temps réel. Le client envoie son jeton JWT en PREMIER message (pas
    dans l'URL, pour ne pas exposer le jeton). S'il est valide, on garde la
    connexion ouverte et on lui pousse les événements « invalidate ».
    """
    await ws.accept()
    try:
        token = await ws.receive_text()
        decode_access_token(token)  # lève si invalide/expiré
    except Exception:  # noqa: BLE001
        await ws.close(code=1008)
        return

    await broadcaster.register(ws)
    try:
        while True:
            # On ne lit rien d'utile du client (canal descendant), mais receive
            # détecte la déconnexion et sert de ping applicatif.
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001
        pass
    finally:
        await broadcaster.unregister(ws)


# Extension-only : /me au format extension (User), jamais sous /api (le
# web-app a son propre /api/me au format AuthUser dans web_auth.py).
app.include_router(ext_tickets.me_router, prefix="/api/v1")

# RG16-21 — ticket de retour développeur : ressource FUSIONNÉE, montée sous
# LES DEUX préfixes (même router, même store) puisque l'extension et le
# web-app la consomment toutes les deux désormais.
app.include_router(ext_tickets.tickets_router, prefix="/api/v1")
app.include_router(ext_tickets.tickets_router, prefix="/api")

# Web-app contract — exactly per each web-app/src/api/*.ts file's commented calls.
app.include_router(web_auth.router, prefix="/api")
app.include_router(missions.router, prefix="/api")
app.include_router(clients.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(rapports.router, prefix="/api")
app.include_router(feedback.router, prefix="/api")
app.include_router(satisfaction.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")
# Diagrammes dessinés côté serveur (matplotlib) — le frontend affiche l'image, rien de plus.
app.include_router(charts.router, prefix="/api")
app.include_router(settings_router.router, prefix="/api")
# RG14 — endpoints publics (sans authentification), pas besoin d'un préfixe de version différent.
app.include_router(evaluations.router, prefix="/api")
# Nouveau module — tickets d'assistance (lien public + API clé globale, voir assistance_tickets.py).
app.include_router(assistance_tickets.router, prefix="/api")

# RG27 — écriture réservée à l'extension (POST /api/v1/ai-interactions),
# lecture réservée au manager côté web (GET /api/ai-interactions). Même
# routeur monté aux deux préfixes, comme pour les tickets fusionnés.
app.include_router(ai_interactions.router, prefix="/api/v1")
app.include_router(ai_interactions.router, prefix="/api")

# RG22-28 — agent IA : le modèle (quel qu'il soit) est appelé côté backend,
# l'extension n'envoie que {ticketId, message}. Extension uniquement (/api/v1).
app.include_router(ai_assistant.router, prefix="/api/v1")


@app.get("/health", tags=["health"])
def health() -> dict:
    return {"status": "ok"}
