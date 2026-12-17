// @vitest-environment node
import { readFileSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import packageJson from '../../../package.json';
import tsconfig from '../../../tsconfig.json';
import sharedTypescript from '../../../../../packages/typescript-config/base.json';
import nextConfig from '../../../next.config';
import playwright from '../../../playwright.config';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('LMS scaffold configuration', () => {
  it('pins the application stack and strict compiler', () => {
    expect(packageJson.name).toBe('@idambox/lms');
    expect(packageJson.dependencies.next).toBe('16.4.6');
    expect(packageJson.dependencies.react).toBe('19.2.4');
    expect(packageJson.dependencies['react-dom']).toBe('19.2.4');
    expect(tsconfig.extends).toBe('@idambox/typescript-config/nextjs.json');
    expect(sharedTypescript.compilerOptions.strict).toBe(true);
    expect(packageJson.scripts.dev).toBe('next dev --port 3001');
    expect(packageJson.scripts.start).toBe('next start --port 3001');
  });
  it('contains generated artifacts and discovers actual unit tests', () => {
    expect(read('vitest.config.ts')).toContain('src/**/*.test.{ts,tsx}');
    for (const output of [playwright.outputDir!, nextConfig.distDir!, tsconfig.compilerOptions.tsBuildInfoFile]) {
      expect(resolve(output).startsWith(process.cwd() + sep)).toBe(true);
    }
    expect(playwright.webServer).toMatchObject({ reuseExistingServer: false });
    const temporary = process.env.TMPDIR!;
    expect(realpathSync(temporary).startsWith(realpathSync(process.cwd()) + sep)).toBe(true);
    expect(process.env.TMP).toBe(temporary);
    expect(process.env.TEMP).toBe(temporary);
    expect(read('next.config.ts')).toContain("tsconfigPath: 'tsconfig.e2e.json'");
    expect(read('.env.example')).not.toMatch(/ENABLED=true/);
    expect(read('.env.example')).toMatch(/^LMS_DEV_IDENTITY=true$/m);
  });
});
