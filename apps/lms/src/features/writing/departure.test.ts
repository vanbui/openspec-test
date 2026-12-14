import { describe, expect, it } from 'vitest';
import { departureTarget } from './departure';

const here = { href: 'http://localhost/homework/hhhhhhhhhhhhhhhhhhhhhhhh?x=1' };
const link = (href: string | null, attributes: Record<string, string> = {}) => {
  const anchor = document.createElement('a');
  if (href !== null) anchor.setAttribute('href', href);
  for (const [name, value] of Object.entries(attributes)) anchor.setAttribute(name, value);
  return anchor;
};

describe('departureTarget (STU-10)', () => {
  it.each([
    ['/homework', 'http://localhost/homework'],
    ['https://example.test/help', 'https://example.test/help'],
    ['/homework/hhhhhhhhhhhhhhhhhhhhhhhh?x=2', 'http://localhost/homework/hhhhhhhhhhhhhhhhhhhhhhhh?x=2'],
  ])('treats %s as leaving the editor', (href, expected) => {
    expect(departureTarget(link(href), here)).toBe(expected);
  });
  it.each([
    [null, {}], ['', {}], ['#writing-text', {}], ['/homework', { target: '_blank' }], ['/file.pdf', { download: '' }],
    ['mailto:tutor@example.test', {}], ['javascript:void(0)', {}], ['/homework/hhhhhhhhhhhhhhhhhhhhhhhh?x=1', {}],
  ])('lets %s through without asking', (href, attributes) => {
    expect(departureTarget(link(href, attributes), here)).toBeNull();
  });
});
