-- =============================================================================
-- Canopée — table des notifications (à exécuter dans l'éditeur SQL Supabase)
-- =============================================================================
-- Idempotent : peut être relancé sans risque.
-- Une notification cible SOIT un utilisateur précis (recipient_id), SOIT tous
-- les comptes d'un rôle (recipient_role) — ex. « nouveau rapport en attente »
-- va à tous les managers.
-- =============================================================================

create table if not exists notifications (
  id             uuid primary key default gen_random_uuid(),
  recipient_id   uuid references users (id) on delete cascade, -- destinataire précis (nullable)
  recipient_role app_role,                                     -- OU tous les comptes de ce rôle (nullable)
  type           text not null,          -- ex. rapport_soumis, rapport_valide, ticket_assigne...
  title          text not null,
  body           text not null,
  mission_id     uuid,                   -- lien optionnel vers une mission
  read           boolean not null default false,
  created_at     timestamptz not null default now()
);

create index if not exists idx_notifications_recipient on notifications (recipient_id);
create index if not exists idx_notifications_role on notifications (recipient_role);
create index if not exists idx_notifications_created on notifications (created_at desc);

-- RLS activée + aucune policy : accès uniquement via le backend (service_role),
-- comme le reste des tables (voir rls.sql).
alter table notifications enable row level security;
