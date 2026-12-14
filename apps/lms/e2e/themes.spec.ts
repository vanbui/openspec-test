import { expect, test } from '@playwright/test';

const enabled = process.env.LMS_THEME_PROOF === '1';
const theme = process.env.LMS_THEME_EXPECTED;
const edbright = theme === 'edbright';
const systemStack = ['ui-sans-serif', 'system-ui', '-apple-system', 'system-ui', 'Segoe UI', 'sans-serif'];
const colours = edbright ? {
  background: 'oklch(1 0 0)', foreground: 'oklch(0.141 0.005 285.823)', surface: 'oklch(1 0 0)',
  primary: 'oklch(0.52 0.15 152.76)', 'primary-foreground': 'oklch(0.986 0.031 120.757)',
  'focus-ring': 'oklch(0.52 0.15 152.76)', info: 'oklch(0.448 0.119 151.328)', 'info-bg': 'oklch(0.967 0.001 286.375)',
  success: 'oklch(0.43 0.11 150.069)', 'success-bg': 'oklch(0.871 0.15 154.449)',
  warning: 'oklch(0.52 0.20 27.325)', 'warning-bg': 'oklch(0.967 0.001 286.375)',
  destructive: 'oklch(0.52 0.20 27.325)', 'destructive-bg': 'oklch(0.967 0.001 286.375)',
} : {
  background: '#f6f5f2', foreground: '#141413', surface: '#ffffff', primary: '#141413', 'primary-foreground': '#f6f5f2',
  'focus-ring': '#141413', info: '#1d4ed8', 'info-bg': '#eff6ff', success: '#067647', 'success-bg': '#ecfdf3',
  warning: '#b54708', 'warning-bg': '#fffaeb', destructive: '#b42318', 'destructive-bg': '#fef2f2',
};

