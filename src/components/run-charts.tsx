"use client";

import { useState } from "react";
import { useWidth } from "./use-width";

const H = 120;
const PAD = { top: 8, right: 10, bottom: 18, left: 40 };
const IH = H - PAD.top - PAD.bottom;

const fmtPace = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const fmtKm = (m: number) => (m / 1000).toFixed(2).replace(".", ",");

type Props = {
  /** Distance cumulée (m) de chaque point. */
  d: number[];
  /** Allure lissée (s/km), null = arrêt. */
  pace: (number | null)[];
  hr: (number | null)[];
};

/**
 * Allure et FC en deux graphiques empilés (une échelle chacun) qui partagent l'axe des distances
 * et le même réticule au survol.
 */
export function RunCharts({ d, pace, hr }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [box, W] = useWidth<HTMLDivElement>(480);
  const IW = W - PAD.left - PAD.right;
  const total = d[d.length - 1] || 1;
  const x = (m: number) => PAD.left + (m / total) * IW;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const m = ((e.clientX - rect.left) / rect.width) * total;
    let best = 0;
    for (let i = 1; i < d.length; i++) if (Math.abs(d[i] - m) < Math.abs(d[best] - m)) best = i;
    setHover(best);
  };

  const kmTicks: number[] = [];
  const stepKm = total > 15000 ? 5 : total > 6000 ? 2 : 1;
  for (let k = stepKm; k * 1000 < total; k += stepKm) kmTicks.push(k);

  const panels = [
    { key: "pace", label: "Allure (min/km)", color: "var(--color-cyan)", values: pace, invert: true, fmt: fmtPace },
    { key: "hr", label: "FC (bpm)", color: "var(--color-pink)", values: hr, invert: false, fmt: (v: number) => String(Math.round(v)) },
  ] as const;

  return (
    <div ref={box} className="flex flex-col gap-3">
      {panels.map((p) => {
        const vals = p.values.filter((v): v is number => v !== null);
        if (vals.length < 2) {
          return (
            <p key={p.key} className="text-sm text-ink-soft">
              {p.label} : pas de données.
            </p>
          );
        }
        const lo = Math.min(...vals);
        const hi = Math.max(...vals);
        const pad = (hi - lo) * 0.1 || 1;
        const [min, max] = [lo - pad, hi + pad];
        // Allure : plus rapide (valeur plus petite) en haut.
        const y = (v: number) => PAD.top + (p.invert ? (v - min) / (max - min) : 1 - (v - min) / (max - min)) * IH;
        const segments: string[] = [];
        let cur = "";
        p.values.forEach((v, i) => {
          if (v === null) {
            if (cur) segments.push(cur);
            cur = "";
          } else cur += `${cur ? " L" : "M"}${x(d[i]).toFixed(1)},${y(v).toFixed(1)}`;
        });
        if (cur) segments.push(cur);
        const ticks = [lo, (lo + hi) / 2, hi];
        const hv = hover !== null ? p.values[hover] : null;

        return (
          <figure key={p.key} className="relative">
            <figcaption className="mb-1 flex items-center gap-2 text-sm">
              <span aria-hidden="true" className="inline-block h-[3px] w-3.5" style={{ background: p.color }} />
              {p.label}
            </figcaption>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="block w-full"
              height={H}
              role="img"
              aria-label={`${p.label} : de ${p.fmt(p.invert ? hi : lo)} à ${p.fmt(p.invert ? lo : hi)}`}
            >
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeDasharray="2 4" strokeOpacity={0.6} />
                  <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--color-ink-soft)">
                    {p.fmt(t)}
                  </text>
                </g>
              ))}
              {kmTicks.map((k) => (
                <text key={k} x={x(k * 1000)} y={H - 4} textAnchor="middle" fontSize="12" fill="var(--color-ink-soft)">
                  {k} km
                </text>
              ))}
              {segments.map((s, i) => (
                <path key={i} d={s} fill="none" stroke={p.color} strokeWidth={2} strokeLinejoin="round" />
              ))}
              {hover !== null && (
                <g pointerEvents="none">
                  <line x1={x(d[hover])} x2={x(d[hover])} y1={PAD.top} y2={PAD.top + IH} stroke="var(--color-ink-soft)" />
                  {hv !== null && <circle cx={x(d[hover])} cy={y(hv)} r={4} fill={p.color} stroke="var(--color-panel)" strokeWidth={2} />}
                </g>
              )}
              <rect x={PAD.left} y={PAD.top} width={IW} height={IH} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
            </svg>
            {hover !== null && (
              <div
                className="pointer-events-none absolute top-6 border border-line bg-night/95 px-2.5 py-1 text-sm whitespace-nowrap"
                style={{
                  left: `${(x(d[hover]) / W) * 100}%`,
                  transform: d[hover] > total / 2 ? "translateX(calc(-100% - 8px))" : "translateX(8px)",
                }}
              >
                <span className="text-ink-soft">{fmtKm(d[hover])} km · </span>
                <strong>{hv !== null ? `${p.fmt(hv)}${p.key === "pace" ? " /km" : " bpm"}` : "—"}</strong>
              </div>
            )}
          </figure>
        );
      })}
    </div>
  );
}
