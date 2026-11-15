// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiledTheme, selectBuildTheme } from './build-theme';
import config from '../../../next.config';
import { existsSync, readFileSync } from 'node:fs';

afterEach(() => vi.unstubAllEnvs());

describe('build-time theme', () => {
  it('defaults to EdBright and accepts exactly the two theme names', () => {
    expect(selectBuildTheme(undefined)).toBe('edbright');
    expect(selectBuildTheme('edbright')).toBe('edbright');
    expect(selectBuildTheme('bproton')).toBe('bproton');
    for (const value of ['', ' ', 'EdBright', 'bproton ', 'other']) {
      expect(() => selectBuildTheme(value)).toThrow('IDAMBOX_LMS_THEME');
    }
  });
  it('freezes the configured value independently of later deployment input', () => {
    const frozen = config.env?.IDAMBOX_LMS_COMPILED_THEME;
    vi.stubEnv('IDAMBOX_LMS_COMPILED_THEME', frozen);
    vi.stubEnv('IDAMBOX_LMS_THEME', frozen === 'edbright' ? 'bproton' : 'edbright');
    expect(compiledTheme()).toBe(frozen);
    expect(config.turbopack?.resolveAlias?.['@lms-theme.css']).toBe(`@idambox/design-tokens/${frozen}.css`);
    expect(config.turbopack?.resolveAlias?.['@lms-fonts']).toMatch(frozen === 'bproton' ? /fonts.ts$/ : /build-theme.ts$/);
  });
  it('refuses a missing or invalid compiled value', () => {
    vi.stubEnv('IDAMBOX_LMS_COMPILED_THEME', undefined);
    expect(compiledTheme).toThrow('compiled LMS theme is missing');
    vi.stubEnv('IDAMBOX_LMS_COMPILED_THEME', 'invalid');
    expect(compiledTheme).toThrow('IDAMBOX_LMS_THEME');
  });
  it('keeps local font assets valid and out of the default font module', () => {
    const fontModule = new URL('./fonts.ts', import.meta.url);
    const source = readFileSync(fontModule, 'utf8');
    const assets = [...source.matchAll(/path: '([^']+\.woff2)'/g)];
    // Jakarta (9), Instrument Serif (2) and, since the CSRM-matching sign-in's mono micro-labels, IBM Plex Mono (6).
    expect(assets.length).toBe(17);
    for (const [, asset] of assets) expect(existsSync(new URL(asset!, fontModule))).toBe(true);
    const defaultSource = readFileSync(new URL('./build-theme.ts', import.meta.url), 'utf8');
    expect(defaultSource).not.toMatch(/next\/font|\.woff/);
    expect(readFileSync(new URL('../../app/layout.tsx', import.meta.url), 'utf8')).toContain("import '@lms-theme.css'");
  });
  it('rejects invalid deployment theme and escaping output configuration', async () => {
    for (const value of ['', 'unknown']) {
      vi.resetModules();
      vi.stubEnv('IDAMBOX_LMS_THEME', value);
      await expect(import('../../../next.config')).rejects.toThrow('IDAMBOX_LMS_THEME');
    }
    vi.stubEnv('IDAMBOX_LMS_THEME', 'edbright');
    vi.resetModules();
    vi.stubEnv('LMS_NEXT_DIST_DIR', undefined);
    expect((await import('../../../next.config')).default.distDir).toBe('.next');
    for (const value of ['.next', '../outside', '/tmp/outside', '.tmp/../outside', '.tmp/nested/build']) {
      vi.resetModules();
      vi.stubEnv('LMS_NEXT_DIST_DIR', value);
      await expect(import('../../../next.config')).rejects.toThrow('LMS_NEXT_DIST_DIR');
    }
  });

});