test.describe('production theme proof', () => {
  test.skip(!enabled, 'Only the isolated production theme runner enables this suite.');

  test('sign-in SSR, hydration, fonts, type, geometry, focus and semantics', async ({ page, context, baseURL }, testInfo) => {
    expect(['edbright', 'bproton']).toContain(theme);
    const unexpected: string[] = [];
    const fonts: string[] = [];
    const failed: string[] = [];
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== baseURL) { unexpected.push(request.url()); await route.abort(); return; }
      if (request.resourceType() === 'font' || /\.(woff2?|ttf|otf)(\?|$)/i.test(url.pathname)) fonts.push(url.pathname);
      await route.continue();
    });
    page.on('requestfailed', (request) => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') failed.push(request.url()); });
    page.on('response', (response) => { if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`); });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto('/sign-in');
    expect(response?.ok()).toBe(true);
    const html = await response!.text();
    expect(html.match(/<html\b[^>]*>/i)?.[0]).toContain(`data-theme="${theme}"`);
    const title = page.getByRole('heading', { level: 1, name: 'Sign in', exact: true });
    const button = page.getByRole('button', { name: 'Continue to sign in', exact: true });
    await expect(title).toBeVisible();
    await expect(button).toBeVisible();
    // A React-owned DOM node appears only after hydration attaches client ownership.
    await page.waitForFunction(() => {
      const control = document.querySelector('button');
      return control && Object.keys(control).some((key) => key.startsWith('__reactFiber$'));
    });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme!);
    await expect(page.locator('h1')).toHaveCount(1);
    const computed = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      const heading = getComputedStyle(document.querySelector('h1')!);
      const cardElement = document.querySelector('main > section')!;
      const card = getComputedStyle(cardElement);
      const controlElement = document.querySelector('button')!;
      const control = getComputedStyle(controlElement);
      // Chromium serialises the BlinkMacSystemFont alias as system-ui in computed font-family, so compare in that form.
      const families = (value: string) => value.split(',').map((name) => name.trim().replaceAll('"', '').replaceAll("'", ''))
        .map((name) => name === 'BlinkMacSystemFont' ? 'system-ui' : name);
      const variables = Object.fromEntries(['--lms-metadata-size', '--lms-compact-leading', '--lms-section-size', '--lms-section-leading'].map((name) => [name, root.getPropertyValue(name).trim()]));
      // Resolve each declared font variable in semantic.css's exact companion order.
      const sans = ['--font-jakarta-latin-ext', '--font-jakarta-vietnamese', '--font-jakarta'].flatMap((name) => families(root.getPropertyValue(name)));
      const display = ['--font-instrument-latin-ext', '--font-instrument'].flatMap((name) => families(root.getPropertyValue(name)));
      const faces = [...document.fonts].map((face) => ({ family: face.family.replaceAll('"', '').replaceAll("'", ''), status: face.status }));
      return { body: { families: families(body.fontFamily), size: body.fontSize, leading: body.lineHeight, weight: body.fontWeight },
        title: { families: families(heading.fontFamily), size: heading.fontSize, leading: heading.lineHeight, weight: heading.fontWeight, tracking: heading.letterSpacing },
        control: { height: controlElement.getBoundingClientRect().height, radius: control.borderRadius, size: control.fontSize, leading: control.lineHeight, weight: control.fontWeight, tracking: control.letterSpacing },
        card: { width: cardElement.getBoundingClientRect().width, radius: card.borderRadius, padding: card.padding, border: card.borderTopWidth, shadow: card.boxShadow },
        variables, sans, display, faces, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(computed.body.size).toBe(edbright ? '16px' : '14px');
    expect(computed.body.leading).toBe(edbright ? '24px' : '20px');
    expect(computed.body.weight).toBe('400');
    expect(computed.title.size).toBe('28px');
    expect(computed.title.leading).toBe('32px');
    expect(computed.title.weight).toBe(edbright ? '500' : '400');
    expect(computed.title.tracking).toBe('-0.56px');
    expect(computed.variables).toEqual({ '--lms-metadata-size': edbright ? '14px' : '13px', '--lms-compact-leading': '20px', '--lms-section-size': '20px', '--lms-section-leading': '28px' });
    expect(computed.body.families).toEqual([...computed.sans, 'Plus Jakarta Sans', 'system-ui', 'sans-serif']);
    expect(computed.title.families).toEqual([...computed.display, 'Instrument Serif', 'Plus Jakarta Sans', 'system-ui', 'serif']);
    if (edbright) {
      expect(computed.sans).toEqual([...systemStack, ...systemStack, ...systemStack]);
      expect(computed.display).toEqual([...systemStack, ...systemStack]);
      expect(computed.faces).toEqual([]);
      expect(fonts).toEqual([]);
      expect(html).not.toMatch(/as=["']font["']|\.woff2?|Linotte/i);
    } else {
      expect(computed.sans.every((family) => /jakarta/i.test(family))).toBe(true);
      expect(computed.display.every((family) => /instrument/i.test(family))).toBe(true);
      expect(computed.faces.some((face) => /jakarta/i.test(face.family) && face.status === 'loaded')).toBe(true);
      expect(computed.faces.some((face) => /instrument/i.test(face.family) && face.status === 'loaded')).toBe(true);
      expect(fonts.length).toBeGreaterThan(0);
      expect(fonts.every((path) => /^\/_next\/static\/media\/[^/]+\.woff2?$/.test(path))).toBe(true);
      // Next.js sends font preloads in the HTML or, through React's header hook, as a Link response header.
      const preloads = [...`${html}\n${response!.headers().link ?? ''}`.matchAll(/<?([^\s<>"',;]+\.woff2?)>?[^,<]*?as=["']?font["']?/gi)].map((match) => match[1]!);
      expect(preloads.length).toBeGreaterThan(0);
      expect(preloads.every((href) => /^\/_next\/static\/media\/[^/]+\.woff2$/.test(href))).toBe(true);
    }
    expect(computed.card.radius).toBe(edbright ? '10.4px' : '8px');
    // The sign-in card matches CSRM's: 420px wide, 32px padding from 640px (24px below, as every public card since
    // 10-03), --control-h (48px) buttons in both themes.
    expect(computed.card.padding).toBe(testInfo.project.use.viewport!.width >= 640 ? '32px' : '24px');
    expect(computed.card.border).toBe('1px');
    expect(computed.card.shadow).toBe('none');
    expect(computed.card.width).toBe(Math.min(420, testInfo.project.use.viewport!.width - 32));
    expect(computed.control.radius).toBe('9999px');
    expect(computed.control.height).toBe(48);
    expect(computed.control.size).toBe('14px');
    expect(computed.control.leading).toBe('20px');
    expect(computed.control.weight).toBe('500');
    expect(computed.control.tracking).toBe('-0.35px');
    expect(computed.overflow).toBe(false);
    // Resolve colours in the actual document. The canvas canonicalises hex/OKLCH
    // serialization without comparing an alias against itself.
    const semantic = await page.evaluate((expected) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      // Chromium keeps each colour's notation (oklch, lab, hex), so compare the rendered sRGB pixel. An unparsable
      // value keeps the magenta sentinel and fails.
      const canonical = (value: string) => {
        ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#ff00ff'; ctx.fillStyle = value.trim(); ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data].join(',');
      };
      const root = getComputedStyle(document.documentElement);
      const tokens = Object.entries(expected).map(([name, value]) => ({ name, actual: canonical(root.getPropertyValue(`--${name}`)), expected: canonical(value) }));
      const actuals = [
        [getComputedStyle(document.body).backgroundColor, expected.background],
        [getComputedStyle(document.body).color, expected.foreground],
        [getComputedStyle(document.querySelector('main > section')!).backgroundColor, expected.surface],
        [getComputedStyle(document.querySelector('button')!).backgroundColor, expected.primary],
        [getComputedStyle(document.querySelector('button')!).color, expected['primary-foreground']],
      ].map(([actual, value]) => ({ actual: canonical(actual!), expected: canonical(value!) }));
      const luminance = (value: string) => {
        ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255)
          .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
      };
      const pairs = [['foreground', 'surface'], ['primary-foreground', 'primary'], ['info', 'info-bg'],
        ['success', 'success-bg'], ['warning', 'warning-bg'], ['destructive', 'destructive-bg'], ['focus-ring', 'surface']];
      const ratios = pairs.map(([fg, bg]) => {
        const values = [fg, bg].map((name) => luminance(root.getPropertyValue(`--${name}`))).sort((a, b) => b - a);
        return { pair: `${fg}/${bg}`, ratio: (values[0]! + 0.05) / (values[1]! + 0.05), minimum: fg === 'focus-ring' ? 3 : 4.5 };
      });
      return { tokens, actuals, ratios };
    }, colours);
    for (const entry of [...semantic.tokens, ...semantic.actuals]) expect(entry.actual).toBe(entry.expected);
    for (const entry of semantic.ratios) expect(entry.ratio, entry.pair).toBeGreaterThanOrEqual(entry.minimum);
    // The PublicFrame's skip link (10-03) is the first stop; the sign-in action is the next.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to main content', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    const focus = await button.evaluate((element, colour) => {
      const style = getComputedStyle(element);
      const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d')!;
      const pixel = (value: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#ff00ff'; ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].join(','); };
      return { width: style.outlineWidth, offset: style.outlineOffset, style: style.outlineStyle, actual: pixel(style.outlineColor), expected: pixel(colour) };
    }, colours['focus-ring']);
    expect(focus).toEqual({ width: '2px', offset: '2px', style: 'solid', actual: focus.expected, expected: focus.expected });
    await page.setViewportSize({ width: 320, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(unexpected).toEqual([]);
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
    await testInfo.attach('theme-proof', { body: JSON.stringify({ theme, mutation: process.env.LMS_THEME_MUTATION, computed, fonts, semantic, focus, pending: 'Dependent page/state cells are separately skipped.' }, null, 2), contentType: 'application/json' });
  });

  for (const cell of [
    'Authenticated dashboard/profile/classes/detail type, radii and controls',
    'Navigation/account/drawer focus, 320px reflow and 200% zoom',
    'Loading/empty/partial/error/refusal/long-content semantic states and contrast',
    'Rendered metadata and section typography on authenticated pages',
  ]) {
    test(cell, () => { test.skip(true, 'This sign-in runner has no session; the authenticated both-theme cells run in accessibility, responsive and states specs against each theme build.'); });
  }
});
