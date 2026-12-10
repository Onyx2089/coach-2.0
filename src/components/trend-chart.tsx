"use client";

import { useState } from "react";
import { formatClock } from "@/lib/format";
import type { TrendPoint } from "@/lib/training/progress";
import { useWidth } from "./use-width";

const H = 190;
const PAD = { top: 14, right: 14, bottom: 24, left: 52 };

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const time = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getTime();

type Props = {
  points: TrendPoint[];
  color: string;
  /** `temps` : durées, le plus rapide en haut. */
  unit: "temps" | "nombre";
  label: string;
};

/** Courbe d'une seule mesure dans le temps, un point par séance, avec la valeur au survol. */
export function TrendChart({ points, color, unit, label }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth<HTMLDivElement>(460);
  if (points.length < 2) return null;

  const show = (v: number) => (unit === "temps" ? formatClock(v) : String(Math.round(v)));
  const values = points.map((p) => p.value);
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  // Graduations rondes : toutes les 5 ou 10 min pour un temps, 1 ou 2 points pour un nombre.
  const step = unit === "temps" ? (hi - lo > 1200 ? 600 : 300) : hi - lo > 5 ? 2 : 1;
  const yMin = Math.floor(lo / step) * step;
  const yMax = Math.max(yMin + step, Math.ceil(hi / step) * step);
  const ticks: number[] = [];
  for (let t = yMin; t <= yMax; t += step) ticks.push(t);

  const [t0, t1] = [time(points[0].date), time(points[points.length - 1].date)];
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (ymd: string) => PAD.left + ((time(ymd) - t0) / Math.max(1, t1 - t0)) * iw;
  const y = (v: number) => {
    const up = (v - yMin) / (yMax - yMin);
    return PAD.top + (unit === "temps" ? up : 1 - up) * ih;
  };

  const months: string[] = [];
  for (const d = new Date(t0); d.getTime() <= t1; d.setUTCMonth(d.getUTCMonth() + 1, 1)) {
    const ymd = `${d.toISOString().slice(0, 7)}-01`;
    if (time(ymd) >= t0) months.push(ymd);
  }
  const monthStep = Math.max(1, Math.ceil((months.length * 40) / iw));

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const at = PAD.left + ((e.clientX - rect.left) / rect.width) * iw;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - at) < Math.abs(x(points[best].date) - at)) best = i;
    });
    setHover(best);
  }

  const h = hover === null ? null : points[hover];
  const [first, last] = [points[0], points[points.length - 1]];

  return (
    <div ref={box} className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full"
        height={H}
        role="img"
        aria-label={`${label} : ${show(first.value)} le ${dayFmt.format(time(first.date))}, ${show(last.value)} le ${dayFmt.format(time(last.date))}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeDasharray="2 4" strokeOpacity={0.7} />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--color-ink-soft)">
              {show(t)}
            </text>
          </g>
        ))}
        {months
          .filter((_, i) => i % monthStep === 0)
          .map((m) => (
            <text key={m} x={x(m)} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--color-ink-soft)">
              {monthFmt.format(time(m)).replace(".", "").toUpperCase()}
            </text>
          ))}
        <polyline
          points={points.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {points.length <= 20 &&
          points.map((p, i) => (
            <circle key={i} cx={x(p.date)} cy={y(p.value)} r={4} fill={color} stroke="var(--color-panel)" strokeWidth={2} />
          ))}
        {h && (
          <g pointerEvents="none">
            <line x1={x(h.date)} x2={x(h.date)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--color-ink-soft)" />
            <circle cx={x(h.date)} cy={y(h.value)} r={5} fill={color} stroke="var(--color-panel)" strokeWidth={2} />
          </g>
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={iw}
          height={ih}
          fill="transparent"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 border border-line bg-night/95 px-3 py-1.5 text-sm whitespace-nowrap"
          style={{
            left: x(h.date),
            transform: x(h.date) > W / 2 ? "translateX(calc(-100% - 10px))" : "translateX(10px)",
          }}
        >
          <span className="text-ink-soft">{dayFmt.format(time(h.date))}</span> <strong>{show(h.value)}</strong>
        </div>
      )}
    </div>
  );
}
