-- Import de points (.docx) -> tickets de retour développeur.
-- À exécuter UNE FOIS dans Supabase → SQL Editor.
--
-- Le code backend (app/routers/ext_tickets.py) dégrade gracieusement tant que
-- ces colonnes n'existent pas (les tickets importés se créent quand même, mais
-- sans rattachement client ni label de validation manager). Après ce script,
-- l'import client + le workflow de validation manager sont pleinement persistés.

-- Client concerné (NULL = points internes, non liés à un client).
alter table public.dev_tickets add column if not exists client_id uuid references public.clients(id);

-- Origine du ticket : 'manuel' (création classique) ou 'import' (issu d'un .docx).
alter table public.dev_tickets add column if not exists origine text not null default 'manuel';

-- Validation manager (uniquement pour les imports "demande client") :
--   NULL          -> non concerné (ticket non importé, ou import sans client)
--   'en_attente'  -> importé, en attente d'une décision du manager
--   'valide'      -> validé par le manager
--   'rejete'      -> rejeté par le manager
--   'reflexion'   -> mis en réflexion par le manager
alter table public.dev_tickets add column if not exists validation_manager text;

-- Nom du manager qui a statué (affiché au développeur : "validé par …").
alter table public.dev_tickets add column if not exists validation_manager_par text;

-- Note/motif OPTIONNEL de la décision définitive (validé/rejeté), mis en
-- évidence dans le détail du ticket et remonté au dev + technicien.
alter table public.dev_tickets add column if not exists validation_manager_note text;
