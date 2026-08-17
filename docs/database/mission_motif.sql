-- Motif d'un démarrage / arrêt ANTICIPÉ de mission, visible par le manager.
-- À exécuter UNE FOIS dans Supabase → SQL Editor.
--
-- Le backend dégrade gracieusement sans ces colonnes (le changement de statut
-- fonctionne quand même, seul le motif n'est pas persisté). Après ce script,
-- le motif saisi par le technicien s'affiche dans le détail de la mission côté
-- manager.

alter table public.missions add column if not exists demarrage_motif text;  -- démarrage avant la date de début
alter table public.missions add column if not exists arret_motif text;       -- fin avant la date de fin (arrêt prématuré)

-- Dates RÉELLES du cycle (mise « En cours » et mise « Terminé ») — utilisées
-- comme période d'intervention sur le rapport de mission.
alter table public.missions add column if not exists date_demarrage timestamptz;
alter table public.missions add column if not exists date_terminaison timestamptz;
