// Courbe de satisfaction par technicien : image générée côté backend, avec un repli SVG local.
import { Tech } from '../types';
import { useBackendChart } from '../api/charts';

interface SatisfactionChartProps {
  techs: Tech[];
  seriesByTech: Record<string, number[]>;
  title?: string;
  subtitle?: string;
  showLegend?: boolean;
}

const W = 560;
const H = 200;
const PAD_Y = 10;

export function SatisfactionChart({
  techs,
  seriesByTech,
  title = 'Satisfaction par technicien',
  subtitle = 'Évolution mensuelle, note moyenne client par mission',
  showLegend = true
}: SatisfactionChartProps) {
  const monthsCount = Math.max(...techs.map((t) => seriesByTech[t.id]?.length ?? 0), 1);
  // Avec un seul mois de données, on centre le point (pas de division par 0).
  const xFor = (i: number) => (monthsCount === 1 ? W / 2 : (i / (monthsCount - 1)) * W);
  const yFor = (v: number) => PAD_Y + (1 - (v - 3.5) / (5 - 3.5)) * (H - PAD_Y * 2);
  const gridLines = [0, 1, 2, 3, 4].map((i) => PAD_Y + i * ((H - PAD_Y * 2) / 4));

  // Diagramme "pro" dessiné côté backend en Python/matplotlib (SVG vectoriel,
  // légende incluse) — voir backend/app/routers/charts.py. En mode mock le
  // hook renvoie null et le SVG local ci-dessous sert de solution de repli.
  const backendChartUrl = useBackendChart('/dashboard/charts/satisfaction');

  if (backendChartUrl) {
    return (
      <div className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
        <div className="mb-1.5 text-[13px] font-bold text-ink">{title}</div>
        <div className="mb-3.5 text-xs text-ink-muted">{subtitle}</div>
        <img src={backendChartUrl} alt={title} className="w-full" />
      </div>
    );
  }

  return (
    <div className="rounded-[24px] bg-white border border-border p-6 shadow-[0_8px_32px_rgba(23,33,27,0.05)]">
      <div className="mb-1.5 text-[13px] font-bold text-ink">{title}</div>
      <div className="mb-3.5 text-xs text-ink-muted">{subtitle}</div>
      {/*
        preserveAspectRatio="none" : le dessin s'étire pour remplir toute la
        largeur du conteneur (au lieu d'être centré à sa taille native). La
        hauteur du SVG (200px) = la hauteur du viewBox (200), donc aucune
        distortion verticale — seul l'axe X s'adapte à l'écran.
        vector-effect="non-scaling-stroke" : garde l'épaisseur des traits
        constante malgré cet étirement horizontal (sinon les segments se
        déformeraient selon leur inclinaison).
      */}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[200px] w-full overflow-visible">
        {gridLines.map((y, i) => (
          <line key={i} x1={0} x2={W} y1={y} y2={y} stroke="#eef1ee" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {techs.map((t) => {
          const series = seriesByTech[t.id] ?? [];
          const points = series.map((v, i) => `${xFor(i)},${yFor(v)}`).join(' ');
          return (
            <g key={t.id}>
              {series.length > 1 && (
                <polyline
                  points={points}
                  fill="none"
                  stroke={t.color}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {/* Points : indispensables quand il n'y a qu'un seul mois (sinon rien ne s'affiche). */}
              {series.map((v, i) => (
                <circle key={i} cx={xFor(i)} cy={yFor(v)} r={4} fill={t.color} vectorEffect="non-scaling-stroke" />
              ))}
            </g>
          );
        })}
      </svg>
      {showLegend && (
        <div className="mt-4 flex flex-wrap gap-3.5">
          {techs.map((t) => {
            const series = seriesByTech[t.id] ?? [];
            const last = series[series.length - 1];
            return (
              <div key={t.id} className="flex items-center gap-[7px] text-xs text-ink">
                <div className="h-[9px] w-[9px] rounded-full" style={{ background: t.color }} />
                {t.name}
                <span className="text-ink-muted">{last?.toFixed(1)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
