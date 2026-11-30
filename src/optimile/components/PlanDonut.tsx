// Donut of tenants per plan, shared by the Super Admin dashboard and the
// subscription overview. Colors follow the original design's tier palette.

const TIER_COLORS: Record<string, { stroke: string; dot: string }> = {
  Basic: { stroke: '#3B82F6', dot: 'bg-blue-500' },
  Pro: { stroke: '#10B981', dot: 'bg-green-500' },
  Enterprise: { stroke: '#F59E0B', dot: 'bg-amber-500' },
  Custom: { stroke: '#8B5CF6', dot: 'bg-purple-500' },
};
const FALLBACK = { stroke: '#94A3B8', dot: 'bg-slate-400' };

export interface DonutSegment {
  name: string;
  tier: string | null;
  count: number;
}

export const segmentColor = (tier: string | null) => (tier && TIER_COLORS[tier]) || FALLBACK;

const CIRCUMFERENCE = 2 * Math.PI * 40;

export function PlanDonut({ segments, total }: { segments: DonutSegment[]; total: number }) {
  let offset = 0;
  return (
    <div className="relative w-48 h-48">
      <svg viewBox="0 0 100 100" className="transform -rotate-90" role="img" aria-label="Tenants by plan">
        <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="20" className="text-muted" />
        {total > 0 &&
          segments.map((segment) => {
            const length = (segment.count / total) * CIRCUMFERENCE;
            const circle = (
              <circle
                key={segment.name}
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={segmentColor(segment.tier).stroke}
                strokeWidth="20"
                strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
                strokeDashoffset={-offset}
              />
            );
            offset += length;
            return circle;
          })}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="text-center">
          <p className="text-2xl text-foreground">{total}</p>
          <p className="text-xs text-muted-foreground">Tenants</p>
        </div>
      </div>
    </div>
  );
}
