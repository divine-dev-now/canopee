-- =============================================================================
-- CONTEOPRO SAV — permissions supplémentaires par utilisateur
-- (à exécuter une fois dans l'éditeur SQL Supabase). Idempotent.
-- =============================================================================
-- Permet d'accorder à un technicien/développeur des droits normalement
-- réservés au manager (créer/annuler des missions, gérer les clients, etc.).
-- Le rôle "manager" a toutes les permissions par défaut (rien à stocker ici).
-- =============================================================================

create table if not exists user_permissions (
  person_id   uuid not null references users (id) on delete cascade,
  permission  text not null,
  primary key (person_id, permission)
);

create index if not exists idx_user_permissions_person on user_permissions (person_id);

alter table user_permissions enable row level security;
