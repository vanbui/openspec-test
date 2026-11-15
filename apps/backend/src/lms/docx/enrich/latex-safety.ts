export const FORBIDDEN_LATEX_DELIMITERS: readonly string[] = ['\\(', '\\)', '\\[', '\\]'];
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
export function hasControlCharacters(value: string): boolean {
    return CONTROL_CHARACTER_PATTERN.test(value);
}
export function hasForbiddenLatexDelimiter(value: string): boolean {
    return FORBIDDEN_LATEX_DELIMITERS.some((delimiter) => value.includes(delimiter));
}
