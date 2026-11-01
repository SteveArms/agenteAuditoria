// Bloque de un fragmento normativo (texto, lista, tabla o código) con el formato de las fuentes.
import type { Block } from "@/lib/excerpt";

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
