
-- le code pour 'initialisation de la base de donnees


create extension if not exists "pgcrypto"; 


-- les type pour les status (les etats)  et roles


create type app_role as enum ('manager', 'technicien', 'developpeur');


create type person_status as enum ('Actif', 'Inactif');

create type mission_type as enum ('Installation', 'Formation', 'Autre'); 
create type mission_status as enum ('Planifié', 'En cours', 'Terminé', 'En cours d''évaluation', 'Clôturé', 'Annulé'); 
create type priorite as enum ('Haute', 'Moyenne', 'Basse');

create type rapport_validation_status as enum ('En attente de validation', 'Validé'); 

create type dev_ticket_status as enum ('Signalé', 'En analyse', 'En correction', 'À tester', 'Validé'); 

create type assistance_ticket_status as enum ('Nouveau', 'Assigné', 'En cours', 'Résolu');
create type assistance_ticket_source as enum ('lien_direct', 'api_integree');

create type client_status as enum ('Actif', 'Inactif');

-- -----------------------------------------------------------------------------
-- les tables 
-- -----------------------------------------------------------------------------

create table users (
  id          uuid primary key references auth.users (id) on delete cascade,
  nom         text not null,
  email       text not null unique,
  numero      text not null unique,
  prenom      text not null,
  initials    text not null,
  statut      person_status not null default 'Actif',
  created_at  timestamptz not null default now()
);
comment on table users is 'Profil applicatif d''un compte Supabase Auth (manager, technicien, développeur).';


create table person_roles (
  person_id  uuid not null references users (id) on delete cascade,
  role       app_role not null,
  primary key (person_id, role)
);
comment on table person_roles is ' technicien + développeur possibles ; manager toujours seul — contrainte applicative côté backend.';

-- -----------------------------------------------------------------------------
-- Clients (établissements hôtel/restaurant)
-- -----------------------------------------------------------------------------

create table clients (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null,
  contact     text not null,
  email       text not null,
  tel         text not null,
  statut      client_status not null default 'Actif',
  created_at  timestamptz not null default now()
);
-- NB : le nombre de missions par client (`missions: int` côté API) se calcule
-- avec un COUNT sur `missions.client_id` plutôt que d'être stocké en double.

-- -----------------------------------------------------------------------------
-- Missions 
-- -----------------------------------------------------------------------------

create table missions (
  id                 uuid primary key default gen_random_uuid(),
  ordre              text not null,                 -- numéro d'affichage (ex. "01")
  titre              text not null,
  type               mission_type not null,         
  client_id          uuid not null references clients (id),
  statut             mission_status not null default 'Planifié', 
  priorite           priorite not null,
  date_debut         date not null,
  date_fin           date not null,
  nombre_jours       int not null check (nombre_jours > 0),
  evaluation_token   text unique,                     
  created_at         timestamptz not null default now()
);
create index idx_missions_statut on missions (statut);
create index idx_missions_evaluation_token on missions (evaluation_token);

-- Techniciens assignés à une mission (plusieurs possibles).
create table mission_techniciens (
  mission_id  uuid not null references missions (id) on delete cascade,
  person_id   uuid not null references users (id),
  primary key (mission_id, person_id)
);

