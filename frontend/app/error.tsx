"use client";

import Link from "next/link";

import { Notice } from "@/components/Notice";

// Límite de error de las pantallas: un fallo al dibujar no deja la página en blanco.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="stack" data-testid="error-pantalla">
      <h1>Algo salió mal</h1>
      <Notice kind="error">
        No se pudo mostrar esta pantalla{error.digest ? ` (referencia ${error.digest})` : ""}. Los datos del expediente no se han modificado.
      </Notice>
      <div className="row">
        <button type="button" className="primary" onClick={reset}>Reintentar</button>
        <Link href="/">Volver al inicio</Link>
      </div>
    </div>
  );
}
