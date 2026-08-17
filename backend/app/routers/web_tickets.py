"""
Web-app "support ticket" resource, served at /api/tickets — deliberately a
different resource from the extension's /api/v1/tickets (see backend/README.md
for why the two ticket models were kept separate instead of unified).
"""

import time
from datetime import date

from fastapi import APIRouter, Depends

from ..data.seed import DEVS
from ..deps import get_current_identity, require_role
from ..schemas.web import CommentRequest, NewTicketInput, StatusUpdateRequest, Ticket, TicketComment
from ..store import Identity, store

router = APIRouter(prefix="/tickets", tags=["support-tickets"])


@router.get("", response_model=list[Ticket])
def list_tickets(identity: Identity = Depends(get_current_identity)) -> list[Ticket]:
    return [Ticket(**t) for t in store.web_tickets.values()]


@router.post("", response_model=Ticket)
def create_ticket(body: NewTicketInput, identity: Identity = Depends(require_role("technicien", "manager"))) -> Ticket:
    # Assigned to the first developer by default — a real backend would do load balancing.
    assignee = DEVS[0]
    today = date.today().isoformat()
    ticket = {
        "id": f"tk{int(time.time() * 1000)}",
        "idLabel": f"#{1200 + len(store.web_tickets)}",
        "titre": body.titre,
        "signalePar": identity.nom,
        "signaleParId": identity.id,
        "assigneA": assignee["name"],
        "assigneAId": assignee["id"],
        "statut": "Ouvert",
        "priorite": body.priorite,
        "date": today,
        "description": body.description or "Aucune description fournie.",
        "history": [{"user": identity.nom, "action": "a créé le ticket", "date": today}],
        "comments": [],
    }
    store.web_tickets[ticket["id"]] = ticket
    return Ticket(**ticket)


@router.post("/{ticket_id}/comments", response_model=TicketComment)
def add_comment(ticket_id: str, body: CommentRequest, identity: Identity = Depends(get_current_identity)) -> TicketComment:
    ticket = store.find_web_ticket(ticket_id)
    comment = {"author": identity.nom, "initials": identity.initials, "date": date.today().isoformat(), "text": body.text}
    ticket["comments"].append(comment)
    return TicketComment(**comment)


@router.patch("/{ticket_id}/status", response_model=Ticket)
def update_status(ticket_id: str, body: StatusUpdateRequest, identity: Identity = Depends(require_role("developpeur"))) -> Ticket:
    ticket = store.find_web_ticket(ticket_id)
    today = date.today().isoformat()
    ticket["statut"] = body.statut
    ticket["history"].append({"user": identity.nom, "action": f"a changé le statut en « {body.statut} »", "date": today})
    return Ticket(**ticket)
