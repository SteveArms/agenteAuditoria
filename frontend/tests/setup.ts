import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom no implementa el desplazamiento; los componentes lo usan para llevar contenido a la vista.
Element.prototype.scrollIntoView = () => undefined;

// Las fechas de la interfaz dependen de la zona del navegador; las pruebas fijan la de Perú.
process.env.TZ = "America/Lima";

afterEach(() => cleanup());
