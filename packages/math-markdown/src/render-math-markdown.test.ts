import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderMathMarkdown, MAX_INPUT_LENGTH, MAX_MATH_LENGTH } from './render-math-markdown';

describe('retained delimiter domain', () => {
  it.each([
    ['Pythagoras: \\(a^2+b^2=c^2\\) holds.', 'a^2+b^2=c^2'],
    ['\\[\\int_0^1 x\\,dx\\]', '\\int_0^1 x'],
    ['\\[\nx+y\n\\]', 'x+y'],
    ['\\[a+b\\] = 1/2', '= 1/2'],
    ['\\[\na+b\n\\] trailing text', 'trailing text'],
    ['Before \\[x=2\\] after', 'after'],
  ])('renders %s without losing authored content', (source, retained) => {
    const html = renderMathMarkdown(source);
    expect(html).toContain('class="katex"');
    expect(html).toContain(retained);
  });
  it.each(['A pencil costs $5 and a pen $10.', 'Range $$ to $x$ stays literal.', '`\\(x\\)`', '```tex\n\\[x\\]\n```'])('leaves currency/code literal: %s', source => {
    expect(renderMathMarkdown(source)).not.toContain('class="katex"');
  });
  it('renders ordinary markdown and line breaks', () => {
    const html = renderMathMarkdown('**bold** & text\nnext\n\n- one\n- two');
    expect(html).toContain('<strong>bold</strong> &amp; text<br>');
    expect(html).toContain('<li>one</li>');
  });
  it('handles empty input', () => expect(renderMathMarkdown('')).toBe(''));
  it('handles escaped delimiters', () => expect(renderMathMarkdown('\\\\(x\\\\)')).not.toContain('class="katex"'));
});

describe('untrusted passage boundary', () => {
  it.each(['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<svg onload=alert(1)>', '<iframe src="https://evil.example">'])('escapes HTML %s', source => {
    const html = renderMathMarkdown(source);
    expect(html).toContain('&lt;');
    expect(html).not.toMatch(/<(script|img|svg|iframe)\b/i);
  });
  it.each(['javascript:alert(1)', 'vbscript:msgbox(1)', 'data:text/html,evil', 'file:///etc/passwd', '//evil.example/path', 'ftp://evil.example', 'java&#x73;cript:alert(1)', 'javascript&#58;alert(1)'])('refuses link protocol %s', url => {
    expect(renderMathMarkdown(`[go](${url})`)).not.toContain('href=');
  });
  it.each(['https://example.com/path', 'http://example.com', 'mailto:help@example.com', '/homework', '#step', './next'])('allows safe destination %s', url => {
    expect(renderMathMarkdown(`[go](${url})`)).toContain(`href="${url}"`);
  });
  it('does not linkify bare addresses', () => expect(renderMathMarkdown('https://example.com')).not.toContain('href='));
  it.each(['![private](https://evil.example/private.png)', '![private][p]\n\n[p]: /private/file'])('never emits markdown images %s', source => {
    expect(renderMathMarkdown(source)).not.toMatch(/<img\b|src=|href=/);
  });
  it.each([
    '\\frac{1}{', '\\notARealCommand{<script>}', '\\href{javascript:alert(1)}{go}',
    '\\url{https://evil.example}', '\\includegraphics{https://evil.example/private}',
    '\\htmlClass{evil}{x}', '\\htmlStyle{color:red}{x}', '\\textcolor{red}{x}',
    '\\def\\a{\\a}\\a', '\\red{x}',
  ])('returns escaped text for malformed, trusted or expansive math %s', tex => {
    const html = renderMathMarkdown(`\\(${tex}\\)`);
    expect(html).not.toContain('class="katex"');
    expect(html).not.toMatch(/<script|<img|href=|style=/);
    expect(html).toContain(tex.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'));
  });
  it('does not share macro definitions between renders', () => {
    renderMathMarkdown('\\(\\gdef\\local{2}\\local\\)');
    expect(renderMathMarkdown('\\(\\local\\)')).not.toContain('class="katex"');
  });
  it('bounds oversized formula parsing', () => {
    expect(renderMathMarkdown(`\\(${'x'.repeat(MAX_MATH_LENGTH + 1)}\\)`)).not.toContain('class="katex"');
  });
  it('bounds total input without parsing or truncating a partial formula', () => {
    expect(renderMathMarkdown('<script>' + 'x'.repeat(MAX_INPUT_LENGTH))).toBe('<p>Content exceeds the 100,000 character reading limit.</p>');
  });
  it('bounds aggregate formulas', () => expect(renderMathMarkdown('\\(x\\)'.repeat(129))).not.toContain('class="katex"'));
  it('caps authored dimensions', () => {
    const html = renderMathMarkdown('\\(\\rule{1000em}{1000em}\\)');
    expect(html).not.toContain('1000em;');
    expect(html).toContain('10em');
  });
  it('packages local CSS and fonts without remote resources', () => {
    expect(readFileSync(new URL('./styles.css', import.meta.url), 'utf8')).toContain('katex/dist/katex.min.css');
    const css = readFileSync(new URL('../node_modules/katex/dist/katex.min.css', import.meta.url), 'utf8');
    expect(css).not.toMatch(/https?:|@import/);
    expect(css).toContain('url(fonts/KaTeX_Main-Regular.woff2)');
    expect(readFileSync(new URL('../node_modules/katex/dist/fonts/KaTeX_Main-Regular.woff2', import.meta.url)).length).toBeGreaterThan(0);
  });
});
