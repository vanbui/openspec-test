import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./risk-curation-actions', () => ({
  reinstateRisksAction: vi.fn(),
  undoReinstatementAction: vi.fn(),
  undoWithdrawalAction: vi.fn(),
  withdrawRisksAction: vi.fn(),
}));

import { riskCardId } from './risk-curation-domain';
import { landOnRestoredCard } from './use-risk-withdrawal';

/*
 * 16-UI-SPEC §6.1 in the detail sheet (18-16): after an Undo, the card that comes back gets focus. In the sheet the card
 * can render again as the served read lands (a withdrawn risk's card and an active risk's are different elements), and a
 * toast's list hands focus back when it empties, after the landing. The full run's mobile PH16_UNDO_KEEPS_PLACE found
 * focus left on the sheet's own frame. Until the person next presses a key or the pointer, focus taken from the card
 * that way returns to the card now carrying its id.
 */
describe('landOnRestoredCard', () => {
  const riskId = 'restored-risk';

  function card(): HTMLElement {
    const element = document.createElement('div');
    element.id = riskCardId(riskId);
    element.tabIndex = -1;
    element.scrollIntoView = vi.fn();
    return element;
  }

  let sheet: HTMLElement;
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    });
    sheet = document.createElement('div');
    sheet.setAttribute('role', 'dialog');
    sheet.tabIndex = -1;
    document.body.append(sheet);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    sheet.remove();
  });

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('lands on the card, and on the card rendered again in its place once the served read lands', async () => {
    const first = card();
    sheet.append(first);
    landOnRestoredCard(riskId);
    expect(document.activeElement).toBe(first);

    const again = card();
    first.replaceWith(again);
    await settle();
    expect(document.activeElement).toBe(again);
  });

  it('takes focus back when a script hands it to the sheet’s frame before the person acts', async () => {
    const restored = card();
    sheet.append(restored);
    landOnRestoredCard(riskId);
    sheet.focus();
    await settle();
    expect(document.activeElement).toBe(restored);
  });

  it('leaves focus where the person puts it after a key press', async () => {
    const restored = card();
    const other = document.createElement('button');
    sheet.append(restored, other);
    landOnRestoredCard(riskId);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
    other.focus();
    await settle();
    expect(document.activeElement).toBe(other);
  });
});
