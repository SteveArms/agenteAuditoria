// La API guarda y devuelve los instantes en UTC; aquí se convierten a la zona horaria del navegador
// (en Perú, UTC−5), de modo que la interfaz sirve igual si se usa desde otro país.
const LOCALE = "es";

/** "25/10/2026 22:01 (UTC−5)" para un instante ISO; `timeZone` solo se fija en pruebas. */
export function formatInstant(value: string | null | undefined, timeZone?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const options: Intl.DateTimeFormatOptions = {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone,
  };
  const text = new Intl.DateTimeFormat(LOCALE, options).format(date).replace(",", "");
  const zone = new Intl.DateTimeFormat("en", { timeZoneName: "shortOffset", timeZone }).formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value ?? "";
  const offset = zone.replace("GMT", "UTC").replace("-", "−");
  return `${text} (${offset === "UTC" ? "UTC±0" : offset})`;
}

/** Fecha AAAA-MM-DD que corresponde a un instante en la zona del navegador (o en `timeZone`). */
export function localDate(value: string | Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone })
    .formatToParts(typeof value === "string" ? new Date(value) : value);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}
