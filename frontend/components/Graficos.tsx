// Gráficos de una sola serie (un color, el acento): barras ordenadas y columnas por semana.
// Cada gráfico tiene su tabla equivalente; el tooltip solo amplía lo que ya se lee.
import { useId } from "react";

export interface Datum {
  label: string;
  count: number;
}

const format = new Intl.NumberFormat("es");

function DataTable({ caption, data, unit }: { caption: string; data: Datum[]; unit: string }) {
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

/** Barras horizontales ordenadas de mayor a menor, con el valor en la punta. */
export function BarList({ title, data, unit = "Cantidad", empty = "Sin datos todavía." }:
  { title: string; data: Datum[]; unit?: string; empty?: string }) {
  const id = useId();
  const rows = [...data].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const max = Math.max(1, ...rows.map((item) => item.count));
  return (
    <section className="card stack chart" aria-labelledby={`${id}-titulo`}>
      <h3 id={`${id}-titulo`}>{title}</h3>
      {rows.length === 0 ? <p className="muted small">{empty}</p> : (
        <>
          <ul className="bar-list" aria-label={title}>
            {rows.map((item) => (
              <li key={item.label} className="bar-row">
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
    </section>
  );
}

/** Columnas en orden temporal; se rotulan la mayor y la última, el resto en el tooltip y la tabla. */
export function Columns({ title, data, unit = "Cantidad", empty = "Sin datos todavía." }:
  { title: string; data: Datum[]; unit?: string; empty?: string }) {
  const id = useId();
  const max = Math.max(1, ...data.map((item) => item.count));
  const peak = data.findIndex((item) => item.count === max);
  return (
    <section className="card stack chart" aria-labelledby={`${id}-titulo`}>
      <h3 id={`${id}-titulo`}>{title}</h3>
      {data.length === 0 ? <p className="muted small">{empty}</p> : (
        <>
          <div className="columns" role="list" aria-label={title}>
            {data.map((item, index) => {
              const labelled = index === peak || index === data.length - 1;
              return (
                <div key={item.label} className="column" role="listitem" tabIndex={0}
                     aria-label={`${item.label}: ${format.format(item.count)}`}>
                  <span className="column-value" aria-hidden="true">{labelled ? format.format(item.count) : ""}</span>
                  <span className="column-bar" aria-hidden="true" style={{ height: `${(item.count / max) * 100}%` }} />
                  <span className="column-label" aria-hidden="true">{item.label}</span>
                  <span className="chart-tip" role="tooltip">{item.label}: {format.format(item.count)}</span>
                </div>
              );
            })}
          </div>
          <DataTable caption={title} data={data} unit={unit} />
        </>
      )}
    </section>
  );
}
