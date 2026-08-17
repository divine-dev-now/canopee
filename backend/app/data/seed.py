"""
Shared seed data reproduced from both frontends so the backend serves the
exact same people/tickets/missions they already render against mock data
(web-app/src/data/seed.ts and vscode-extension/src/api/mockData.ts).

Kept as plain dicts (not Pydantic models) — app/store.py owns turning
these into the in-memory "tables" mutated at runtime.
"""

import re
import unicodedata

# NB : "td1" (Cheikh Diouf) apparaît à la fois dans TECHS et DEVS avec le
# même id — c'est le compte de démonstration à double rôle (RG1 : un compte
# peut cumuler technicien + développeur). build_people() ci-dessous détecte
# cet id partagé et ne crée qu'UNE SEULE identité avec roles=["technicien",
# "developpeur"], au lieu de deux comptes distincts.
TECHS = [
    {"id": "t1", "name": "Amadou Diallo", "color": "#7A1E35"},
    {"id": "t2", "name": "Fatou Ndiaye", "color": "#B23A55"},
    {"id": "t3", "name": "Ibrahima Sarr", "color": "#C97F91"},
    {"id": "t4", "name": "Awa Ba", "color": "#C9A227"},
    {"id": "t5", "name": "Moussa Cissé", "color": "#B2703D"},
    {"id": "t6", "name": "Khady Fall", "color": "#5C7A5A"},
    {"id": "td1", "name": "Cheikh Diouf", "color": "#8A6FA3"},
]

DEVS = [
    {"id": "d1", "name": "Sékou Traoré", "color": "#7A1E35"},
    {"id": "d2", "name": "Bineta Sow", "color": "#B23A55"},
    {"id": "d3", "name": "Omar Ndoye", "color": "#C97F91"},
    {"id": "d4", "name": "Aïssatou Diagne", "color": "#B2703D"},
    {"id": "td1", "name": "Cheikh Diouf", "color": "#8A6FA3"},
]

MANAGER = {"id": "mgr1", "name": "Mariama Kane"}

MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin"]

SATISFACTION: dict[str, list[float]] = {
    "t1": [4.4, 4.5, 4.6, 4.7, 4.8, 4.9],
    "t2": [4.1, 4.3, 4.2, 4.4, 4.5, 4.6],
    "t3": [3.9, 4.0, 4.2, 4.1, 4.3, 4.4],
    "t4": [4.6, 4.7, 4.6, 4.8, 4.9, 4.9],
    "t5": [3.8, 4.0, 4.1, 4.2, 4.2, 4.3],
    "t6": [4.2, 4.3, 4.4, 4.3, 4.5, 4.6],
    "td1": [4.3, 4.4, 4.4, 4.5, 4.6, 4.7],
}

CLIENTS_SEED = [
    "Sonatel Business", "Teranga Assurances", "Bio24 Pharma", "Dakar Logistique",
    "Baobab Finance", "Atlantique Trading", "NovaTech Sénégal", "Groupe Sahel",
]
MISSION_TYPES = [
    "Installation réseau", "Maintenance serveur", "Audit sécurité",
    "Déploiement logiciel", "Migration cloud", "Support infrastructure",
]
CONTACTS = [
    "Cheikh Fall", "Awa Sy", "Modou Ndiaye", "Rama Diouf",
    "Assane Sarr", "Mame Diarra", "Yankhoba Ba", "Fanta Cissé",
]

# RG8 : cycle de vie complet — voir la clarification retenue dans
# docs/REGLES_GESTION.md (fusion des deux états ambigus du texte d'origine).
MISSION_STATUSES = (
    ["Planifié"] * 3
    + ["En cours"] * 7
    + ["Terminé"] * 3
    + ["En cours d'évaluation"] * 3
    + ["Clôturé"] * 2
    + ["Annulé"] * 2
)
# RG7 : type structuré, indépendant de MISSION_TYPES (qui ne sert qu'au titre lisible de la mission).
MISSION_TYPE_VALUES = ["Installation", "Configuration", "Formation", "Maintenance", "Assistance", "Autre"]
PRIORITES = ["Haute", "Moyenne", "Basse"]

