/** A way out of the writing editor that waits for the Student's choice (STU-10). */
export type Departure =
  | { kind: 'url'; href: string }
  | { kind: 'traverse'; key: string; href: string }
  | { kind: 'form'; form: HTMLFormElement; submitter: HTMLElement | null };

/**
 * The destination of a clicked link that would leave the editor, or null for links that do not:
 * new tabs, downloads, same-page anchors and non-web schemes.
 */
export function departureTarget(link: HTMLAnchorElement, current: Pick<Location, 'href'>): string | null {
  const raw = link.getAttribute('href');
  if (raw === null || raw === '' || raw.startsWith('#') || link.hasAttribute('download')) return null;
  if (link.target && link.target !== '_self') return null;
  let url: URL;
  try { url = new URL(raw, current.href); } catch { return null; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const here = new URL(current.href);
  if (url.origin === here.origin && url.pathname === here.pathname && url.search === here.search) return null;
  return url.href;
}
