import React from 'react';

export interface MathTextSegment {
  type: 'text' | 'math';
  value: string;
}

const MATH_CORE_RE =
  /(?:\(\s*)?[۰-۹0-9□][۰-۹0-9٬,٫.\s□؟+\-−×÷=<>()/]*[۰-۹0-9□؟)]/g;

const HAS_OPERATOR_OR_BLANK_RE = /[+\-−×÷=<>/□]/;
const HAS_DIGIT_OR_BLANK_RE = /[۰-۹0-9□]/;

/**
 * Splits a mixed Persian/math string into plain RTL text segments and
 * inline LTR-isolated math expression segments so equations, fractions, and blanks
 * (e.g. "۲□۴۵ + ۱۳۲۸ = ۳۸۷۳", "□ × ۸ = ۷۲", "۲/۵ = ؟/۱۰") never reverse in RTL.
 */
export function splitMathSegments(text: string): MathTextSegment[] {
  if (!text) return [];

  const segments: MathTextSegment[] = [];
  let lastIndex = 0;

  MATH_CORE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MATH_CORE_RE.exec(text)) !== null) {
    let raw = match[0];
    let start = match.index;
    let end = start + raw.length;

    // Trim trailing whitespace or sentence punctuation mistakenly captured at edges
    const leadingSpaces = raw.length - raw.trimStart().length;
    start += leadingSpaces;
    raw = raw.trimStart();

    const trailingTrimMatch = raw.match(/[\s.،؛:!؟]+$/);
    if (trailingTrimMatch && !raw.endsWith('؟/۱۰') && !/[/=+\-−×÷<>]\s*؟$/.test(raw)) {
      const stripLen = trailingTrimMatch[0].length;
      // Preserve trailing '?' ONLY when immediately after an operator like "۳ × ۴ = ؟" or "؟/۱۰"
      if (/[=+\-−×÷<>]\s*؟$/.test(raw)) {
        const afterQ = raw.match(/[\s.،؛:!]+$/);
        if (afterQ) {
          end -= afterQ[0].length;
          raw = raw.slice(0, raw.length - afterQ[0].length);
        }
      } else {
        end -= stripLen;
        raw = raw.slice(0, raw.length - stripLen);
      }
    }

    // Balance unmatched outer parentheses around math segment
    const openCount = (raw.match(/\(/g) || []).length;
    const closeCount = (raw.match(/\)/g) || []).length;
    if (closeCount > openCount && raw.endsWith(')')) {
      raw = raw.slice(0, -1);
      end -= 1;
    } else if (openCount > closeCount && raw.startsWith('(')) {
      raw = raw.slice(1);
      start += 1;
    }

    if (
      raw.length >= 2 &&
      HAS_OPERATOR_OR_BLANK_RE.test(raw) &&
      HAS_DIGIT_OR_BLANK_RE.test(raw)
    ) {
      if (start > lastIndex) {
        segments.push({ type: 'text', value: text.slice(lastIndex, start) });
      }
      segments.push({ type: 'math', value: raw });
      lastIndex = end;
    }
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: text }];
}

interface MathTextProps {
  text: string;
  className?: string;
}

export const MathText: React.FC<MathTextProps> = ({ text, className }) => {
  const segments = splitMathSegments(text);
  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.type === 'math' ? (
          <span
            key={idx}
            dir="ltr"
            className="inline-block [unicode-bidi:isolate] mx-0.5 tabular-nums font-bold"
          >
            {seg.value}
          </span>
        ) : (
          <React.Fragment key={idx}>{seg.value}</React.Fragment>
        )
      )}
    </span>
  );
};
