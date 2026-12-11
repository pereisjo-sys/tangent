import { useIsDark } from './Layout';

/** Chart colours read from the theme, so Recharts follows light and dark mode. */
export function useChartTheme() {
  const dark = useIsDark();
  return dark
    ? { accent: '#A3B396', accent2: '#5E6B55', ink: '#ECEBE6', mute: '#9EA097', grid: '#363833', cursor: 'rgba(255,255,255,0.04)', warn: '#D4AF62', bad: '#DE8C76' }
    : { accent: '#596B50', accent2: '#B9C3AF', ink: '#242622', mute: '#777970', grid: '#E3E2DC', cursor: 'rgba(36,38,34,0.04)', warn: '#A07C2E', bad: '#A85440' };
}

interface TipProps { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: Record<string, unknown> }[]; label?: string | number; unit?: string; format?: (v: number) => string }
export function ChartTip({ active, payload, label, unit, format }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line bg-card px-3 py-2 text-[12.5px] shadow-soft">
      {label != null && <div className="mb-1 font-medium">{String(label)}</div>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 text-mute">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="num text-ink">{format ? format(Number(p.value)) : `${p.value}${unit ? ' ' + unit : ''}`}</span>
        </div>
      ))}
    </div>
  );
}
