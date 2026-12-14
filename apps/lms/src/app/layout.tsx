import type { Metadata } from 'next';
import { fontVariableClassName } from '@lms-fonts';
import { compiledTheme } from '@/lib/theme/build-theme';
import '@lms-theme.css';
import './globals.css';
import { ValidationConfig } from '@/lib/validation/client-config';

// QA-06 (LUAT-057): both themes serve the IdamBox product icon as /favicon.ico (public/favicon.ico wraps
// lib/theme/bproton-icon.png). EdBright has no icon of its own yet.
export const metadata: Metadata = {
  title: 'IdamBox LMS',
  description: 'IdamBox learning workspace',
  icons: { icon: { url: '/favicon.ico', type: 'image/x-icon' } },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme={compiledTheme()} className={fontVariableClassName}>
      <body><ValidationConfig />{children}</body>
    </html>
  );
}
