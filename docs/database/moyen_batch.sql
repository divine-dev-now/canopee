-- Lot « moyen » : multi-type de mission + pièces jointes multiples du rapport.
-- À exécuter UNE FOIS dans Supabase → SQL Editor (idempotent).
--
-- Le code dégrade gracieusement sans ces colonnes (multi-type retombe sur le
-- type unique ; les pièces jointes retombent sur l'unique piece_jointe_*).

-- Types multiples d'une mission (ex. "Installation,Formation"). La colonne enum
-- `type` reste le type "principal" (1er sélectionné) pour compat ; `types`
-- porte la liste complète.
alter table public.missions add column if not exists types text;

-- Pièces jointes multiples du rapport (max 3 images) : liste JSON [{nom,url}].
-- Complète l'unique piece_jointe_nom/url historique.
alter table public.rapports add column if not exists pieces_jointes jsonb;
