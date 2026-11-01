import { mailStateLabel } from "@/lib/labels";

// El color acompaña a la etiqueta; nunca es la única señal del estado.
const TONES: Record<string, string> = {
  recibido: "neutral",
  en_analisis: "",
  triaje: "warn",
  registrado: "ok",
  asociado: "ok",
  descartado: "neutral",
};

export function EstadoCorreo({ status }: { status: string }) {
  return (
    <span className={`badge ${TONES[status] ?? "neutral"}`} data-testid="estado-correo" data-status={status}>
      {mailStateLabel(status)}
    </span>
  );
}
