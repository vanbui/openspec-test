// @ts-expect-error The shared JavaScript package has no declaration export.
import { resolveLmsTheme } from '@idambox/design-tokens/theme';

export type LmsTheme = 'edbright' | 'bproton';

export function selectBuildTheme(value: string | undefined): LmsTheme {
  return resolveLmsTheme(value) as LmsTheme;
}

/** Next replaces this expression with the validated configuration-time literal. */
export function compiledTheme(): LmsTheme {
  const value = process.env.IDAMBOX_LMS_COMPILED_THEME;
  if (value === undefined) throw new Error('The compiled LMS theme is missing.');
  return selectBuildTheme(value);
}

// The default build aliases its font module here, so it imports no font assets.
export const fontVariableClassName = '';
