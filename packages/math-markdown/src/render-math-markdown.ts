import katex from 'katex';
import MarkdownIt from 'markdown-it';
import type StateBlock from 'markdown-it/lib/rules_block/state_block.mjs';
import type StateInline from 'markdown-it/lib/rules_inline/state_inline.mjs';

declare const safeMathHtml: unique symbol;
/** Only renderMathMarkdown can construct this HTML boundary. */
export type SafeMathHtml = string & { readonly [safeMathHtml]: true };
export const MAX_INPUT_LENGTH = 100_000;
export const MAX_MATH_LENGTH = 4_096;
const escapeHtml = new MarkdownIt().utils.escapeHtml;

const CHAR_BACKSLASH = 0x5c;
const CHAR_OPEN_PAREN = 0x28;
const CHAR_OPEN_BRACKET = 0x5b;
const INLINE_CLOSE = '\\)';
const BLOCK_CLOSE = '\\]';

function isWhitespaceOnly(text: string): boolean {
  return text.trim().length === 0;
}

function renderKatex(content: string, displayMode: boolean): string {
  if (content.length > MAX_MATH_LENGTH || /\\(?:href|url|includegraphics|html\w*|(?:text|define)?color|colorbox|fcolorbox)\b/i.test(content)) {
    return escapeHtml(content);
  }
  try {
    const html = katex.renderToString(content, {
      displayMode, trust: false, throwOnError: true, strict: 'error',
      maxExpand: 100, maxSize: 10, output: 'htmlAndMathml',
    }).replaceAll('mathbackground="black"', 'mathbackground="currentColor"');
    // Expanded built-in aliases must not introduce authored colours either.
    const colours = html.matchAll(/(?:color|background)[-a-z]*\s*[:=]\s*["']?([^;"'<>]+)/gi);
    return [...colours].some(match => !/^(currentColor|inherit)$/i.test(match[1].trim()))
      ? escapeHtml(content) : html;
  } catch {
    return escapeHtml(content);
  }
}

function inlineMathRule(state: StateInline, silent: boolean): boolean {
  const { src, pos } = state;
  if (src.charCodeAt(pos) !== CHAR_BACKSLASH || src.charCodeAt(pos + 1) !== CHAR_OPEN_PAREN) {
    return false;
  }
  const end = src.indexOf(INLINE_CLOSE, pos + 2);
  if (end === -1) return false;

  if (!silent) {
    const token = state.push('math_inline', 'math', 0);
    token.content = src.slice(pos + 2, end);
    token.markup = '\\(\\)';
  }
  state.pos = end + 2;
  return true;
}

function inlineDisplayMathRule(state: StateInline, silent: boolean): boolean {
  const { src, pos } = state;
  if (src.charCodeAt(pos) !== CHAR_BACKSLASH || src.charCodeAt(pos + 1) !== CHAR_OPEN_BRACKET) {
    return false;
  }
  const end = src.indexOf(BLOCK_CLOSE, pos + 2);
  if (end === -1) return false;

  if (!silent) {
    const token = state.push('math_block_inline', 'math', 0);
    token.content = src.slice(pos + 2, end);
    token.markup = '\\[\\]';
  }
  state.pos = end + 2;
  return true;
}

function blockMathRule(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  const start = state.bMarks[startLine] + state.tShift[startLine];
  const max = state.eMarks[startLine];
  if (state.src.charCodeAt(start) !== CHAR_BACKSLASH || state.src.charCodeAt(start + 1) !== CHAR_OPEN_BRACKET) {
    return false;
  }

  const firstLineRest = state.src.slice(start + 2, max);
  const sameLineClose = firstLineRest.indexOf(BLOCK_CLOSE);

  let content: string;
  let lastLine: number;

  if (sameLineClose !== -1) {

    if (!isWhitespaceOnly(firstLineRest.slice(sameLineClose + BLOCK_CLOSE.length))) {
      return false;
    }
    content = firstLineRest.slice(0, sameLineClose);
    lastLine = startLine;
  } else {
    content = firstLineRest;
    let nextLine = startLine + 1;
    let found = false;
    for (; nextLine < endLine; nextLine++) {
      const lineStart = state.bMarks[nextLine] + state.tShift[nextLine];
      const lineEnd = state.eMarks[nextLine];
      const line = state.src.slice(lineStart, lineEnd);
      const closeIdx = line.indexOf(BLOCK_CLOSE);
      if (closeIdx !== -1) {

        if (!isWhitespaceOnly(line.slice(closeIdx + BLOCK_CLOSE.length))) {
          return false;
        }
        content += '\n' + line.slice(0, closeIdx);
        found = true;
        break;
      }
      content += '\n' + line;
    }
    if (!found) return false;
    lastLine = nextLine;
  }

  if (silent) return true;

  state.line = lastLine + 1;
  const token = state.push('math_block', 'math', 0);
  token.block = true;
  token.content = content.trim();
  token.markup = '\\[\\]';
  return true;
}

function mathPlugin(md: MarkdownIt): void {

  md.block.ruler.before('fence', 'math_block', blockMathRule, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
  md.inline.ruler.before('escape', 'math_inline', inlineMathRule);
  md.inline.ruler.before('escape', 'math_block_inline', inlineDisplayMathRule);

  md.renderer.rules.math_inline = (tokens, idx) => renderKatex(tokens[idx].content, false);
  md.renderer.rules.math_block_inline = (tokens, idx) => renderKatex(tokens[idx].content, true);
  md.renderer.rules.math_block = (tokens, idx) =>
    `<span class="katex-block">${renderKatex(tokens[idx].content, true)}</span>\n`;
}

const md = new MarkdownIt({
  html: false,
  linkify: false,
  breaks: true,
}).use(mathPlugin);

// Consume image syntax as inert alt text, without leaving a clickable image URL.
md.renderer.rules.image = (tokens, index) => escapeHtml(tokens[index].content);

// Allow same-origin relative destinations and explicit web/mail protocols only.
// Refuse protocol-relative URLs and control/whitespace-obfuscated schemes.
md.validateLink = (url: string): boolean => {
  if (/[\s\u0000-\u001f\u007f\\]/.test(url) || url.startsWith('//')) return false;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  return scheme ? /^(https?|mailto)$/i.test(scheme[1]) : !url.includes(':');
};

export function renderMathMarkdown(source: string): SafeMathHtml {
  // Refuse oversized passages before parsing or copying them into output.
  if (source.length > MAX_INPUT_LENGTH) {
    return '<p>Content exceeds the 100,000 character reading limit.</p>' as SafeMathHtml;
  }
  // Bound aggregate formula work as well as each individual expansion.
  if ((source.match(/\\[([]/g)?.length ?? 0) > 128) return escapeHtml(source) as SafeMathHtml;
  return md.render(source) as SafeMathHtml;
}
