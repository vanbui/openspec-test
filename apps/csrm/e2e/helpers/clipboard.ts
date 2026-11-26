import type { BrowserContext, Locator, Page } from '@playwright/test';

/*
 * Phase 18 (18-13; 18-UI-SPEC §3.6; D-18, D-19): the risk table's clipboard in the browser. `pasteExcelRange` dispatches a
 * `paste` event carrying the flavours Excel or SharePoint put on the clipboard, in a constructed DataTransfer, at the
 * focused element (or at the element given), so a test pastes a known range without touching the machine's clipboard.
 * `readCopiedFlavours` reads what a copy wrote, through the asynchronous clipboard, after the context is granted
 * `clipboard-read` and `clipboard-write`; the HTML flavour is read unsanitised, as desktop Excel receives it. Test code
 * only; never imported by `src`.
 */

export type ClipboardFlavours = { text: string; html: string };

/** Grants the context the clipboard, for `readCopiedFlavours` and the cell menu's `Paste`. */
export async function grantClipboard(context: BrowserContext, origin?: string): Promise<void> {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], origin ? { origin } : undefined);
}

/** Dispatches a paste of these flavours at the focused element, or at `target`. */
export async function pasteExcelRange(page: Page, { text, html }: Partial<ClipboardFlavours>, target?: Locator): Promise<void> {
  const handle = target ? await target.elementHandle() : null;
  await page.evaluate(([element, data]) => {
    const transfer = new DataTransfer();
    if (data.text !== null) transfer.setData('text/plain', data.text);
    if (data.html !== null) transfer.setData('text/html', data.html);
    const at = (element as Element | null) ?? document.activeElement ?? document.body;
    at.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
  }, [handle, { text: text ?? null, html: html ?? null }] as const);
}

/** What the clipboard holds now, as `text/plain` and unsanitised `text/html`. */
export async function readCopiedFlavours(page: Page): Promise<ClipboardFlavours> {
  return page.evaluate(async () => {
    const read = navigator.clipboard.read as (options?: { unsanitized?: string[] }) => Promise<ClipboardItems>;
    const items = await read.call(navigator.clipboard, { unsanitized: ['text/html'] });
    let text = '';
    let html = '';
    for (const item of items) {
      if (!text && item.types.includes('text/plain')) text = await (await item.getType('text/plain')).text();
      if (!html && item.types.includes('text/html')) html = await (await item.getType('text/html')).text();
    }
    return { text, html };
  });
}
