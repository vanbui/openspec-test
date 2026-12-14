import { describe, expect, it } from 'vitest';
import { bodySegments, safeHref } from './announcement-body';

const links = (body: string) => bodySegments(body).filter(segment => segment.kind === 'link');
const joined = (body: string) => bodySegments(body).map(segment => segment.text).join('');

describe('announcement body links (R10, UI16-21)', () => {
  it('links bare http and https URLs, keeping trailing punctuation outside', () => {
    expect(links('See https://example.com/a?b=1. Then http://example.org/x, too!')).toEqual([
      { kind: 'link', text: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1' },
      { kind: 'link', text: 'http://example.org/x', href: 'http://example.org/x' },
    ]);
    expect(joined('See https://example.com/a?b=1. Then')).toBe('See https://example.com/a?b=1. Then');
  });
  it('links an explicit [label](https://…) with its label', () => {
    expect(bodySegments('Read [the timetable](https://example.com/term) today')).toEqual([
      { kind: 'text', text: 'Read ' }, { kind: 'link', text: 'the timetable', href: 'https://example.com/term' }, { kind: 'text', text: ' today' },
    ]);
  });
  it.each([
    '[unsafe](javascript:alert(1))', 'javascript:alert(1)', 'mailto:tutor@example.com', '[mail](mailto:tutor@example.com)', 'data:text/html,<script>x</script>',
    '//evil.example/path', '/relative/path', '[rel](/relative)', 'JaVaScRiPt:alert(1)', '[x](https://user:pass@example.com)', '<script>alert(1)</script>', '<img src=x onerror=alert(1)>',
  ])('keeps %s as readable text, never a link', body => {
    expect(links(body)).toEqual([]);
    expect(joined(body)).toBe(body);
  });
  it('keeps very long URLs readable and refuses ones beyond the limit', () => {
    const long = `https://example.com/${'a'.repeat(1500)}`;
    expect(links(long)).toHaveLength(1);
    const tooLong = `https://example.com/${'a'.repeat(3000)}`;
    expect(links(tooLong)).toEqual([]); expect(joined(tooLong)).toBe(tooLong);
  });
  it('keeps line breaks and wrapped brackets', () => {
    expect(joined('Line one\nhttps://example.com\nLine three')).toBe('Line one\nhttps://example.com\nLine three');
    expect(links('(see https://example.com/page)')[0]).toMatchObject({ text: 'https://example.com/page' });
    expect(links('https://en.wikipedia.org/wiki/Set_(mathematics)')[0]).toMatchObject({ text: 'https://en.wikipedia.org/wiki/Set_(mathematics)' });
  });
  it('accepts only absolute http(s) URLs with a host', () => {
    expect(safeHref('https://example.com')).toBe('https://example.com/');
    for (const value of ['ftp://example.com', 'https://', 'mailto:a@b.c', 'https:/example.com']) expect(safeHref(value)).toBeUndefined();
  });
});
