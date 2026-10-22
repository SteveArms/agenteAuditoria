import type { RagChunk } from "@/lib/api";

interface Props {
  chunks: RagChunk[];
  method?: string | null;
  fallbackReason?: string | null;
}

export function FuentesRag({ chunks, method, fallbackReason }: Props) {
  return (
    <div className="stack" data-testid="fuentes-rag">
      {method && <p className="small muted">Método: {method}</p>}
      {fallbackReason && <p className="notice warn small">RAG en modo BM25: {fallbackReason}</p>}
      {chunks.length === 0 ? <p className="muted">Sin fragmentos recuperados.</p> : (
        <ul>
          {chunks.map((chunk) => (
            <li key={chunk.chunk_id}>
              <strong>[{chunk.chunk_id}]</strong> {chunk.section} <span className="muted small">· {chunk.source} · puntaje {chunk.score}</span>
              <div className="small">{chunk.excerpt}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
