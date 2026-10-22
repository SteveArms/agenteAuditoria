import type { RagChunk } from "@/lib/api";
import { EXCERPT_LIMIT, parseExcerpt, relevance, splitAnswer, type Block } from "@/lib/excerpt";

import { Markdown } from "./Markdown";

export function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "text":
      return <Markdown text={block.text} bare />;
    case "list": {
      const items = block.items.map((item) => <li key={item}><Markdown text={item} bare /></li>);
      return block.ordered ? <ol className="source-list">{items}</ol> : <ul className="source-list">{items}</ul>;
    }
    case "table":
      return (
        <div className="source-table" role="region" aria-label="Tabla de la fuente" tabIndex={0}>
          <table>
            <thead><tr>{block.header.map((cell, index) => <th key={index} scope="col"><Markdown text={cell} bare /></th>)}</tr></thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>{row.map((cell, index) => <td key={index}><Markdown text={cell} bare /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "code":
      return <pre className="source-code"><code>{block.code}</code></pre>;
  }
}

/** Texto de la respuesta: Markdown normal y, con el mismo formato que las fuentes, los fragmentos aplanados. */
export function RespuestaFormateada({ text }: { text: string }) {
  return (
    <div className="markdown answer">
      {splitAnswer(text).map((part, index) => part.kind === "markdown"
        ? <Markdown key={index} text={part.text} bare />
        : <div key={index} className="answer-blocks">{part.blocks.map((block, blockIndex) => <BlockView key={blockIndex} block={block} />)}</div>)}
    </div>
  );
}

/** Fuentes citadas en una respuesta del asistente, como tarjetas plegables numeradas. */
export function FuentesCitadas({ chunks, anchor }: { chunks: RagChunk[]; anchor: (index: number) => string }) {
  const best = Math.max(...chunks.map((chunk) => chunk.score));
  return (
    <ol className="source-cards" data-testid="fuentes-rag">
      {chunks.map((chunk, index) => {
        const level = relevance(chunk.score, best, chunk.rank);
        return (
          <li key={chunk.chunk_id}>
            <details className="source-card" id={anchor(index)}>
              <summary>
                <span className="source-number" aria-hidden="true">{index + 1}</span>
                <span className="source-heading">
                  <span className="source-name">{chunk.section}</span>
                  <span className="source-file">{chunk.source}</span>
                </span>
                <span className={`relevance level-${level.level}`}>
                  <span className="relevance-bars" aria-hidden="true"><i /><i /><i /></span>
                  Relevancia {level.label.toLowerCase()}
                </span>
              </summary>
              <div className="source-body">
                {parseExcerpt(chunk.excerpt).map((block, blockIndex) => <BlockView key={blockIndex} block={block} />)}
                {chunk.excerpt.length >= EXCERPT_LIMIT && <p className="small muted source-cut">Fragmento recortado.</p>}
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
