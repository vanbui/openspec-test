// KaTeX's stylesheet (and its font faces) loads only on pages that render math, not on every page.
import '@idambox/math-markdown/styles.css';
import type { SafeMathHtml } from '@idambox/math-markdown/render-math-markdown';

/** HTML must cross the renderer boundary before reaching this server view. */
export function SafeMath({ html, label, role = 'region' }: { html: SafeMathHtml; label: string; role?: 'region' | 'group' }) {
  return <div role={role} aria-label={label} className="lms-math" dangerouslySetInnerHTML={{ __html: html }} />;
}
