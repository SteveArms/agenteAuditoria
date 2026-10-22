import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom no implementa el desplazamiento; los componentes lo usan para llevar contenido a la vista.
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => cleanup());
