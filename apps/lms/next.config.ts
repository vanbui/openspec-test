import type { NextConfig } from 'next';
// @ts-expect-error Local build helper is JavaScript.
import { preparePdfResources } from './scripts/pdf-resources.mjs';
import { fileURLToPath } from 'node:url';
import { join, posix, win32 } from 'node:path';
import { existsSync, lstatSync } from 'node:fs';
// @ts-expect-error The shared JavaScript package has no declaration export.
import { resolveLmsTheme, LMS_THEME_CSS_PATHS } from '@idambox/design-tokens/theme';

// Resolve the deployment input exactly once; root markup and CSS share this choice.
const theme: 'edbright' | 'bproton' = resolveLmsTheme(process.env.IDAMBOX_LMS_THEME);
// Turbopack resolves aliases relative to the project; webpack needs an absolute path.
const fontModule = theme === 'bproton' ? './src/lib/theme/fonts.ts' : './src/lib/theme/build-theme.ts';
const turbopackAliases = { '@lms-theme.css': LMS_THEME_CSS_PATHS[theme] as string, '@lms-fonts': fontModule };
const webpackAliases = { ...turbopackAliases, '@lms-fonts': fileURLToPath(new URL(fontModule, import.meta.url)) };
// Next's own default, as in apps/csrm. An isolated build (Playwright, the theme verifier) names its own directory inside .tmp.
const distDirOverride = process.env.LMS_NEXT_DIST_DIR;
const distDir = distDirOverride ?? '.next';
// Validate with POSIX semantics on every platform: win32 normalize() rewrites `/` to `\`, which made a valid value fail on Windows.
if (
  distDirOverride !== undefined &&
  (posix.isAbsolute(distDir) ||
    win32.isAbsolute(distDir) ||
    posix.normalize(distDir) !== distDir ||
    !/^\.tmp\/[a-zA-Z0-9_-]+$/.test(distDir))
) {
  throw new Error('LMS_NEXT_DIST_DIR must name a build directory directly inside .tmp.');
}
const appRoot = fileURLToPath(new URL('./', import.meta.url));
for (const directory of [appRoot, join(appRoot, '.tmp'), join(appRoot, distDir)]) {
  if (existsSync(directory) && lstatSync(directory).isSymbolicLink()) {
    throw new Error('LMS build outputs cannot use symlink directories.');
  }
}
preparePdfResources(appRoot);
const config: NextConfig = {
  reactStrictMode: true,
  // Allow a 2 MiB CSV plus the action envelope; the import service enforces the file bound.
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
  logging: { incomingRequests: { ignore: [/^\/exam(?:\/|$)/] } },
  async headers() {
    return [{ source: '/exam/:path*', headers: [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'X-Robots-Tag', value: 'noindex' },
    ] }];
  },
  poweredByHeader: false,
  distDir,
  // The container image's build asks for this; `next start`, which the E2E suites run, does not serve standalone output.
  ...(process.env.LMS_NEXT_OUTPUT === 'standalone' ? { output: 'standalone' as const } : {}),
  typescript: { tsconfigPath: 'tsconfig.e2e.json' },
  env: { IDAMBOX_LMS_COMPILED_THEME: theme },
  turbopack: { resolveAlias: turbopackAliases },
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, ...webpackAliases };
    return config;
  },
};
export default config;
