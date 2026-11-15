/** Build-time LMS choices; consumers import the matching package CSS export. */
export const LMS_THEME_NAMES = Object.freeze(['edbright', 'bproton']);

export const LMS_THEME_CSS_PATHS = Object.freeze({
  edbright: '@idambox/design-tokens/edbright.css',
  bproton: '@idambox/design-tokens/bproton.css',
});

/** Pass IDAMBOX_LMS_THEME explicitly; importing this module reads no environment. */
export function resolveLmsTheme(value) {
  if (value === undefined) return 'edbright';
  if (value === 'edbright' || value === 'bproton') return value;
  throw new Error('IDAMBOX_LMS_THEME must be edbright or bproton.');
}
