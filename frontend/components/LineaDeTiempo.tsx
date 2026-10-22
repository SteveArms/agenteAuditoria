import type { CasePackage } from "@/lib/api";

export function LineaDeTiempo({ events }: { events: CasePackage["audit_trail"] }) {
  return (
    <ol className="timeline" aria-label="Rastro de auditoría">
      {events.map((event) => (
        <li key={event.sequence}>
          <strong>{event.sequence}. {event.state}</strong>
          <div className="small muted">{event.description}</div>
        </li>
      ))}
    </ol>
  );
}