TICKET_TITLES = [
    "Erreur d'affichage tableau de bord", "Timeout API missions", "Bug export PDF", "Crash application mobile",
    "Notifications non reçues", "Doublon dans la liste clients", "Lenteur chargement planning", "Erreur calcul satisfaction",
    "Bug filtre missions", "Problème synchronisation données", "Erreur 500 création ticket", "Champ requis manquant formulaire",
    "Bug affichage graphique", "Session expirée trop tôt", "Erreur upload pièce jointe", "Bug tri colonnes tableau",
    "Notification en double", "Erreur permissions technicien", "Bug responsive mobile", "Décalage horaire dates",
]
# RG17 : signalé -> en analyse -> en correction -> à tester -> validé.
TICKET_STATUSES = ["Signalé"] * 5 + ["En analyse"] * 4 + ["En correction"] * 3 + ["À tester"] * 3 + ["Validé"] * 5
TICKET_STEP_ORDER = ["Signalé", "En analyse", "En correction", "À tester", "Validé"]
TICKET_STEP_LABEL = {
    "En analyse": "a commencé l'analyse",
    "En correction": "a commencé la correction",
    "À tester": "a soumis une correction pour validation",
    "Validé": "a validé le ticket après tests fonctionnels",  # RG20 — toujours le technicien, jamais le développeur
}
TICKET_PROJETS = ["Application Client", "Portail Manager", "App Mobile Technicien"]

# RG12 : description des actions menées + conclusion séparées, plutôt qu'un seul champ libre.
RAPPORT_DESCRIPTIONS = [
    "Intervention réalisée conformément au planning, aucun incident relevé sur site.",
    "Remplacement d'un composant défectueux puis tests de bon fonctionnement effectués sur site.",
    "Diagnostic complet du système suivi des ajustements nécessaires.",
    "Configuration mise à jour conformément au cahier des charges validé en amont.",
]
RAPPORT_CONCLUSIONS = [
    "Client satisfait de la prestation, aucune action de suivi nécessaire.",
    "Quelques points de vigilance identifiés et transmis au client par email de suivi.",
    "Intervention concluante, à revoir dans 6 mois pour un contrôle de routine.",
    "Prestation validée sur site par le contact client.",
]
RAPPORT_DUREES = ["1h30", "2h00", "2h45", "3h15"]


def initials(name: str) -> str:
    letters = "".join(w[0] for w in name.split(" ") if w)
    return letters[:2].upper()


def email_for(name: str, domain: str = "canopee.sn") -> str:
    # Same NFD-normalisation fix as web-app/src/data/seed.ts::emailFor — accented
    # letters (é, ï, ô...) must fold to their base letter before filtering, or
    # "Sékou" would produce a broken "s.kou" instead of "sekou".
    normalized = unicodedata.normalize("NFD", name)
    normalized = "".join(c for c in normalized if unicodedata.category(c) != "Mn").lower()
    normalized = re.sub(r"[^a-z0-9]+", ".", normalized).strip(".")
    return f"{normalized}@{domain}"


def build_people() -> list[dict]:
    """
    One shared identity list — this is what both /me endpoints (extension and
    web) resolve tokens against.

    RG1 (double rôle) : un id présent à la fois dans TECHS et DEVS (ex. "td1")
    ne doit produire qu'UNE identité avec les deux rôles, pas deux comptes
    séparés — sinon on aurait deux logins pour la même personne. Le rôle
    manager, lui, reste toujours exclusif (jamais cumulé avec les deux
    autres) : il n'est pas construit à partir de TECHS/DEVS.
    """
    dev_ids = {d["id"] for d in DEVS}

    people = [
        {
            "id": MANAGER["id"],
            "nom": MANAGER["name"],
            "email": email_for(MANAGER["name"]),
            "initials": initials(MANAGER["name"]),
            "roles": ["manager"],
        }
    ]

    for t in TECHS:
        roles = ["technicien"]
        if t["id"] in dev_ids:
            roles.append("developpeur")
        people.append(
            {"id": t["id"], "nom": t["name"], "email": email_for(t["name"]), "initials": initials(t["name"]), "roles": roles}
        )

    tech_ids = {t["id"] for t in TECHS}
    for d in DEVS:
        if d["id"] in tech_ids:
            continue  # déjà ajouté ci-dessus avec roles=["technicien", "developpeur"]
        people.append(
            {"id": d["id"], "nom": d["name"], "email": email_for(d["name"]), "initials": initials(d["name"]), "roles": ["developpeur"]}
        )

    return people


