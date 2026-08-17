// Espace technicien : planning hebdomadaire des missions assignées.
import { useAppData } from '../../context/AppDataContext';
import { useAuth } from '../../context/AuthContext';
import { buildPlanning } from '../../data/seed';
import { Skeleton } from '../../components/Skeleton';

export function TechnicienPlanningPage() {
  const { user } = useAuth();
  const { missions, loading } = useAppData();
  if (!user) return null;
  if (loading) {
    return (
      <div className="flex animate-fadeIn flex-col gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="rounded-[24px] bg-white border border-border p-[20px_24px] shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
            <Skeleton className="mb-3.5 h-3.5 w-32" />
            <Skeleton className="h-[52px] w-full rounded-2xl" />
          </div>
        ))}
      </div>
    );
  }

  const planning = buildPlanning(missions, user.id);

  return (
    <div className="animate-fadeIn flex flex-col gap-4">
      {planning.map((day) => (
        <div key={day.label} className="rounded-[24px] bg-white border border-border p-[20px_24px] shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
          <div className="mb-3.5 text-[13px] font-extrabold text-ink">{day.label}</div>
          <div className="flex flex-col gap-2.5">
            {day.slots.length === 0 && <div className="text-[12.5px] text-ink-muted">Aucun créneau.</div>}
            {day.slots.map((slot, i) => (
              <div key={i} className="flex items-center gap-3.5 rounded-2xl bg-app p-3.5">
                <div className="w-[52px] flex-none text-[13px] font-bold text-brand-forest">{slot.time}</div>
                <div className="flex-1">
                  <div className="text-[13px] font-semibold text-ink">{slot.titre}</div>
                  <div className="text-xs text-ink-muted">{slot.client}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
