import React from 'react';

interface AiFormattedTextProps {
  text: string;
  inverted?: boolean;
  className?: string;
}

/**
 * Strips raw Markdown syntax (#, **, *, `) into clean plain Khmer text
 * for copy/clipboard, TTS, or editable textareas.
 */
export function cleanMarkdownSymbols(raw: string): string {
  if (!raw) return '';
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/^([-*_])\1{2,}$/.test(trimmed)) return '';
      // Heading lines: remove leading ###
      let cleaned = line.replace(/^\s*#{1,6}\s+/, '');
      // Bullet lines: replace leading "* ", "- ", "+ " with clean space indentation
      cleaned = cleaned.replace(/^(\s*)[*+-]\s+/, '$1   ');
      // Remove bold/italic/code wrappers
      cleaned = cleaned.replace(/\*\*([^*]+)\*\*/g, '$1');
      cleaned = cleaned.replace(/__([^_]+)__/g, '$1');
      cleaned = cleaned.replace(/(^|\s)\*([^*\n]+)\*(\s|$|[.,៖។!?])/g, '$1$2$3');
      cleaned = cleaned.replace(/`([^`]+)`/g, '$1');
      // Remove any stray double-asterisks or leading #
      cleaned = cleaned.replace(/\*\*/g, '').replace(/(^|\s)#{1,6}(\s|$)/g, '$1$2');
      return cleaned;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function renderInlineSegments(text: string, inverted: boolean): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match **bold**, __bold__, `code`, or single *italic*
  const tokenRegex = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index).replace(/\*\*/g, '');
      if (plain) nodes.push(plain);
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong
          key={`b-${keyIdx++}`}
          className={inverted ? 'font-bold text-white' : 'font-bold text-slate-950'}
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('__') && token.endsWith('__')) {
      nodes.push(
        <strong
          key={`u-${keyIdx++}`}
          className={inverted ? 'font-bold text-white' : 'font-bold text-slate-950'}
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`c-${keyIdx++}`}
          className={
            inverted
              ? 'px-1.5 py-0.5 rounded bg-white/15 font-mono text-[11px] text-amber-200'
              : 'px-1.5 py-0.5 rounded bg-slate-200/70 font-mono text-[11px] text-blue-950'
          }
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <span
          key={`i-${keyIdx++}`}
          className={inverted ? 'font-semibold text-amber-200' : 'font-semibold text-slate-900'}
        >
          {token.slice(1, -1)}
        </span>
      );
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex).replace(/\*\*/g, '');
    if (tail) nodes.push(tail);
  }

  return nodes.length > 0 ? nodes : [text.replace(/\*\*/g, '')];
}

export const AiFormattedText: React.FC<AiFormattedTextProps> = ({
  text,
  inverted = false,
  className = '',
}) => {
  if (!text) return null;

  const lines = text.split(/\r?\n/);

  return (
    <div className={`space-y-1.5 leading-[1.85] break-words ${className}`}>
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();

        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }

        // Horizontal rule
        if (/^([-*_])\1{2,}$/.test(trimmed)) {
          return (
            <hr
              key={idx}
              className={inverted ? 'border-blue-800 my-2' : 'border-slate-200 my-2.5'}
            />
          );
        }

        // Markdown Heading (#, ##, ###, ...) -> Clean styled heading with NO "#" symbols
        const headingMatch = trimmed.match(/^(#{1,6})\s*(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const cleanHeading = headingMatch[2].replace(/\*\*/g, '').replace(/#+$/g, '').trim();
          return (
            <div
              key={idx}
              className={`${
                idx > 0 ? 'mt-3.5 pt-1' : ''
              } ${
                level <= 2
                  ? 'text-[13px] sm:text-sm font-bold pb-1 border-b'
                  : 'text-xs sm:text-[13px] font-bold pb-0.5'
              } ${
                inverted
                  ? 'text-amber-300 border-blue-800'
                  : 'text-blue-950 border-slate-200/80'
              }`}
            >
              {cleanHeading}
            </div>
          );
        }

        // Nested bullet lines (2+ spaces before *, -, +, •) -> Clean deep space indentation (NO "*" symbol)
        const nestedBulletMatch = rawLine.match(/^\s{2,}(?:[*+-]|•)\s+(.+)$/);
        if (nestedBulletMatch) {
          return (
            <div key={idx} className="pl-7 py-0.5">
              {renderInlineSegments(nestedBulletMatch[1], inverted)}
            </div>
          );
        }

        // Top-level bullet lines (* , - , + , • ) -> Clean space indentation (NO "*" symbol)
        const bulletMatch = rawLine.match(/^\s*(?:[*+-]|•)\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div
              key={idx}
              className={`pl-4 py-0.5 rounded-lg ${
                inverted ? '' : 'bg-white/60 px-3 py-1 border border-slate-100'
              }`}
            >
              {renderInlineSegments(bulletMatch[1], inverted)}
            </div>
          );
        }

        // Numbered list items (1. , ១. , ១) )
        const numberedMatch = trimmed.match(/^([0-9១-៩០]+[.)])\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1 py-0.5">
              <span
                className={`font-bold shrink-0 tabular-nums ${
                  inverted ? 'text-amber-300' : 'text-blue-950'
                }`}
              >
                {numberedMatch[1]}
              </span>
              <div className="flex-1 min-w-0">
                {renderInlineSegments(numberedMatch[2], inverted)}
              </div>
            </div>
          );
        }

        // Standard paragraph line (strip any accidental stray leading *)
        const cleanedLine = trimmed.replace(/^\*+\s*/, '');
        return (
          <p key={idx} className="py-0.5">
            {renderInlineSegments(cleanedLine, inverted)}
          </p>
        );
      })}
    </div>
  );
};
