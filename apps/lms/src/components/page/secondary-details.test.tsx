import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SecondaryDetails } from './secondary-details';

function mount(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(node));
  return { container, root };
}
const phone = (matches: boolean) => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })));

describe('SecondaryDetails (UI16-06..08)', () => {
  afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });
  it('renders open on the server so content never depends on script; About this data starts closed', () => {
    expect(renderToString(<SecondaryDetails summary="More">Body</SecondaryDetails>)).toContain('open=""');
    expect(renderToString(<SecondaryDetails summary="About this data" variant="about">Body</SecondaryDetails>)).not.toContain('open=""');
  });
  it('starts closed below 768px unless it is the one section kept open, and stays open wider', () => {
    phone(true);
    const closed = mount(<SecondaryDetails summary="More">Body</SecondaryDetails>);
    expect(closed.container.querySelector('details')!.open).toBe(false);
    const kept = mount(<SecondaryDetails summary="Next" mobileOpen>Body</SecondaryDetails>);
    expect(kept.container.querySelector('details')!.open).toBe(true);
    phone(false);
    const wide = mount(<SecondaryDetails summary="Wide">Body</SecondaryDetails>);
    expect(wide.container.querySelector('details')!.open).toBe(true);
  });
  it('keeps the reader’s own choice across re-renders', () => {
    phone(true);
    const { container, root } = mount(<SecondaryDetails summary="More">Body</SecondaryDetails>);
    const details = container.querySelector('details')!;
    act(() => { details.open = true; details.dispatchEvent(new Event('toggle')); });
    act(() => root.render(<SecondaryDetails summary="More (updated)">Body</SecondaryDetails>));
    expect(container.querySelector('details')!.open).toBe(true);
    expect(container.querySelector('summary')!.className).toContain('min-h-11');
  });
});
