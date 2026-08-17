# Règles de gestion — Canopée

Ce document est la référence unique des règles de gestion (RG) qui pilotent
le système Canopée (extension VS Code + web-app + backend). Il sert de base
au mémoire et de spécification pour le code : chaque RG est implémentée (ou,
pour la section finale, explicitement mise de côté comme périmètre cible).

Certaines règles, telles que fournies initialement, contenaient des
imprécisions ou des ambiguïtés (fautes de frappe, deux formulations qui
décrivent en réalité le même état). Ce document les reformule proprement et
documente, pour chacune, la lecture retenue quand un choix d'interprétation
a été nécessaire — ces choix ont été validés avec le porteur du projet avant
implémentation.

## Module Acteurs et authentification

- **RG1** — Un utilisateur possède un ou plusieurs rôles parmi : technicien,
  développeur, manager.
  > **Clarification retenue** : un compte peut cumuler **technicien +
  > développeur** (une même personne qui intervient sur le terrain et corrige
  > le code — cas fréquent dans une petite équipe). L'utilisateur bascule
  > entre les deux espaces applicatifs via un sélecteur dans l'en-tête. Le
  > rôle **manager reste toujours exclusif** : un manager n'est jamais aussi
  > technicien ou développeur, et réciproquement.
- **RG2** — Un technicien peut créer des tickets de retour développeur.
- **RG3** — Un développeur ne peut traiter que les tickets de retour
  développeur qui lui sont assignés.
- **RG4** — Un manager consulte les indicateurs et n'intervient pas dans le
  traitement des tickets, mais peut commenter.
- **RG5** — Un utilisateur s'authentifie par identifiant et mot de passe
  avant tout accès au système.

## Module Mission (cycle complet)

- **RG6** — Un ticket de mission est créé par le manager. Il précise le type
  de mission, le client concerné, le ou les techniciens assignés, la date
  prévue et la durée estimée.
- **RG7** — Un ticket de mission possède un type parmi : installation,
  configuration, formation, maintenance, assistance, autre.
- **RG8** — Un ticket de mission possède un statut parmi : **planifié**, **en
  cours**, **terminé**, **en cours d'évaluation**, **clôturé** (+ **annulé**,
  conservé en plus du cycle décrit par cette règle — une mission peut être
  annulée avant sa fin naturelle).
  > **Clarification retenue** : la formulation initiale distinguait "terminé",
  > "en attente d'évaluation" (lien pas encore généré) et "en cours
  > d'évaluation" (lien généré, résultat pas encore reçu) — les deux premiers
  > décrivent en réalité la même situation (le lien n'existe pas encore), donc
  > un seul état les couvre : une mission passe directement de **terminé**
  > (rapport rédigé, en attente que le manager génère le lien) à **en cours
  > d'évaluation** (lien généré par le manager) puis à **clôturé** (réponse du
  > client reçue).
- **RG9** — Un ticket de mission peut être assigné à un ou plusieurs
  techniciens.
- **RG10** — Un ticket de mission donne lieu à la rédaction d'un rapport de
  mission par le ou les techniciens assignés.
- **RG11** — Le rapport de mission ne peut être rédigé que par un technicien
  assigné à la mission concernée.
- **RG12** — Un rapport de mission contient : date d'intervention, durée
  effective, description des actions menées, conclusion.
- **RG13** — Après clôture d'une mission (statut **terminé**), le manager
  génère manuellement un lien d'évaluation de satisfaction destiné au client
  (action explicite, pas de génération automatique).
- **RG14** — L'évaluation de satisfaction est accessible via un lien unique à
  usage unique, sans authentification requise.
- **RG15** — Une évaluation de satisfaction ne peut être soumise qu'une seule
  fois par mission.
- **RG12bis** *(ajout)* — Un rapport de mission peut être **validé par le
  manager** (statut « en attente de validation » → « validé »), **transféré
  par email** par le technicien auteur (saisie libre du/des destinataires), et
  peut recevoir une **pièce jointe** (document, photo) ajoutée par le
  technicien auteur.

## Module Ticket de retour développeur

- **RG16** — Un ticket de retour développeur est créé par un technicien
  lorsqu'un problème nécessite une correction logicielle.
- **RG17** — Un ticket de retour développeur possède un statut parmi :
  signalé, en analyse, en correction, à tester, validé.
- **RG18** — Un ticket de retour développeur est transmis à un développeur via
  l'extension Visual Studio Code.
- **RG19** — Un développeur ne peut faire passer un ticket à l'état "à
  tester" qu'après avoir réalisé la correction.
- **RG20** — Le passage de l'état "à tester" à "validé" (ou son renvoi en
  correction) ne peut être effectué que par un technicien, après tests
  fonctionnels.
