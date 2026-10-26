import type { RagChunk } from "@/lib/api";
import { parseExcerpt } from "@/lib/excerpt";

import { BlockView } from "./FuentesCitadas";

interface Props {
  chunks: RagChunk[];
  method?: string | null;
  fallbackReason?: string | null;
  /** Solo sección y fragmento: sin método, archivo de origen ni puntaje. */
  clean?: boolean;
}

export function FuentesRag({ chunks, method, fallbackReason, clean = false }: Props) {
  return (
    <div className="stack" data-testid="fuentes-rag">
      {method && !clean && <p className="small muted">Método: {method}</p>}
      {fallbackReason && <p className="notice warn small">RAG en modo BM25: {fallbackReason}</p>}
      {chunks.length === 0 ? <p className="muted">Sin fragmentos recuperados.</p> : clean ? (
        <ul className="sources">
          {chunks.map((chunk) => (
            <li key={chunk.chunk_id}>
              <p className="source-title">{chunk.section}</p>
              <div className="source-excerpt">
                {parseExcerpt(chunk.excerpt).map((block, index) => <BlockView key={index} block={block} />)}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul>
          {chunks.map((chunk) => (
            <li key={chunk.chunk_id}>
              <strong>[{chunk.chunk_id}]</strong> {chunk.section} <span className="muted small">· {chunk.source} · puntaje {chunk.score}{chunk.relevance ? ` · relevancia ${chunk.relevance}` : ""}</span>
              <div className="small">{chunk.excerpt}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
