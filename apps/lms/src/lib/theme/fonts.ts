import localFont from 'next/font/local';

// Existing repository assets; this module is selected only for BProton builds.
export const jakarta = localFont({
  src: [
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-jakarta',
  display: 'swap',
  preload: true,
  adjustFontFallback: 'Arial',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
});

const jakartaLatinExt = localFont({
  src: [
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-latin-ext-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-latin-ext-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-latin-ext-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-jakarta-latin-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
});

const jakartaVietnamese = localFont({
  src: [
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-vietnamese-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-vietnamese-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../../../csrm/app/fonts/plus-jakarta-sans-vietnamese-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-jakarta-vietnamese',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
    },
  ],
});

export const instrument = localFont({
  src: [{ path: '../../../../csrm/app/fonts/instrument-serif-latin-400-normal.woff2', weight: '400', style: 'normal' }],
  variable: '--font-instrument',
  display: 'swap',
  preload: true,
  adjustFontFallback: 'Times New Roman',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
});

const instrumentLatinExt = localFont({
  src: [{ path: '../../../../csrm/app/fonts/instrument-serif-latin-ext-400-normal.woff2', weight: '400', style: 'normal' }],
  variable: '--font-instrument-latin-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
});

// IBM Plex Mono, as CSRM loads it: without these variables semantic.css's --font-mono is invalid in BProton builds
// and mono text (micro-labels, the test timer) falls back to the inherited sans face.
export const plexMono = localFont({
  src: [
    { path: '../../../../csrm/app/fonts/ibm-plex-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../../../csrm/app/fonts/ibm-plex-mono-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-plex-mono',
  display: 'swap',
  preload: false,
  adjustFontFallback: 'Arial',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
});

const plexMonoLatinExt = localFont({
  src: [
    { path: '../../../../csrm/app/fonts/ibm-plex-mono-latin-ext-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../../../csrm/app/fonts/ibm-plex-mono-latin-ext-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-plex-mono-latin-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
});

const plexMonoVietnamese = localFont({
  src: [
    { path: '../../../../csrm/app/fonts/ibm-plex-mono-vietnamese-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../../../csrm/app/fonts/ibm-plex-mono-vietnamese-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-plex-mono-vietnamese',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
    },
  ],
});

/** Selected body, display and mono families, including language companions. */
export const fontVariableClassName = [
  jakarta.variable,
  jakartaLatinExt.variable,
  jakartaVietnamese.variable,
  instrument.variable,
  instrumentLatinExt.variable,
  plexMono.variable,
  plexMonoLatinExt.variable,
  plexMonoVietnamese.variable,
].join(' ');