- **RG21** — Un ticket de retour développeur peut être rattaché à un ticket
  d'assistance d'origine (le problème signalé par le client ayant révélé un
  besoin de correction).
  > **Clarification retenue** : les deux modèles de ticket de retour
  > développeur qui existaient (un côté extension, un côté web-app, avec des
  > vocabulaires de statut différents) sont **fusionnés en une seule
  > ressource**, servie par le même backend aux deux plateformes. Le
  > technicien crée/valide depuis le web-app, le développeur corrige depuis
  > l'extension VS Code.

## Module Agent IA (implémenté)

- **RG22** — L'agent IA n'est accessible qu'aux développeurs, via l'extension
  VS Code.
- **RG23** — L'agent IA ne peut être sollicité que sur un ticket de retour
  développeur existant.
- **RG24** — L'agent IA produit un résumé synthétique du ticket à partir de
  sa description.
- **RG25** — L'agent IA recherche les tickets de retour développeur
  similaires déjà traités, sur la base d'une similarité sémantique calculée
  par embeddings.
- **RG26** — L'agent IA suggère une liste de fichiers ou modules
  potentiellement concernés, sur la base du contexte du ticket et, si
  disponible, du contexte du projet ouvert dans l'éditeur.
- **RG27** — Chaque interaction avec l'agent IA est historisée (ticket
  concerné, type de requête, horodatage) à des fins d'analyse et
  d'évaluation, et consultable par le manager.
- **RG28** — Les suggestions de l'agent IA n'ont aucune valeur décisionnelle ;
  la responsabilité de la correction reste entièrement au développeur.

  > **Note d'implémentation** : conformément au périmètre du projet, l'agent
  > IA est **simulé côté client** (réponses pré-écrites selon l'action
  > choisie) — aucune intégration à un modèle de langage réel n'a été
  > demandée. RG24-26 sont donc satisfaites par des réponses simulées mais
  > cohérentes avec le ticket ouvert ; seule RG27 (historisation) implique un
  > vrai appel réseau vers le backend, car son objet est l'analyse a
  > posteriori, indépendante de la qualité de la réponse simulée.

## Indicateurs manager

- **RG29** — Le système calcule le temps moyen de traitement, **pour les
  tickets de retour développeur et pour les tickets d'assistance**
  (création → validé / création → résolu).
- **RG30** — Le système calcule le taux de tickets de retour développeur
  validés sans renvoi (premier coup) par rapport au nombre total de tickets
  validés.
- **RG31** — Le système calcule la satisfaction moyenne des clients,
  globalement et par technicien.
- **RG32** — Le système calcule la charge de tickets en cours par
  développeur (tickets de retour développeur non terminaux) et par
  technicien (tickets d'assistance non résolus).
- **RG33** — Le manager crée et gère les comptes utilisateurs du système, y
  compris les comptes développeur, technicien (cumulables sur un même
  compte, cf. RG1), et les fiches client. La création de comptes ou de
  fiches client n'est pas accessible aux autres rôles.

## Nouveau module — Tickets d'assistance (clients hôtels/restaurants)

Module client entièrement nouveau, indépendant du lien d'évaluation de
satisfaction (RG13-15) :

- Un lien public (`/assistance`), sans authentification, permet à un client
  (hôtel/restaurant) de créer un ticket d'assistance avec : nom de
  l'établissement, nom et prénom du demandeur, fonction du demandeur,
  description de la demande.
- Une **API sécurisée par clé API globale** (en-tête `X-Api-Key`) permet
  d'intégrer cette création directement dans le logiciel de gestion de
  l'hôtel/restaurant (section « FAQ et Aide » de ce logiciel) — le logiciel
  appelant transmet lui-même les informations déjà connues de lui
  (établissement, demandeur), le client n'a plus qu'à décrire sa demande.
- La section « Tickets d'assistance » (interface technicien) liste tous les
  tickets clients, leur statut/priorité, et le technicien responsable.
  Prendre en charge un ticket le **verrouille** (un seul technicien à la
  fois) ; un technicien peut réaffecter un ticket qu'il ne peut pas
  résoudre.
- Ces tickets alimentent les indicateurs manager (total, non attribués, en
  cours, résolus, répartition par technicien, temps moyen de prise en charge
  et de résolution).
- Pour cette version, la section est présente dans le menu technicien mais
  **grisée/non cliquable** ; elle reste accessible directement par sa route
  pour les besoins de test.

## Règles conçues mais non implémentées (périmètre cible / perspectives)

- **RGc5** — Dans une version future intégrant plusieurs développeurs, le
  technicien sélectionne le développeur destinataire du ticket de retour
  développeur parmi une liste des développeurs disponibles, au moment de la
  création ou du suivi du ticket. *(Aujourd'hui : assignation automatique au
  premier développeur disponible, un seul développeur dans le jeu de
  données.)*
- **Suivi client des tickets d'assistance** — fournir au client un numéro de
  ticket et un lien sécurisé à jeton unique (transmis par email après la
  création) pour suivre l'état de sa demande sans authentification complète.