def build_missions() -> list[dict]:
    missions = []
    for i in range(20):
        client = CLIENTS_SEED[i % len(CLIENTS_SEED)]
        mtype = MISSION_TYPES[i % len(MISSION_TYPES)]
        tech_ids = [TECHS[i % 6]["id"]]
        if i % 3 == 0:
            tech_ids.append(TECHS[(i + 2) % 6]["id"])
        if i % 5 == 0:
            tech_ids.append(TECHS[(i + 4) % 6]["id"])
        tech_ids = list(dict.fromkeys(tech_ids))
        day = 2 + (i % 26)
        statut = MISSION_STATUSES[i]
        missions.append(
            {
                "id": f"m{i}",
                "ordre": str(i + 1).zfill(2),
                "titre": f"{mtype} - {client}",
                "type": MISSION_TYPE_VALUES[i % len(MISSION_TYPE_VALUES)],
                "client": client,
                "techIds": tech_ids,
                "statut": statut,
                "priorite": PRIORITES[i % 3],
                "dateDebut": f"2026-0{1 + (i % 6)}-{str(day).zfill(2)}",
                "dateFin": f"2026-0{2 + (i % 6)}-{str(day).zfill(2)}",
                "checked": False,
                "evaluationToken": f"seed-token-{i}" if statut in ("En cours d'évaluation", "Clôturé") else None,
            }
        )
    return missions


def build_dev_tickets() -> dict[str, dict]:
    """
    RG16-21 — ticket de retour développeur, ressource FUSIONNÉE (extension +
    web-app, voir backend/README.md). Ids au format "DEV-1xx". Doit rester
    cohérent avec web-app/src/data/seed.ts::buildTickets() (même logique de
    génération, même distribution de statuts) puisque c'est la même ressource.
    """
    tickets = {}
    for i in range(20):
        tech = TECHS[i % 6]
        dev = DEVS[i % 4]
        day = 3 + (i % 25)
        date = f"2026-0{1 + (i % 6)}-{str(day).zfill(2)}"
        statut = TICKET_STATUSES[i]
        ticket_id = f"DEV-{100 + i}"

        # Historique cohérent avec le statut courant — chaque étape franchie laisse une trace.
        historique = [{"utilisateur": tech["name"], "action": "a créé le ticket", "date": date}]
        reached_index = TICKET_STEP_ORDER.index(statut)
        for s in range(1, reached_index + 1):
            step_statut = TICKET_STEP_ORDER[s]
            actor = tech["name"] if step_statut == "Validé" else dev["name"]  # RG20 : seul le technicien valide
            historique.append(
                {
                    "utilisateur": actor,
                    "action": TICKET_STEP_LABEL[step_statut],
                    "date": f"2026-0{1 + (i % 6)}-{str(day + s).zfill(2)}",
                }
            )
        historique.append({"utilisateur": dev["name"], "action": "a commenté : « Pris en compte, analyse en cours. »", "date": date})

        tickets[ticket_id] = {
            "id": ticket_id,
            "titre": TICKET_TITLES[i],
            "priorite": PRIORITES[i % 3],
            "statut": statut,
            "projet": TICKET_PROJETS[i % len(TICKET_PROJETS)],
            "dateCreation": date,
            "branche": f"fix/dev-{100+i}-{TICKET_TITLES[i].lower().replace(' ', '-')}"[:60],
            "signalePar": tech["name"],
            "signaleParId": tech["id"],
            "assigneA": dev["name"],
            "assigneAId": dev["id"],
            "environnement": "Production",
            "description": (
                "Signalé pendant une intervention terrain. Impact sur "
                + ("le suivi des missions" if i % 2 == 0 else "la disponibilité du service")
                + ". À investiguer par l'équipe développement."
            ),
            "resultatAttendu": "Comportement attendu conforme aux spécifications.",
            "resultatObtenu": "Comportement observé différent, à corriger.",
            "etapesReproduction": ["Reproduire le contexte utilisateur", "Déclencher l'action concernée", "Observer le résultat inattendu"],
            "piecesJointes": [],
            "assistanceTicketId": None,
            "historique": historique,
        }
    return tickets


def build_clients() -> list[dict]:
    clients = []
    for i, nom in enumerate(CLIENTS_SEED):
        clients.append(
            {
                "id": f"c{i}",
                "nom": nom,
                "contact": CONTACTS[i],
                "email": email_for(nom, "entreprise.sn" if i % 2 == 0 else "groupe.sn"),
                "tel": f"+221 77 {100 + i * 7} {20 + i} {30 + i}",
                "missions": 2 + (i % 5),
                "statut": "Inactif" if i == 6 else "Actif",
            }
        )
    return clients


def build_app_users() -> list[dict]:
    """Table « Utilisateurs » vue par le manager (RG33) — un utilisateur peut cumuler les deux rôles métier (RG1)."""
    dev_ids = {d["id"] for d in DEVS}
    tech_ids = {t["id"] for t in TECHS}

    users = []
    for i, t in enumerate(TECHS):
        roles = ["Technicien"] + (["Développeur"] if t["id"] in dev_ids else [])
        users.append(
            {
                "id": t["id"],
                "nom": t["name"],
                "email": email_for(t["name"]),
                "roles": roles,
                "statut": "Inactif" if i == 3 else "Actif",
            }
        )
    for d in DEVS:
        if d["id"] in tech_ids:
            continue  # déjà ajouté ci-dessus avec les deux rôles
        users.append({"id": d["id"], "nom": d["name"], "email": email_for(d["name"]), "roles": ["Développeur"], "statut": "Actif"})
    return users


