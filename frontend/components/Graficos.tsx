"use client";

// Gráficos del panel según la skill dataviz: cifras, medidor, tendencia con cursor, barras segmentadas y ranking.
// Todo gráfico tiene su tabla equivalente; el tooltip amplía, nunca es la única vía al valor.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

export interface Datum {
  label: string;
  count: number;
}

export interface Part extends Datum {
  /** Rol de color de la paleta (`--viz-*` en globals.css). */
  tone: string;
}

const format = new Intl.NumberFormat("es");
const percent = new Intl.NumberFormat("es", { style: "percent", maximumFractionDigits: 0 });

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

export function DataTable({ caption, data, unit }: { caption: string; data: Datum[]; unit: string }) {
  return (
    <details className="chart-table">
      <summary>Ver como tabla</summary>
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">Categoría</th><th scope="col" className="num">{unit}</th></tr></thead>
        <tbody>{data.map((item) => <tr key={item.label}><td>{item.label}</td><td className="num">{format.format(item.count)}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const id = useId();
  return (
    <figure className="card stack chart" aria-labelledby={`${id}-titulo`}>
      <figcaption>
        <h3 id={`${id}-titulo`}>{title}</h3>
        {subtitle && <p className="small muted chart-subtitle">{subtitle}</p>}
      </figcaption>
      {children}
    </figure>
  );
}

/** La cifra que lidera el panel, con un medidor de la misma rampa. */
export function HeroMeter({ label, value, detail }: { label: string; value: number | null; detail: string }) {
  return (
    <div className="card hero" data-testid="cifra-principal">
      <p className="hero-label">{label}</p>
      <p className="hero-value">{value == null ? "—" : `${format.format(value)} %`}</p>
      <div className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? 0}>
        <span className="meter-fill" style={{ width: `${value ?? 0}%` }} />
      </div>
      <p className="small muted">{detail}</p>
    </div>
  );
}

/** Tendencia mínima para una tarjeta: el periodo actual en el acento, el resto en gris. */
export function Sparkline({ data, label }: { data: number[]; label: string }) {
  if (data.length < 2) return null;
  const width = 120;
  const height = 32;
  const max = Math.max(1, ...data);
  const x = (index: number) => (index / (data.length - 1)) * (width - 8) + 4;
  const y = (value: number) => height - 4 - (value / max) * (height - 8);
  const points = data.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const last = data.length - 1;
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label}>
      <polyline points={points} fill="none" />
      <circle cx={x(last)} cy={y(data[last] ?? 0)} r={4} />
    </svg>
  );
}

export function StatTile({ label, value, hint, trend }: { label: string; value: ReactNode; hint?: string; trend?: ReactNode }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
      {trend}
      {hint && <p className="small muted stat-hint">{hint}</p>}
    </div>
  );
}

function niceMax(value: number): number {
  if (value <= 5) return 5;
  const step = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / step) * step;
}

