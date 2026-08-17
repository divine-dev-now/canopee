// Tableau Kanban des missions : une colonne par statut, cartes glissables.
// Le glisser-déposer ne fait QUE des transitions autorisées (décidé par le
// parent via onMove, selon le rôle) — cohérent avec le workflow verrouillé.
import { useState } from 'react';
import { AppUser, Mission, MissionStatus } from '../types';
import { MISSION_STATUS_COLORS, PRIO_COLORS, initials } from '../data/seed';
import { personName, personColor } from '../data/team';

const COLUMNS: MissionStatus[] = ['Planifié', 'En cours', 'Terminé', "En cours d'évaluation", 'Clôturé', 'Annulé'];

interface MissionKanbanProps {
  missions: Mission[];
  users: AppUser[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Appelé au dépôt d'une carte dans une colonne. Le parent valide la transition selon le rôle. */
  onMove: (mission: Mission, target: MissionStatus) => void;
}

export function MissionKanban({ missions, users, selectedId, onSelect, onMove }: MissionKanbanProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<MissionStatus | null>(null);

  const byStatus = (s: MissionStatus) => missions.filter((m) => m.statut === s);

  return (
    <div className="flex gap-4 overflow-x-auto pb-3">
      {COLUMNS.map((col) => {
        const sc = MISSION_STATUS_COLORS[col];
        const cards = byStatus(col);
        const isOver = overCol === col;
        return (
          <div
            key={col}
            onDragOver={(e) => {
              e.preventDefault();
              setOverCol(col);
            }}
            onDragLeave={() => setOverCol((c) => (c === col ? null : c))}
            onDrop={(e) => {
              e.preventDefault();
              setOverCol(null);
              const id = e.dataTransfer.getData('text/plain') || dragId;
              const mission = missions.find((m) => m.id === id);
              setDragId(null);
              if (mission && mission.statut !== col) onMove(mission, col);
            }}
            className={`flex w-[260px] flex-none flex-col rounded-2xl border p-2.5 transition-colors duration-150 ${
              isOver ? 'border-brand-forest bg-[#F4F8F5]' : 'border-border bg-app/60'
            }`}
          >
            <div className="mb-2.5 flex items-center justify-between px-1.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: sc.color }} />
                <span className="text-[12.5px] font-bold text-ink">{col}</span>
              </div>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-ink-muted">{cards.length}</span>
            </div>

            <div className="flex flex-col gap-2">
              {cards.length === 0 && <div className="px-1.5 py-3 text-[11.5px] text-ink-muted">—</div>}
              {cards.map((m) => (
                <div
                  key={m.id}
                  draggable
                  onDragStart={(e) => {
                    setDragId(m.id);
                    e.dataTransfer.setData('text/plain', m.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setOverCol(null);
                  }}
                  onClick={() => onSelect?.(m.id)}
                  className={`cursor-pointer rounded-xl border bg-white p-3 shadow-[0_1px_3px_rgba(23,33,27,0.06)] transition-all duration-150 hover:shadow-[0_4px_14px_rgba(23,33,27,0.1)] ${
                    selectedId === m.id ? 'border-brand-forest ring-1 ring-brand-forest' : 'border-border-hairline'
                  } ${dragId === m.id ? 'opacity-50' : ''}`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-ink-muted">#{m.ordre}</span>
                    <span className="h-2 w-2 rounded-full" style={{ background: PRIO_COLORS[m.priorite] }} title={`Priorité ${m.priorite}`} />
                  </div>
                  <div className="mb-1 text-[12.5px] font-bold leading-snug text-ink">{m.titre}</div>
                  <div className="mb-2 truncate text-[11.5px] text-ink-muted">{m.client}</div>
                  <div className="flex items-center justify-between">
                    <div className="flex -space-x-1.5">
                      {m.techIds.slice(0, 3).map((id) => (
                        <span
                          key={id}
                          title={personName(users, id)}
                          className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-border text-[9px] font-bold text-white"
                          style={{ background: personColor(id) }}
                        >
                          {initials(personName(users, id))}
                        </span>
                      ))}
                      {m.techIds.length > 3 && <span className="ml-2 text-[11px] text-ink-muted">+{m.techIds.length - 3}</span>}
                    </div>
                    <span className="text-[10.5px] text-ink-muted">{m.dateFin}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
