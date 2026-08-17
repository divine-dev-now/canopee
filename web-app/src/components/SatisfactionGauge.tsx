// Jauge circulaire affichant la note moyenne de satisfaction client.
interface SatisfactionGaugeProps {
  score: number;
  title?: string;
  caption?: string;
}

export function SatisfactionGauge({
  score,
  title = 'Satisfaction globale',
  caption = 'Basé sur les notes clients par mission'
}: SatisfactionGaugeProps) {
  const pct = (score / 5) * 360;
  const gradient = `conic-gradient(#0F4030 ${pct}deg, #E9EFEA ${pct}deg)`;

  return (
    <div className="flex flex-col items-center justify-center rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
      <div className="mb-[18px] self-start text-[13px] font-bold text-ink">{title}</div>
      <div className="flex h-[150px] w-[150px] items-center justify-center rounded-full" style={{ background: gradient }}>
        <div className="flex h-[112px] w-[112px] flex-col items-center justify-center rounded-full bg-white">
          <div className="text-[26px] font-extrabold text-brand-deep">{score.toFixed(1)}</div>
          <div className="text-[11px] text-ink-muted">sur 5</div>
        </div>
      </div>
      <div className="mt-4 text-xs text-ink-muted">{caption}</div>
    </div>
  );
}