/** Línea con área suave para una serie temporal; el cursor busca la semana más cercana (ratón o flechas). */
export function TrendChart({ title, subtitle, data, unit }: { title: string; subtitle?: string; data: Datum[]; unit: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number>();
  const height = 220;
  const pad = { top: 16, right: 40, bottom: 28, left: 36 };
  const max = niceMax(Math.max(0, ...data.map((item) => item.count)));
  const plotWidth = Math.max(0, width - pad.left - pad.right);
  const plotHeight = height - pad.top - pad.bottom;
  const x = (index: number) => pad.left + (data.length > 1 ? (index / (data.length - 1)) * plotWidth : plotWidth / 2);
  const y = (value: number) => pad.top + plotHeight - (value / max) * plotHeight;
  const line = data.map((item, index) => `${index ? "L" : "M"}${x(index)},${y(item.count)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const last = data.length - 1;
  const current = active === undefined ? undefined : data[active];

  function pick(event: PointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / Math.max(1, box.width);
    setActive(Math.min(last, Math.max(0, Math.round(ratio * last))));
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const start = active ?? last;
    setActive(Math.min(last, Math.max(0, start + (event.key === "ArrowRight" ? 1 : -1))));
  }

  return (
    <ChartCard title={title} subtitle={subtitle}>
      {data.length === 0 ? <p className="muted small">Sin datos todavía.</p> : (
        <>
          <div ref={ref} className="trend" tabIndex={0} role="group" onKeyDown={keys} onBlur={() => setActive(undefined)}
               aria-label={`${title}. Usa las flechas para recorrer las semanas.`}>
            {width > 0 && (
              <svg width={width} height={height} aria-hidden="true">
                {[0, max / 2, max].map((tick) => (
                  <g key={tick}>
                    <line className="gridline" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
                    <text className="tick" x={pad.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle">{format.format(tick)}</text>
                  </g>
                ))}
                <path className="trend-area" d={area} />
                <path className="trend-line" d={line} />
                {data.map((item, index) => (
                  <text key={item.label} className="tick" x={x(index)} y={height - 8} textAnchor="middle">{item.label.slice(5)}</text>
                ))}
                <circle className="trend-dot" cx={x(last)} cy={y(data[last]?.count ?? 0)} r={4} />
                <text className="trend-end" x={x(last) + 8} y={y(data[last]?.count ?? 0)} dominantBaseline="middle">
                  {format.format(data[last]?.count ?? 0)}
                </text>
                {current && active !== undefined && (
                  <g>
                    <line className="crosshair" x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + plotHeight} />
                    <circle className="trend-dot" cx={x(active)} cy={y(current.count)} r={4} />
                  </g>
                )}
                <rect className="hit" x={pad.left} y={pad.top} width={plotWidth} height={plotHeight}
                      onPointerMove={pick} onPointerLeave={() => setActive(undefined)} />
              </svg>
            )}
            {current && active !== undefined && (
              <div className="chart-tip visible" role="status" style={{ insetInlineStart: Math.min(Math.max(x(active) - 60, 0), width - 140) }}>
                <strong>{format.format(current.count)}</strong> <span className="muted">{unit.toLowerCase()} · {current.label}</span>
              </div>
            )}
          </div>
          <DataTable caption={title} data={data} unit={unit} />
        </>
      )}
    </ChartCard>
  );
}

/** Un todo partido en piezas (≤ 6): bloques con su cifra donde cabe, leyenda con los nombres y tooltip por bloque. */
export function SegmentedBar({ title, subtitle, parts, unit }: { title: string; subtitle?: string; parts: Part[]; unit: string }) {
  const [active, setActive] = useState<string>();
  const [ref, width] = useWidth<HTMLDivElement>();
  const total = parts.reduce((sum, part) => sum + part.count, 0);
  const shown = parts.filter((part) => part.count > 0);
  const hovered = shown.find((part) => part.label === active);
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {total === 0 ? <p className="muted small">Sin datos todavía.</p> : (
        <>
          <div ref={ref} className="segments" role="list" aria-label={title}>
            {shown.map((part) => {
              const share = part.count / total;
              const text = format.format(part.count);
              const fits = share * (width - 2 * (shown.length - 1)) >= text.length * 8 + 16;
              return (
                <span key={part.label} role="listitem" tabIndex={0} className={`segment tone-${part.tone}`}
                      style={{ flexGrow: part.count }} aria-label={`${part.label}: ${format.format(part.count)} (${percent.format(share)})`}
                      onPointerEnter={() => setActive(part.label)} onPointerLeave={() => setActive(undefined)}
                      onFocus={() => setActive(part.label)} onBlur={() => setActive(undefined)}>
                  {fits ? <span aria-hidden="true">{text}</span> : null}
                </span>
              );
            })}
          </div>
          <p className="small segment-readout" role="status">
            {hovered ? <><strong>{format.format(hovered.count)}</strong> {hovered.label.toLowerCase()} · {percent.format(hovered.count / total)}</> : " "}
          </p>
          <ul className="legend" aria-label={`Leyenda: ${title}`}>
            {parts.map((part) => <li key={part.label}><span className={`swatch tone-${part.tone}`} aria-hidden="true" />{part.label}</li>)}
          </ul>
          <DataTable caption={title} data={parts} unit={unit} />
        </>
      )}
    </ChartCard>
  );
}

/** Barras horizontales ordenadas de una serie, con el valor en la punta y tooltip por barra. */
export function BarList({ title, subtitle, data, unit = "Cantidad", empty = "Sin datos todavía." }:
  { title: string; subtitle?: string; data: Datum[]; unit?: string; empty?: string }) {
  const rows = [...data].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const max = Math.max(1, ...rows.map((item) => item.count));
  const total = rows.reduce((sum, item) => sum + item.count, 0);
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {rows.length === 0 ? <p className="muted small">{empty}</p> : (
        <>
          <ul className="bar-list" aria-label={title}>
            {rows.map((item) => (
              <li key={item.label} className="bar-row" title={`${item.label}: ${format.format(item.count)} (${percent.format(item.count / Math.max(1, total))})`}>
                <span className="bar-label">{item.label}</span>
                <span className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${(item.count / max) * 100}%` }} />
                </span>
                <span className="bar-value">{format.format(item.count)}</span>
              </li>
            ))}
          </ul>
          <DataTable caption={title} data={rows} unit={unit} />
        </>
      )}
    </ChartCard>
  );
}
