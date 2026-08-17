"""
In-memory "database" for both platforms. One process-wide instance
(`store`, at the bottom) — reset on every server restart, exactly like the
mock modules it mirrors (web-app/src/api/*.ts, vscode-extension/src/api/client.ts).

Swap-in path for Supabase: each router currently reads/writes the
dicts/lists here directly; once Supabase is wired, replace those reads with
`supabase.table(...)` calls inside the routers (see the commented blocks in
each router file) and this module can be deleted.
"""

from dataclasses import dataclass
from typing import Optional

from fastapi import HTTPException

from .data import seed


@dataclass
class Identity:
    id: str
    nom: str
    email: str
    initials: str
    # RG1 : liste des rôles cumulés par ce compte (ex. ["technicien", "developpeur"]).
    # Le rôle "manager" est toujours seul dans cette liste (jamais cumulé).
    roles: list[str]


class Store:
    def __init__(self) -> None:
        self.people: list[Identity] = [Identity(**p) for p in seed.build_people()]
        # RG16-21 : ressource fusionnée (technicien crée/valide, développeur corrige) —
        # un seul dict, servi à la fois sous /api/v1 (extension) et /api (web-app).
        self.ext_tickets: dict[str, dict] = seed.build_dev_tickets()
        self.missions: list[dict] = seed.build_missions()
        self.clients: list[dict] = seed.build_clients()
        self.users: list[dict] = seed.build_app_users()
        self.rapports: list[dict] = seed.build_rapports(self.missions)
        self.feedback: list[dict] = seed.build_feedback()
        # Nouveau module — indépendant du ticket de retour développeur et du lien d'évaluation.
        self.assistance_tickets: dict[str, dict] = seed.build_assistance_tickets()
        # RG27 : historique des interactions avec l'agent IA (ticket, type de requête, horodatage).
        self.ai_interactions: list[dict] = []
        self.settings: dict = {
            "orgName": "Canopée Services",
            "timezone": "Africa/Dakar (GMT)",
            "notifEmail": True,
            "notifTickets": True,
            "whatsappNumber": "",
        }

    def find_person(self, person_id: str) -> Optional[Identity]:
        return next((p for p in self.people if p.id == person_id), None)

    def find_person_by_email(self, email: str) -> Optional[Identity]:
        return next((p for p in self.people if p.email.lower() == email.lower()), None)

    def find_ext_ticket(self, ticket_id: str) -> dict:
        ticket = self.ext_tickets.get(ticket_id)
        if not ticket:
            raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} introuvable.")
        return ticket

    def find_mission(self, mission_id: str) -> dict:
        mission = next((m for m in self.missions if m["id"] == mission_id), None)
        if not mission:
            raise HTTPException(status_code=404, detail="Mission introuvable.")
        return mission

    def find_mission_by_evaluation_token(self, token: str) -> dict:
        """RG14 — recherche par token plutôt que par id : c'est ce que le lien public envoie, pas l'id de mission."""
        mission = next((m for m in self.missions if m.get("evaluationToken") == token), None)
        if not mission:
            raise HTTPException(status_code=404, detail="Lien invalide.")
        return mission

    def find_rapport(self, rapport_id: str) -> dict:
        rapport = next((r for r in self.rapports if r["id"] == rapport_id), None)
        if not rapport:
            raise HTTPException(status_code=404, detail="Rapport introuvable.")
        return rapport

    def find_assistance_ticket(self, ticket_id: str) -> dict:
        ticket = self.assistance_tickets.get(ticket_id)
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket d'assistance introuvable.")
        return ticket


store = Store()
