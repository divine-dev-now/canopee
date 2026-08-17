"""
Idempotence des écritures API.

Objectif : qu'une même requête d'écriture rejouée (double-clic, rejeu réseau,
double effet React) ne crée PAS deux fois la ressource. Le client envoie un
en-tête « Idempotency-Key » ; on mémorise la réponse produite pour cette clé
(portée à l'utilisateur + méthode + chemin) et on la REJOUE à l'identique en
cas de rejeu, sans ré-exécuter l'endpoint.

Implémentation : cache EN MÉMOIRE avec TTL court (settings.idempotency_ttl_seconds)
et verrou « en cours de traitement » pour bloquer deux requêtes concurrentes.
Simple et sans dépendance (suffisant pour une instance unique). Pour une
durabilité multi-instances, il faudrait un store partagé (Redis/Postgres) —
seule cette classe changerait, le middleware (app/main.py) resterait identique.
"""

import asyncio
import time
from typing import Optional


class IdempotencyStore:
    def __init__(self, ttl_seconds: int = 300, max_entries: int = 5000) -> None:
        self.ttl = ttl_seconds
        self.max_entries = max_entries
        # clé -> (status_code, body_bytes, content_type, created_at)
        self._done: dict[str, tuple[int, bytes, str, float]] = {}
        self._inflight: set[str] = set()
        self._lock = asyncio.Lock()

    def _prune(self) -> None:
        now = time.time()
        expired = [k for k, v in self._done.items() if now - v[3] > self.ttl]
        for k in expired:
            self._done.pop(k, None)
        # borne de sécurité : on jette les plus anciennes si le cache gonfle.
        if len(self._done) > self.max_entries:
            oldest = sorted(self._done, key=lambda k: self._done[k][3])
            for k in oldest[: len(self._done) - self.max_entries]:
                self._done.pop(k, None)

    async def begin(self, key: str) -> tuple[str, Optional[tuple[int, bytes, str, float]]]:
        """
        Retourne :
          ("hit", entry)      -> déjà traité, rejouer `entry`
          ("inflight", None)  -> une requête identique est EN COURS -> 409
          ("new", None)       -> première fois (marquée « en cours »)
        """
        async with self._lock:
            self._prune()
            entry = self._done.get(key)
            if entry is not None:
                return "hit", entry
            if key in self._inflight:
                return "inflight", None
            self._inflight.add(key)
            return "new", None

    async def complete(self, key: str, status_code: int, body: bytes, content_type: str) -> None:
        async with self._lock:
            self._done[key] = (status_code, body, content_type, time.time())
            self._inflight.discard(key)

    async def abort(self, key: str) -> None:
        """Libère la clé sans mémoriser (échec/erreur) : un nouvel essai est permis."""
        async with self._lock:
            self._inflight.discard(key)


store = IdempotencyStore()
