import type { MouseEvent, ReactNode } from "react";
import ReactMarkdown from "react-markdown";

// Cita interna (#…): abre la tarjeta de la fuente, la desplaza a la vista y le da el foco.
function openCitation(event: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  if (target instanceof HTMLDetailsElement) target.open = true;
  target.scrollIntoView({ block: "nearest" });
  target.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
}

function Link({ href, children }: { href?: string; children?: ReactNode }) {
  if (href?.startsWith("#")) {
    const id = href.slice(1);
    return (
      <a href={href} className="cite" aria-label={`Fuente ${String(children)}`} onClick={(event) => openCitation(event, id)}>
        {children}
      </a>
    );
  }
  return <a href={href} rel="noopener noreferrer nofollow" target="_blank">{children}</a>;
}

// Markdown sin HTML crudo (skipHtml) y sin imágenes: un borrador nunca carga recursos externos.
export function Markdown({ text, bare = false }: { text: string; bare?: boolean }) {
  return (
    <div className={bare ? "markdown-bare" : "markdown"}>
      <ReactMarkdown
        skipHtml
        disallowedElements={["img"]}
        unwrapDisallowed
        components={{
          a: ({ href, children }) => <Link href={href}>{children}</Link>,
          // La página ya tiene su <h1>: el título del documento (# …) baja a <h2> para no duplicarlo.
          h1: ({ children }) => <h2>{children}</h2>,
          // La sección que redacta el asistente se distingue del resto del borrador.
          h2: ({ children }) => <h2 className={String(children).startsWith("Carta al titular") ? "letter-heading" : undefined}>{children}</h2>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
