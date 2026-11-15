import type { Metadata } from 'next';
import { fontVariableClassName } from '@lms-fonts';
import { compiledTheme } from '@/lib/theme/build-theme';
import '@lms-theme.css';
import './globals.css';
import { ValidationConfig } from '@/lib/validation/client-config';
import bprotonIcon from '@/lib/theme/bproton-icon.png';

// CSRM's app/icon.png, linked only in BProton builds: Next's icon file convention
// cannot vary by theme, and EdBright has no icon of its own yet.
export const metadata: Metadata = {
  title: 'IdamBox LMS',
  description: 'IdamBox learning workspace',
  ...(compiledTheme() === 'bproton' ? { icons: { icon: { url: bprotonIcon.src, type: 'image/png' } } } : {}),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme={compiledTheme()} className={fontVariableClassName}>
      <body><ValidationConfig />{children}</body>
    </html>
  );
}
