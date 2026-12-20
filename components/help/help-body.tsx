import type { ReactNode } from 'react';
import type { Section } from '@/lib/help-content';

/**
 * Renders a help document body. Bodies are plain text with light structure, added for the
 * Ambassador Terms & Rules and unused by the older documents (their single-paragraph bodies
 * render exactly as before):
 *   - blank lines separate paragraphs
 *   - consecutive lines starting with "- " render as a bullet list
 *   - consecutive lines starting with "1. ", "2. ", ... render as a numbered list
 *   - a line "[[table]]" renders the section's table at that point
 *   - **bold** spans render as strong text
 */
function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-fg">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

const P_CLASS = 'max-w-[68ch] text-[15px] leading-[1.65] text-fg-2 [text-wrap:pretty]';

export function HelpBody({ body, table }: { body: string; table?: Section['table'] }) {
  const blocks: ReactNode[] = [];
  const chunks = body.split(/\n\s*\n/);

  chunks.forEach((chunk, ci) => {
    const lines = chunk.split('\n').filter((l) => l.trim().length > 0);
    if (lines.length === 0) return;
    const key = `c${ci}`;

    if (lines.length === 1 && lines[0].trim() === '[[table]]' && table) {
      blocks.push(
        <div key={key} className="max-w-[68ch] overflow-x-auto">
          <table className="w-full border-collapse text-[14px]">
            <thead>
              <tr>
                {table.head.map((h) => (
                  <th key={h} className="border border-line-1 px-3 py-2 text-left font-semibold text-fg">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ri2) => (
                    <td key={ri2} className="border border-line-1 px-3 py-2 text-fg-2">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      return;
    }

    if (lines.every((l) => l.startsWith('- '))) {
      blocks.push(
        <ul key={key} className="flex max-w-[68ch] list-disc flex-col gap-1.5 pl-5 text-[15px] leading-[1.65] text-fg-2">
          {lines.map((l, li) => (
            <li key={li} className="[text-wrap:pretty]">
              {renderInline(l.slice(2))}
            </li>
          ))}
        </ul>,
      );
      return;
    }

    if (lines.every((l) => /^\d+\.\s/.test(l))) {
      blocks.push(
        <ol key={key} className="flex max-w-[68ch] list-decimal flex-col gap-1.5 pl-5 text-[15px] leading-[1.65] text-fg-2">
          {lines.map((l, li) => (
            <li key={li} className="[text-wrap:pretty]">
              {renderInline(l.replace(/^\d+\.\s/, ''))}
            </li>
          ))}
        </ol>,
      );
      return;
    }

    blocks.push(
      <p key={key} className={P_CLASS}>
        {renderInline(lines.join(' '))}
      </p>,
    );
  });

  return <>{blocks}</>;
}
