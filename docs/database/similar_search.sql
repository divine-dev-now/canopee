-- Recherche de tickets similaires (sémantique) — pgvector.
-- À exécuter UNE FOIS dans Supabase → SQL Editor (idempotent).
--
-- Principe : chaque ticket de retour dev porte un EMBEDDING (vecteur 384 dims,
-- produit par un modèle de langue multilingue via l'API HuggingFace, voir
-- backend/app/services/embeddings.py). La similarité entre deux tickets = la
-- proximité de leurs vecteurs (distance cosinus). La fonction match_dev_tickets
-- renvoie les N tickets les plus proches d'un vecteur donné.
-- Voir docs/RECHERCHE_SIMILAIRES.md pour l'explication complète.

-- 1) Extension pgvector (disponible sur Supabase).
create extension if not exists vector;

-- 2) Colonne d'embedding sur les tickets. 384 = dimension du modèle
--    paraphrase-multilingual-MiniLM-L12-v2 (défaut). Si tu changes de modèle,
--    adapte cette dimension.
alter table public.dev_tickets add column if not exists embedding vector(384);

-- 3) Index ANN (cosinus) pour accélérer la recherche des plus proches voisins.
--    ivfflat : bon compromis ; `lists` ~ sqrt(nb lignes), 100 convient large.
create index if not exists dev_tickets_embedding_idx
  on public.dev_tickets using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- 4) Fonction de recherche : renvoie les `match_count` tickets les plus proches
--    de `query_embedding`, en excluant éventuellement un id (le ticket courant).
--    `similarity` = 1 - distance cosinus (1 = identique, 0 = orthogonal).
create or replace function public.match_dev_tickets(
  query_embedding vector(384),
  match_count int default 5,
  exclude_id uuid default null
)
returns table (id uuid, code text, titre text, statut text, similarity float)
language sql stable
as $$
  select t.id, t.code, t.titre, t.statut,
         1 - (t.embedding <=> query_embedding) as similarity
  from public.dev_tickets t
  where t.embedding is not null
    and (exclude_id is null or t.id <> exclude_id)
  order by t.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;
