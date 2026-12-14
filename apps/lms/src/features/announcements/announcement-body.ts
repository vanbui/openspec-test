/**
 * Plan 16-13 (R10, UI16-21): the plain announcement body as text and safe web-link segments, rendered as React elements
 * (no HTML is ever injected). Bare http(s) URLs and explicit `[label](https://…)` links become links; every other
 * scheme (mailto, javascript, data, protocol-relative, relative) stays as readable text. Trailing sentence punctuation
 * stays outside a bare link. Line breaks are kept by the renderer's pre-wrap text.
 */
export type BodySegment = { kind: 'text'; text: string } | { kind: 'link'; text: string; href: string };

const MAX_URL = 2048;
// A labelled link `[label](url)` or a bare URL. Both are re-validated by safeHref before becoming a link.
const pattern = /\[([^\]\n]{1,500})\]\(([^)\s]{1,2048})\)|\bhttps?:\/\/[^\s<>"'`]+/gi;

/** Only absolute http and https URLs with a host, without credentials; the normalised href is what is linked. */
export function safeHref(raw: string): string | undefined {
  if (raw.length > MAX_URL || !/^https?:\/\//i.test(raw)) return undefined;
  try {
    const url = new URL(raw);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname || url.username || url.password) return undefined;
    return url.href;
  } catch { return undefined; }
}

function trimTrailing(url: string): { url: string; rest: string } {
  let end = url.length;
  while (end > 0) {
    const char = url[end - 1];
    if (/[.,;:!?'"]/.test(char)) { end--; continue; }
    // A closing bracket belongs to the URL only when the URL opened one.
    if (char === ')' && (url.slice(0, end).match(/\(/g)?.length ?? 0) < (url.slice(0, end).match(/\)/g)?.length ?? 0)) { end--; continue; }
    break;
  }
  return { url: url.slice(0, end), rest: url.slice(end) };
}

export function bodySegments(body: string): BodySegment[] {
  const segments: BodySegment[] = [];
  const text = (value: string) => {
    if (!value) return;
    const last = segments[segments.length - 1];
    if (last?.kind === 'text') last.text += value; else segments.push({ kind: 'text', text: value });
  };
  let index = 0;
  for (const match of body.matchAll(pattern)) {
    const start = match.index ?? 0;
    text(body.slice(index, start));
    if (match[1] !== undefined) {
      const href = safeHref(match[2]);
      const label = match[1].trim();
      if (href && label) segments.push({ kind: 'link', text: label, href }); else text(match[0]);
    } else {
      const { url, rest } = trimTrailing(match[0]);
      const href = safeHref(url);
      if (href) segments.push({ kind: 'link', text: url, href }); else text(url);
      text(rest);
    }
    index = start + match[0].length;
  }
  text(body.slice(index));
  return segments;
}
