"use client";
import { useState } from "react";
import { fmtDA } from "@/lib/mock";

const MIST = "#E3EBEA";
const MUTED = "#8892A0";
const JADE = "#2D9D78";

function useHover() {
  const [i, setI] = useState(null);
  return [i, setI];
}

// Vertical bars for a single magnitude series (e.g. orders/day). One hue by design.
export function BarChart({ data, unit = "", height = 180 }) {
  const [hover, setHover] = useHover();
  if (!data.length) return <Empty />;
  const max = Math.max(...data.map((d) => d.value), 1);
  const W = Math.max(data.length * 34, 220);
  const padB = 22, padT = 10;
  const plot = height - padB - padT;
  const bw = Math.min(26, (W / data.length) * 0.6);
  const step = W / data.length;
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" height={height} role="img" preserveAspectRatio="none">
        {ticks.map((t) => {
          const y = padT + plot - (t / max) * plot;
          return (
            <g key={t}>
              <line x1="0" x2={W} y1={y} y2={y} stroke={MIST} strokeWidth="1" />
              <text x="2" y={y - 3} fontSize="9" fill={MUTED}>{t}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * plot;
          const x = i * step + (step - bw) / 2;
          const y = padT + plot - h;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={i * step} y={padT} width={step} height={plot} fill="transparent" />
              <rect x={x} y={y} width={bw} height={Math.max(h, 1)} rx="3"
                    fill={JADE} opacity={hover === null || hover === i ? 1 : 0.45} />
              <text x={x + bw / 2} y={height - 7} fontSize="9" fill={MUTED} textAnchor="middle">{d.label}</text>
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <Tip x={((hover + 0.5) / data.length) * 100}>
          <b>{data[hover].full || data[hover].label}</b><br />
          {data[hover].value} {unit || "commande(s)"}
        </Tip>
      )}
    </div>
  );
}

// Horizontal magnitude bars with direct value labels (top products, wilayas).
export function HBars({ data, money = false, color = JADE }) {
  if (!data.length) return <Empty />;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="space-y-2.5">
      {data.map((d, i) => (
        <li key={i} className="grid grid-cols-[minmax(90px,34%)_1fr] items-center gap-3 text-sm">
          <span className="truncate text-slate2/80" title={d.label}>{d.label}</span>
          <span className="flex items-center gap-2">
            <span className="h-5 flex-1 overflow-hidden rounded-[4px] bg-mist/60">
              <span className="block h-full rounded-[4px]" style={{ width: (d.value / max) * 100 + "%", backgroundColor: d.color || color }} />
            </span>
            <span className="w-20 shrink-0 text-right font-medium tabular-nums text-ink">
              {money ? fmtDA(d.value) : d.value}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// Donut for status distribution — status colors + legend (identity never color-alone).
export function Donut({ data, centerLabel }) {
  const [hover, setHover] = useHover();
  if (!data.length) return <Empty />;
  const total = data.reduce((a, d) => a + d.value, 0);
  const R = 52, C = 2 * Math.PI * R, gap = 3;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <svg viewBox="0 0 140 140" width="150" height="150" className="shrink-0">
        <g transform="translate(70,70) rotate(-90)">
          <circle r={R} fill="none" stroke={MIST} strokeWidth="16" />
          {data.map((d, i) => {
            const frac = d.value / total;
            const len = Math.max(frac * C - gap, 0);
            const dash = `${len} ${C - len}`;
            const el = (
              <circle key={i} r={R} fill="none" stroke={d.color} strokeWidth={hover === i ? 20 : 16}
                      strokeDasharray={dash} strokeDashoffset={-offset}
                      onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                      style={{ transition: "stroke-width .1s" }} />
            );
            offset += frac * C;
            return el;
          })}
        </g>
        <text x="70" y="66" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0F3D3E">
          {hover === null ? total : data[hover].value}
        </text>
        <text x="70" y="82" textAnchor="middle" fontSize="9" fill={MUTED}>
          {hover === null ? centerLabel || "total" : data[hover].label}
        </text>
      </svg>
      <ul className="w-full space-y-1.5">
        {data.map((d, i) => (
          <li key={i} className="flex items-center gap-2 text-sm" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: d.color }} />
            <span className="flex-1 text-slate2/80">{d.label}</span>
            <span className="font-medium tabular-nums text-ink">{d.value}</span>
            <span className="w-10 text-right text-xs text-slate2/50">{Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Stacked horizontal bars: delivered / in-transit / lost per carrier + legend.
const CARRIER_SEG = [
  { key: "delivered", label: "Livrées", color: "#2D9D78" },
  { key: "transit", label: "En cours", color: "#2563A8" },
  { key: "lost", label: "Perdues", color: "#C0453B" },
];
export function CarrierBars({ data }) {
  if (!data.length) return <Empty />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4">
        {CARRIER_SEG.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5 text-xs text-slate2/70">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: s.color }} />{s.label}
          </span>
        ))}
      </div>
      <ul className="space-y-3">
        {data.map((c) => (
          <li key={c.carrier} className="text-sm">
            <div className="mb-1 flex justify-between">
              <span className="font-medium text-ink">{c.carrier}</span>
              <span className="text-xs text-slate2/50">{c.total} commande(s)</span>
            </div>
            <div className="flex h-5 gap-0.5 overflow-hidden rounded-[4px]">
              {CARRIER_SEG.map((s) =>
                c[s.key] > 0 ? (
                  <span key={s.key} title={`${s.label}: ${c[s.key]}`}
                        className="grid place-items-center text-[10px] font-medium text-white first:rounded-l-[4px] last:rounded-r-[4px]"
                        style={{ width: (c[s.key] / c.total) * 100 + "%", backgroundColor: s.color }}>
                    {c[s.key]}
                  </span>
                ) : null
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tip({ x, children }) {
  return (
    <div
      className="pointer-events-none absolute -top-1 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-card"
      style={{ left: `${x}%` }}
    >
      {children}
    </div>
  );
}

function Empty() {
  return <p className="py-8 text-center text-sm text-slate2/40">Pas encore de données pour cette période.</p>;
}
