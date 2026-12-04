import React, { useState } from 'react';
import type { HealthTimePoint } from '../../types/clientops';

interface OverallHealthChartProps {
  series: HealthTimePoint[];
}

const SERIES_META = [
  { key: 'cloud', label: 'Cloud VM', color: '#10b981' },
  { key: 'linux', label: 'Linux', color: '#22d3ee' },
  { key: 'mobile', label: 'Mobile', color: '#a855f7' },
  { key: 'windows', label: 'Windows', color: '#3b82f6' },
  { key: 'macos', label: 'macOS', color: '#f59e0b' },
] as const;

export const OverallHealthChart: React.FC<OverallHealthChartProps> = ({ series }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 340;
  const height = 140;
  const padLeft = 32;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 22;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const xFor = (i: number) =>
    series.length <= 1 ? padLeft : padLeft + (i / (series.length - 1)) * chartW;
  const yFor = (val: number) => padTop + ((100 - val) / 100) * chartH;

  const activePoint = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-36 overflow-visible select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="rgba(148, 163, 184, 0.14)"
                strokeDasharray="2 3"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[9px] font-mono tabular-nums"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {series.map((pt, i) => (
          <text
            key={pt.dateLabel}
            x={xFor(i)}
            y={height - 4}
            textAnchor="middle"
            className="fill-slate-400 text-[9px] font-mono"
          >
            {pt.dateLabel}
          </text>
        ))}

        {SERIES_META.map((meta) => {
          const points = series
            .map((pt, i) => `${xFor(i)},${yFor(pt[meta.key])}`)
            .join(' ');
          return (
            <polyline
              key={meta.key}
              fill="none"
              stroke={meta.color}
              strokeWidth={1.75}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={points}
            />
          );
        })}

        {hoverIdx !== null && (
          <line
            x1={xFor(hoverIdx)}
            x2={xFor(hoverIdx)}
            y1={padTop}
            y2={padTop + chartH}
            stroke="rgba(226, 232, 240, 0.35)"
            strokeWidth={1}
          />
        )}

        {series.map((pt, i) => (
          <rect
            key={pt.dateLabel}
            x={xFor(i) - chartW / Math.max(series.length * 2, 2)}
            y={padTop}
            width={chartW / Math.max(series.length, 1)}
            height={chartH}
            fill="transparent"
            className="cursor-crosshair"
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
      </svg>

      {activePoint ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono tabular-nums text-slate-300">
          <span className="text-slate-100 font-semibold">{activePoint.dateLabel}</span>
          {SERIES_META.map((m) => (
            <span key={m.key} className="flex items-center gap-1">
              <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: m.color }} />
              {m.label} {activePoint[m.key]}%
            </span>
          ))}
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
          {SERIES_META.map((m) => (
            <span key={m.key} className="flex items-center gap-1">
              <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: m.color }} />
              {m.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