def build_rapports(missions: list[dict]) -> list[dict]:
    rapports = []
    for tech in TECHS:
        tech_missions = [m for m in missions if tech["id"] in m["techIds"] and m["statut"] in ("Terminé", "En cours")]
        for i, m in enumerate(tech_missions[:3]):
            idx = (i + ord(tech["id"][1])) % len(RAPPORT_DESCRIPTIONS)
            rapports.append(
                {
                    "id": f"r-{tech['id']}-{i}",
                    "technicienId": tech["id"],
                    "mission": m["titre"],
                    "date": m["dateDebut"],
                    "dureeEffective": RAPPORT_DUREES[idx % len(RAPPORT_DUREES)],
                    "description": RAPPORT_DESCRIPTIONS[idx],
                    "conclusion": RAPPORT_CONCLUSIONS[idx],
                    # RG12bis : quelques rapports déjà validés dans le jeu de données pour montrer les deux états.
                    "statutValidation": "Validé" if i == 0 else "En attente de validation",
                    "pieceJointe": None,
                }
            )
    rapports.sort(key=lambda r: r["date"], reverse=True)
    return rapports


def build_feedback() -> list[dict]:
    return [
        {
            "id": "fb1",
            "author": "Bineta Sow",
            "initials": "BS",
            "date": "2026-06-10",
            "text": "Plusieurs tickets liés au même bug de synchronisation planning — proposition de créer un correctif commun.",
        },
        {
            "id": "fb2",
            "author": "Omar Ndoye",
            "initials": "ON",
            "date": "2026-06-05",
            "text": "Le module d'export PDF a besoin d'une refonte, plusieurs signalements similaires ce mois-ci.",
        },
        {
            "id": "fb3",
            "author": "Sékou Traoré",
            "initials": "ST",
            "date": "2026-05-28",
            "text": "Ajout de logs supplémentaires côté API missions pour diagnostiquer les timeouts.",
        },
    ]


# Nouveau module — tickets d'assistance créés par des clients hôtels/restaurants
# (indépendant du ticket de retour développeur et du lien d'évaluation).
ASSISTANCE_ETABLISSEMENTS = ["Hôtel Teranga", "Restaurant Le Baobab", "Hôtel Lagune Bleue", "Le Ndar Grill", "Hôtel Sokhamon"]
ASSISTANCE_DESCRIPTIONS = [
    "La caisse enregistreuse ne synchronise plus les commandes avec le logiciel de réservation.",
    "Impossible d'imprimer les factures depuis ce matin.",
    "Le planning des chambres affiche des doublons pour la semaine prochaine.",
    "Les clients ne reçoivent plus l'email de confirmation de réservation.",
    "Le module de facturation affiche un montant erroné sur les acomptes.",
]


def build_assistance_tickets() -> dict[str, dict]:
    demandeurs = [
        ("Fatou", "Cissé", "Réceptionniste"),
        ("Moussa", "Diop", "Gérant"),
        ("Aïda", "Fall", "Responsable salle"),
        ("Ousmane", "Ba", "Directeur"),
        ("Ndèye", "Sarr", "Réceptionniste"),
    ]
    statuses = ["Nouveau", "Nouveau", "Assigné", "En cours", "Résolu"]
    tickets = {}
    for i in range(5):
        prenom, nom, fonction = demandeurs[i]
        statut = statuses[i]
        day = 5 + i
        date_creation = f"2026-07-{str(day).zfill(2)}"
        tech = TECHS[i % 6]
        ticket_id = f"AST-{100 + i}"
        tickets[ticket_id] = {
            "id": ticket_id,
            "dateCreation": date_creation,
            "etablissement": ASSISTANCE_ETABLISSEMENTS[i],
            "demandeurNom": nom,
            "demandeurPrenom": prenom,
            "demandeurFonction": fonction,
            "description": ASSISTANCE_DESCRIPTIONS[i],
            "statut": statut,
            "priorite": PRIORITES[i % 3],
            "assigneA": tech["name"] if statut != "Nouveau" else None,
            "assigneAId": tech["id"] if statut != "Nouveau" else None,
            "source": "api_integree" if i % 2 == 0 else "lien_direct",
            "dateAttribution": f"2026-07-{str(day + 1).zfill(2)}" if statut != "Nouveau" else None,
            "dateResolution": f"2026-07-{str(day + 3).zfill(2)}" if statut == "Résolu" else None,
        }
    return tickets


