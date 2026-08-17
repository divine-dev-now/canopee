-- Champs "rapport de mission" enrichis (design aligné sur le modèle CONTEOPRO SAV).
-- À exécuter UNE FOIS dans Supabase → SQL Editor.
--
-- Le code backend (app/routers/rapports.py) dégrade gracieusement tant que
-- ces colonnes n'existent pas : la création/édition de rapport continue de
-- fonctionner, mais les sections Contexte / Résultats / Difficultés /
-- Compétences du PDF restent vides. Après ce script, elles sont persistées.

alter table public.rapports add column if not exists contexte     text not null default '';
alter table public.rapports add column if not exists resultats    text not null default '';
alter table public.rapports add column if not exists difficultes  text not null default '';
alter table public.rapports add column if not exists competences  text not null default '';

-- (Rappel) La pièce jointe est stockée dans le bucket Storage « rapports »
-- (créé automatiquement par le backend au 1er upload) ; l'URL publique est
-- enregistrée dans rapports.piece_jointe_url, le nom dans piece_jointe_nom.
