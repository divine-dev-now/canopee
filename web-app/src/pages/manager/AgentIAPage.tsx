// Espace manager : historique des interactions des développeurs avec l'assistant IA.
import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { listAiInteractions, AiInteraction } from '../../api/aiInteractions';
import { TableSkeleton } from '../../components/skeletons/TableSkeleton';
import { TableCard } from '../../components/TableCard';

const COLUMNS = '1fr 1.6fr 2fr 1fr';
const MIN_W = 720; // largeur mini avant scroll horizontal (mobile/tablette)

/**
 * RG27 — le manager consulte l'historique des interactions avec l'agent IA
 * (ticket concerné, type de requête, horodatage). Les réponses de l'agent
 * restent simulées côté extension (RG22-26) ; cette page ne montre que la
 * trace d'usage, pas le contenu des réponses.
 */
export function AgentIAPage() {
  const [interactions, setInteractions] = useState<AiInteraction[] | null>(null);

  useEffect(() => {
    listAiInteractions().then(setInteractions);
  }, []);

  if (!interactions) return <TableSkeleton columns={COLUMNS} columnCount={4} rows={5} minWidth={MIN_W} />;

  return (
    <TableCard minWidth={MIN_W}>
      <div
        className="grid items-center gap-3 border-b border-border-head px-[22px] py-[16px] text-[12.5px] font-bold uppercase tracking-[0.03em] text-ink-muted"
        style={{ gridTemplateColumns: COLUMNS }}
      >
        <div>Ticket</div>
        <div>Développeur</div>
        <div>Type de requête</div>
        <div>Date</div>
      </div>
      {interactions.length === 0 && (
        <div className="p-8 text-center text-[13px] text-ink-muted">Aucune interaction avec l'agent IA pour le moment.</div>
      )}
      {interactions.map((i) => (
        <div
          key={i.id}
          className="grid items-center gap-3 border-b border-border-hairline px-[22px] py-[18px] text-[14px] transition-all duration-150 hover:bg-brand-sage/5"
          style={{ gridTemplateColumns: COLUMNS }}
        >
          <div className="font-semibold text-ink-muted">{i.ticketId}</div>
          <div className="text-ink">{i.developpeurNom}</div>
          <div className="flex items-center gap-1.5 text-ink-soft">
            <Sparkles width={13} height={13} strokeWidth={2.25} className="text-brand-forest" />
            {i.queryType}
          </div>
          <div className="text-ink-muted">{i.date}</div>
        </div>
      ))}
    </TableCard>
  );
}
