import type { ReactNode } from "react";

// Renders the approved copy's inline markup: [label](href) links and **bold**.
function renderInline(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      nodes.push(
        <a key={`${keyBase}-${i++}`} href={match[2]}>
          {match[1]}
        </a>
      );
    } else {
      nodes.push(<strong key={`${keyBase}-${i++}`}>{match[3]}</strong>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function renderCopy(text: string, keyBase = "copy"): ReactNode[] {
  return text.split("\n\n").map((para, pi) => (
    <p key={`${keyBase}-p${pi}`}>{renderInline(para, `${keyBase}-p${pi}`)}</p>
  ));
}

export function renderCopyInline(text: string, keyBase = "copy"): ReactNode {
  return <>{renderInline(text, keyBase)}</>;
}
