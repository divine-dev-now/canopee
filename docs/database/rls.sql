-- =============================================================================
-- Canopée — Row Level Security (RLS) pour Supabase
-- =============================================================================
-- À exécuter dans l'éditeur SQL de Supabase (Dashboard → SQL Editor → Run).
-- Idempotent : peut être relancé sans risque.
--
-- RAPPEL D'ARCHITECTURE (voir backend/README.md « Brancher Supabase ») :
--   Le frontend (web-app + extension VS Code) ne parle JAMAIS directement à
--   Supabase. Il parle uniquement au backend FastAPI, qui détient la clé
--   `service_role` (variable d'env serveur). Or la clé `service_role`
--   CONTOURNE la RLS par conception.
--
--   Conséquence : la bonne configuration ici est « RLS activée + AUCUNE policy
--   permissive ». Résultat :
--     • service_role (backend)          → accès total (bypass RLS)
--     • anon / authenticated (client)   → accès REFUSÉ (0 policy = tout bloqué)
--
--   C'est volontaire : personne ne doit pouvoir lire/écrire ces tables
--   directement depuis le navigateur, même avec la clé publique (anon).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1) Activer la RLS sur TOUTES les tables du schéma public
--    (boucle dynamique : couvre aussi les tables futures automatiquement)
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security;', t);
  end loop;
end $$;


-- -----------------------------------------------------------------------------
-- 2) Défense en profondeur : retirer tout privilège direct aux rôles clients
--    (anon = visiteur non connecté, authenticated = utilisateur Supabase Auth).
--    Même si une policy était ajoutée par erreur, ces rôles n'ont aucun droit
--    SQL sur les tables => l'accès direct via l'API PostgREST reste refusé.
--    `service_role` n'est PAS touché : le backend continue de tout faire.
-- -----------------------------------------------------------------------------
revoke all privileges on all tables    in schema public from anon, authenticated;
revoke all privileges on all sequences in schema public from anon, authenticated;
revoke all privileges on all functions in schema public from anon, authenticated;

-- Verrouille aussi les objets créés plus tard (nouvelles tables/séquences).
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;


-- -----------------------------------------------------------------------------
-- 3) Vérification — liste les tables et confirme que la RLS est activée
--    (rowsecurity = true) et le nombre de policies (doit être 0).
-- -----------------------------------------------------------------------------
select
  c.relname                                   as table_name,
  c.relrowsecurity                            as rls_active,
  (select count(*) from pg_policies p
     where p.schemaname = 'public'
       and p.tablename = c.relname)           as nb_policies
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;


-- =============================================================================
-- ANNEXE (OPTIONNEL — NE PAS exécuter sauf besoin précis)
-- -----------------------------------------------------------------------------
-- Ces exemples ne servent QUE si un jour vous décidez d'exposer une table
-- directement au frontend (ce qui contredit l'architecture actuelle). Tant que
-- tout passe par le backend, laissez ce bloc commenté.
--
-- Exemple A — autoriser la LECTURE d'une table à tout utilisateur connecté
--             directement via Supabase Auth :
--
--   grant select on public.clients to authenticated;
--   create policy "clients: lecture authentifiée"
--     on public.clients for select
--     to authenticated
--     using (true);
--
-- Exemple B — un utilisateur ne voit QUE sa propre ligne dans `users`
--             (auth.uid() = id du compte Supabase Auth connecté) :
--
--   grant select on public.users to authenticated;
--   create policy "users: chacun voit son profil"
--     on public.users for select
--     to authenticated
--     using (auth.uid() = id);
--
-- Pour supprimer une policy : drop policy "nom de la policy" on public.table;
-- =============================================================================