-- réponse du client au lien d'évaluation — une seule ligne par
-- mission (contrainte unique), le TODO du backend mock ("alimenter l'agrégat
-- de satisfaction à partir de la note soumise") se résout avec cette table.
create table evaluations (
  id            uuid primary key default gen_random_uuid(),
  mission_id    uuid not null unique references missions (id) on delete cascade,
  note          smallint not null check (note between 1 and 5),
  commentaire   text,
  submitted_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Rapports de mission 
-- -----------------------------------------------------------------------------

create table rapports (
  id                  uuid primary key default gen_random_uuid(),
  technicien_id       uuid not null references users (id),
  mission_id          uuid not null references missions (id),
  date_intervention   date not null,
  duree_effective     text not null,                  
  description         text not null,                   -- actions menées (RG12)
  conclusion          text not null,
  statut_validation   rapport_validation_status not null default 'En attente de validation', 
  piece_jointe_nom    text,                             
  piece_jointe_url    text,
  validated_at        timestamptz,
  created_at          timestamptz not null default now()
);
create index idx_rapports_mission on rapports (mission_id);
create index idx_rapports_technicien on rapports (technicien_id);

-- -----------------------------------------------------------------------------
-- Tickets d'assistance (module client hôtel/restaurant, indépendant du
-- ticket de retour développeur — créés sans authentification)
-- -----------------------------------------------------------------------------

create table assistance_tickets (
  id                  uuid primary key default gen_random_uuid(),
  date_creation       timestamptz not null default now(),
  etablissement       text not null,
  demandeur_nom       text not null,
  demandeur_prenom    text not null,
  demandeur_fonction  text not null,
  description         text not null,
  statut              assistance_ticket_status not null default 'Nouveau',
  priorite            priorite not null default 'Moyenne',
  assigne_a_id        uuid references users (id),      -- technicien qui a "pris en charge"
  source              assistance_ticket_source not null,
  date_attribution    timestamptz,
  date_resolution     timestamptz
);
create index idx_assistance_tickets_statut on assistance_tickets (statut);

-- -----------------------------------------------------------------------------
-- Tickets de retour développeur — ressource FUSIONNÉE , partagée
-- entre l'extension VS Code et le web-app.
-- -----------------------------------------------------------------------------

create table dev_tickets (
  id                     uuid primary key default gen_random_uuid(),
  code                   text not null unique,           -- format d'affichage "DEV-042"
  titre                  text not null,
  priorite               priorite not null,
  statut                 dev_ticket_status not null default 'Signalé', 
  projet                 text not null,
  date_creation          timestamptz not null default now(),
  branche                text not null,
  signale_par_id         uuid not null references users (id),   -- technicien créateur
  assigne_a_id           uuid not null references users (id),   -- développeur assigné
  environnement          text not null,
  description            text not null,
  resultat_attendu       text not null,
  resultat_obtenu        text not null,
  etapes_reproduction    text[] not null default '{}',
  assistance_ticket_id   uuid references assistance_tickets (id), -- RG21 : rattachement optionnel
  created_at             timestamptz not null default now()
);
create index idx_dev_tickets_statut on dev_tickets (statut);
create index idx_dev_tickets_assigne on dev_tickets (assigne_a_id);

create table dev_ticket_attachments (
  id             uuid primary key default gen_random_uuid(),
  dev_ticket_id  uuid not null references dev_tickets (id) on delete cascade,
  nom            text not null,
  url            text not null
);

-- Timeline unique (actions de workflow + commentaires mélangés),
create table dev_ticket_history (
  id             uuid primary key default gen_random_uuid(),
  dev_ticket_id  uuid not null references dev_tickets (id) on delete cascade,
  utilisateur_id uuid references users (id),
  utilisateur    text not null,                 -- copie lisible (garde l'historique même si le compte est supprimé)
  action         text not null,
  created_at     timestamptz not null default now()
);
create index idx_dev_ticket_history_ticket on dev_ticket_history (dev_ticket_id);

-- -----------------------------------------------------------------------------
--  — historisation IA
-- -----------------------------------------------------------------------------

create table ai_interactions (
  id             uuid primary key default gen_random_uuid(),
  dev_ticket_id  uuid not null references dev_tickets (id),
  developpeur_id uuid not null references users (id),
  query_type     text not null,
  message        text not null,
  created_at     timestamptz not null default now()
);
create index idx_ai_interactions_ticket on ai_interactions (dev_ticket_id);

-- -----------------------------------------------------------------------------
-- Retours développeurs (page "Retours développeurs", libre expression)
-- -----------------------------------------------------------------------------

create table dev_feedback (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references users (id),
  text        text not null,
  created_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Paramètres d'organisation (une seule ligne)
-- -----------------------------------------------------------------------------

create table organization_settings (
  id             boolean primary key default true check (id), -- force une seule ligne
  org_name       text not null default 'Canopée Services',
  timezone       text not null default 'Africa/Dakar (GMT)',
  notif_email    boolean not null default true,
  notif_tickets  boolean not null default true
);
insert into organization_settings (id) values (true);

-- -----------------------------------------------------------------------------
-- Sécurité — RLS activée sur toutes les tables. Le backend FastAPI accède à
-- Supabase avec la clé service_role (qui contourne RLS par conception), donc
-- ces politiques ne servent qu'à bloquer tout accès direct depuis un client
-- (rappel de la règle d'architecture : le frontend ne parle qu'au backend,
-- jamais à Supabase — voir backend/README.md "Brancher Supabase").
-- -----------------------------------------------------------------------------

do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security;', t);
  end loop;
end $$;
-- Aucune policy créée : par défaut, RLS activée + 0 policy = tout accès
-- direct (hors service_role) est refusé. C'est le comportement voulu ici.
