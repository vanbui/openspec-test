'use client';

import { fontVariableClassName } from '@lms-fonts';
import { compiledTheme } from '@/lib/theme/build-theme';
import '@lms-theme.css';
import './globals.css';
import { PublicFrame } from '@/components/shell/public-frame';
import { ApplicationErrorContent } from '@/components/shell/fallback-content';

/**
 * Global error (UIX-03, P10-10): replaces the root layout when it fails, so it supplies its own document, theme,
 * fonts and styles and depends on no provider. The error itself is never shown.
 */
export default function GlobalError() {
  return <html lang="en" data-theme={compiledTheme()} className={fontVariableClassName}>
    <head><title>Something went wrong | IdamBox LMS</title></head>
    <body><PublicFrame width="compact"><ApplicationErrorContent /></PublicFrame></body>
  </html>;
}
