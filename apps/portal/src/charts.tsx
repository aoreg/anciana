import { useState } from 'react';

import type { DomainProgress } from './api';

// One small multiple per cognitive domain. Two stacked panels share the session x-axis but
// never a y-axis: difficulty level (1-10, line) above, session accuracy (0-100%, bars) below.

const W = 320;
const PAD_L = 38;
const PAD_R = 10;
const LEVEL_H = 96;
const ACC_H = 44;
const GAP = 14;
const H = LEVEL_H + GAP + ACC_H + 18;

const fmtDate = (iso: string) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });

export function DomainChart({ d }: { d: DomainProgress }) {
  const [hover, setHover] = useState<number | null>(null);
  const pts = d.series;
  if (pts.length === 0) return <p className="muted">No sessions yet.</p>;
  const plotW = W - PAD_L - PAD_R;
  const x = (i: number) => PAD_L + (pts.length === 1 ? plotW / 2 : (i / (pts.length - 1)) * plotW);
  const yLevel = (lvl: number) => 6 + (1 - (lvl - 1) / 9) * (LEVEL_H - 12);
  const accTop = LEVEL_H + GAP;
  const barW = Math.max(2, Math.min(10, plotW / pts.length - 2));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yLevel(p.level).toFixed(1)}`).join('');
  const hp = hover != null ? pts[hover] : null;

  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${d.label}: level ${pts[0].level} to ${pts[pts.length - 1].level} over ${pts.length} sessions`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - box.left) / box.width) * W;
          const i = Math.round(((px - PAD_L) / plotW) * (pts.length - 1));
          setHover(Math.max(0, Math.min(pts.length - 1, i)));
        }}
      >
        {/* level panel: recessive grid at 1, 5, 10 */}
        {[1, 5, 10].map((l) => (
          <g key={l}>
            <line x1={PAD_L} x2={W - PAD_R} y1={yLevel(l)} y2={yLevel(l)} className="grid" />
            <text x={PAD_L - 6} y={yLevel(l) + 4} className="tick" textAnchor="end">
              {l}
            </text>
          </g>
        ))}
        <path d={line} className="series-line" />
        <circle cx={x(pts.length - 1)} cy={yLevel(pts[pts.length - 1].level)} r={4} className="series-dot" />

        {/* accuracy panel */}
        <line x1={PAD_L} x2={W - PAD_R} y1={accTop + ACC_H} y2={accTop + ACC_H} className="axis" />
        <text x={PAD_L - 6} y={accTop + 8} className="tick" textAnchor="end">
          100%
        </text>
        {pts.map((p, i) => {
          const h = Math.max(1, p.accuracy * ACC_H);
          return (
            <rect
              key={p.session_id}
              x={x(i) - barW / 2}
              y={accTop + ACC_H - h}
              width={barW}
              height={h}
              rx={Math.min(2, barW / 2)}
              className={hover === i ? 'bar bar-hover' : 'bar'}
            />
          );
        })}

        {hp && hover != null && (
          <line x1={x(hover)} x2={x(hover)} y1={0} y2={accTop + ACC_H} className="crosshair" />
        )}
        <text x={PAD_L} y={H - 2} className="tick">
          {fmtDate(pts[0].date)}
        </text>
        <text x={W - PAD_R} y={H - 2} className="tick" textAnchor="end">
          {fmtDate(pts[pts.length - 1].date)}
        </text>
      </svg>
      <div className="chart-legend">
        <span>
          <i className="key-line" /> Level (1–10)
        </span>
        <span>
          <i className="key-bar" /> Session accuracy
        </span>
        {hp && (
          <span className="tooltip">
            {fmtDate(hp.date)} · level {hp.level} · {Math.round(hp.accuracy * 100)}% correct
          </span>
        )}
      </div>
    </div>
  );
}
