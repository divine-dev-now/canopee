"""
Temps réel applicatif — diffusion d'événements aux clients connectés via
WebSocket.

Choix d'architecture : le frontend ne parle qu'au backend (jamais à Supabase
directement, voir README « Brancher Supabase »). On ne branche donc PAS le
Realtime Supabase côté navigateur ; à la place, comme TOUTES les écritures
passent par cette API, le backend est la seule source de vérité des
changements et peut les diffuser lui-même. Un middleware (voir main.py)
publie un événement « invalidate » après chaque mutation réussie (POST/PATCH/
PUT/DELETE), et chaque client WebSocket refetch la ressource concernée.
"""

import asyncio
import json

from fastapi import WebSocket


class Broadcaster:
    def __init__(self) -> None:
        self._clients: set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def register(self, ws: WebSocket) -> None:
        async with self._lock:
            self._clients.add(ws)

    async def unregister(self, ws: WebSocket) -> None:
        async with self._lock:
            self._clients.discard(ws)

    async def publish(self, event: dict) -> None:
        """Envoie l'événement à tous les clients connectés (best-effort)."""
        payload = json.dumps(event)
        async with self._lock:
            clients = list(self._clients)
        for ws in clients:
            try:
                await ws.send_text(payload)
            except Exception:  # noqa: BLE001 — client déconnecté entre-temps
                await self.unregister(ws)


broadcaster = Broadcaster()
