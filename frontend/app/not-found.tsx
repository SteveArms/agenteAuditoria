import Link from "next/link";

export default function NotFound() {
  return (
    <div className="stack" data-testid="no-encontrada">
      <h1>Página no encontrada</h1>
      <p className="lead">La dirección no corresponde a ninguna pantalla del agente.</p>
      <div className="row">
        <Link href="/">Volver al inicio</Link>
        <Link href="/casos">Ver expedientes</Link>
      </div>
    </div>
  );
}
