"use client";

import { useState } from "react";
import { useWidth } from "./use-width";
import type { LoadPoint } from "@/lib/stats";

const H = 200;
const PAD = { top: 10, right: 46, bottom: 22, left: 30 };

const SERIES = [
  { key: "fitness", label: "Forme", color: "var(--color-cyan)", dash: undefined },
  { key: "fatigue", label: "Fatigue", color: "var(--color-pink)", dash: undefined },
  { key: "freshness", label: "Fraîcheur", color: "var(--color-yellow)", dash: "6 4" },
] as const;

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", timeZone: "UTC" });
const fmtDay = (ymd: string) => dayFmt.format(new Date(`${ymd}T12:00:00Z`));

/** Forme (42 j), fatigue (7 j) et fraîcheur (forme − fatigue), une valeur par jour, avec réticule au survol. */
export function LoadChart({ points }: { points: LoadPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth<HTMLDivElement>(460);
  if (points.length < 2) return null;

  const values = points.flatMap((p) => [p.fitness, p.fatigue, p.freshness]);
  const yMin = Math.min(0, ...values);
  const yMax = Math.max(1, ...values) * 1.08;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i / (points.length - 1)) * iw;
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * ih;
  const line = (k: (typeof SERIES)[number]["key"]) =>
    points.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");

  // Graduations : 0 et deux valeurs rondes.
  const step = niceStep((yMax - yMin) / 3);
  const ticks: number[] = [];
  for (let t = Math.ceil(yMin / step) * step; t <= yMax; t += step) ticks.push(t);

  // Repères de mois sur l'axe horizontal.
  const monthTicks = points
    .map((p, i) => ({ i, ymd: p.ymd }))
    .filter(({ ymd }) => ymd.endsWith("-01"));
  // Un nom de mois prend environ 34 px : on en saute quand la place manque.
  const monthStep = Math.max(1, Math.ceil((monthTicks.length * 34) / iw));

  const last = points[points.length - 1];
  const h = hover !== null ? points[hover] : null;

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - rect.left) / rect.width) * iw;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round((rel / iw) * (points.length - 1)))));
  }

  return (
    <div ref={box} className="relative mt-3">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full"
        height={H}
        role="img"
        aria-label={`Forme ${last.fitness}, fatigue ${last.fatigue}, fraîcheur ${last.freshness} au ${fmtDay(last.ymd)}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--color-line)"
              strokeDasharray={t === 0 ? undefined : "2 4"}
              strokeOpacity={t === 0 ? 1 : 0.6}
            />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--color-ink-soft)">
              {t}
            </text>
          </g>
        ))}
        {monthTicks.filter((_, k) => k % monthStep === 0).map(({ i, ymd }) => (
          <text key={ymd} x={x(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--color-ink-soft)">
            {fmtDay(ymd).split(" ")[1]?.replace(".", "").toUpperCase()}
          </text>
        ))}
        {SERIES.map((s) => (
          <polyline
            key={s.key}
            points={line(s.key)}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeDasharray={s.dash}
            strokeLinejoin="round"
          />
        ))}
        {/* Étiquettes directes en bout de courbe */}
        {SERIES.map((s) => (
          <text key={s.key} x={W - PAD.right + 6} y={y(last[s.key]) + 4} fontSize="12" fill="var(--color-ink)">
            {Math.round(last[s.key])}
          </text>
        ))}
        {h && hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--color-ink-soft)" strokeWidth={1} />
            {SERIES.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(h[s.key])} r={4} fill={s.color} stroke="var(--color-panel)" strokeWidth={2} />
            ))}
          </g>
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={iw}
          height={ih}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {h && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 border border-line bg-night/95 px-3 py-2 text-sm"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            transform: hover > points.length / 2 ? "translateX(calc(-100% - 10px))" : "translateX(10px)",
          }}
        >
          <div className="mb-1 font-bold">{fmtDay(h.ymd)}</div>
          {SERIES.map((s) => (
            <div key={s.key} className="flex items-center gap-2 whitespace-nowrap">
              <span className="inline-block h-[3px] w-3" style={{ background: s.color }} />
              {s.label} <span className="ml-auto pl-3 font-bold">{h[s.key]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
