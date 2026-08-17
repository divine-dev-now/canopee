"""
Backfill des embeddings des tickets de retour dev existants (recherche
sémantique pgvector). À lancer UNE FOIS après avoir :
  1. exécuté docs/database/similar_search.sql (colonne embedding + fonction RPC),
  2. renseigné EMBEDDING_API_KEY dans backend/.env.

Usage (depuis backend/) :
    .venv/Scripts/python.exe -m scripts.backfill_embeddings          # seulement ceux sans embedding
    .venv/Scripts/python.exe -m scripts.backfill_embeddings --all    # recalcule TOUT

Idempotent et sûr : chaque échec d'un ticket est ignoré (best-effort).
"""

import sys
import time

from app.services.embeddings import embed_text, embeddings_enabled, probe, ticket_text_from_row
from app.supabase_client import get_supabase, supabase_enabled


def main() -> None:
    force = "--all" in sys.argv
    if not supabase_enabled():
        print("Supabase non configuré — rien à faire.")
        return
    if not embeddings_enabled():
        print("EMBEDDING_API_KEY absent de backend/.env — configure-le puis relance.")
        return

    # Test unique de l'API AVANT de boucler : montre l'erreur exacte si ça coince.
    ok, detail = probe()
    print(f"Test API embeddings : {detail}")
    if not ok:
        print("→ L'API d'embeddings ne répond pas correctement. Rien vectorisé.")
        print("  Vérifie : jeton HF (droit Inference), connexion Internet, modèle EMBEDDING_MODEL.")
        return

    sb = get_supabase()
    rows = sb.table("dev_tickets").select("id,code,titre,description,resultat_attendu,resultat_obtenu,etapes_reproduction,embedding").execute().data
    todo = rows if force else [r for r in rows if not r.get("embedding")]
    print(f"{len(rows)} tickets, {len(todo)} à (re)vectoriser…")

    ok, ko = 0, 0
    for r in todo:
        vec = embed_text(ticket_text_from_row(r))
        if not vec:
            ko += 1
            print(f"  ✗ {r['code']} (embedding indisponible)")
            continue
        try:
            sb.table("dev_tickets").update({"embedding": vec}).eq("id", r["id"]).execute()
            ok += 1
            print(f"  ✓ {r['code']}")
        except Exception as e:  # noqa: BLE001
            ko += 1
            print(f"  ✗ {r['code']} ({str(e)[:60]})")
        time.sleep(0.2)  # respecte le rate-limit gratuit de l'API

    print(f"Terminé : {ok} ok, {ko} échecs.")


if __name__ == "__main__":
    main()
