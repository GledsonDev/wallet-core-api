'use client';

interface ChartPoint {
  label: string;
  value: number;
}

interface MiniAreaChartProps {
  points: ChartPoint[];
  height?: number;
  accent?: string;
  showLabels?: boolean;
}

function formatCompactBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(v);
}

export function MiniAreaChart({
  points,
  height = 130,
  accent = '#1428A0',
  showLabels = true,
}: MiniAreaChartProps) {
  if (!points || points.length < 2) {
    return (
      <div className="h-24 rounded-2xl bg-(--sw-surface-muted) flex items-center justify-center text-[12px] text-(--sw-text-muted)">
        Sem histórico suficiente para exibir o gráfico.
      </div>
    );
  }

  const values = points.map((p) => Number(p.value || 0));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(maxVal - minVal, 0.01);

  const w = 520;
  const h = height;
  const padX = 12;
  const padY = 14;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * plotW;
    const y = padY + plotH - ((Number(p.value) - minVal) / span) * plotH;
    return { x, y, label: p.label, value: Number(p.value) };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(h - padY).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(h - padY).toFixed(1)} Z`;

  const first = values[0];
  const last = values[values.length - 1];
  const deltaPct = first > 0 ? ((last - first) / first) * 100 : 0;
  const chartKey = `${points.length}-${first.toFixed(2)}-${last.toFixed(2)}`;

  return (
    <div key={chartKey} className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] tabular-nums text-(--sw-text-muted)">
        <span>Início: {formatCompactBRL(first)}</span>
        <span className={`font-bold ${deltaPct >= 0 ? 'text-(--sw-success)' : 'text-(--sw-danger)'}`}>
          {deltaPct >= 0 ? '+' : ''}
          {deltaPct.toFixed(2)}% no período · {formatCompactBRL(last)}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible" style={{ height }}>
        <defs>
          <linearGradient id={`grad-${accent.replace('#', '')}-${height}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.26" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        <path className="sw-chart-area" d={areaPath} fill={`url(#grad-${accent.replace('#', '')}-${height})`} />
        <path
          className="sw-chart-line"
          d={linePath}
          fill="none"
          stroke={accent}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className="sw-pop-in" cx={coords[coords.length - 1].x} cy={coords[coords.length - 1].y} r="4.2" fill={accent} />
      </svg>
      {showLabels && (
        <div className="flex justify-between text-[10px] text-(--sw-text-muted) tabular-nums px-1">
          <span>{points[0].label}</span>
          <span>{points[Math.floor(points.length / 2)].label}</span>
          <span>{points[points.length - 1].label}</span>
        </div>
      )}
    </div>
  );
}
