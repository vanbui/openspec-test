import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from './safe-math';

describe('safe mathematical reader', () => {
  it('labels a passage and renders formulas and escaped prose once', () => {
    render(<SafeMath label="Writing prompt content" html={renderMathMarkdown('**Explain** \\(x^2\\). A & B < C.')} />);
    const region = screen.getByRole('region', { name: 'Writing prompt content' });
    expect(region.querySelector('strong')).toHaveTextContent('Explain');
    expect(region.querySelector('.katex')).not.toBeNull();
    expect(region).toHaveTextContent('A & B < C.');
  });
  it('introduces no executable HTML, remote images or unsafe links', () => {
    render(<SafeMath label="Untrusted passage" html={renderMathMarkdown('<img src=x onerror=alert(1)>\n![p](https://evil.example/p)\n[go](javascript:alert(1))\n\\(\\htmlStyle{color:red}{x}\\)')} />);
    const region = screen.getByRole('region', { name: 'Untrusted passage' });
    expect(region.querySelector('script,img,iframe,svg,a,[style],[onerror]')).toBeNull();
    expect(region).toHaveTextContent('<img src=x onerror=alert(1)>');
  });
  it('requires branded renderer output at compile time', () => {
    // @ts-expect-error Untrusted strings cannot cross the HTML sink boundary.
    const rejected = <SafeMath label="Rejected" html={'<img src=x>'} />;
    expect(rejected).toBeDefined();
  });
});
