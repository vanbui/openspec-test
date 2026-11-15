import type { DocxParseWarningCode } from './types';
const SEPARATOR_CLASS = '[\\s·|,;/]';
const TYPE_PATTERN = new RegExp(`(?:^|${SEPARATOR_CLASS})(single|multiple|multi)(?:\\s+choice)?(?=$|${SEPARATOR_CLASS})`, 'i');
const NUMBER_SOURCE = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
const POINTS_PATTERN = new RegExp(`(?:^|${SEPARATOR_CLASS})(?:points?\\s*[:：]?\\s*(${NUMBER_SOURCE})|(${NUMBER_SOURCE})\\s*(?:pts?|points?))(?=$|${SEPARATOR_CLASS})`, 'i');
const DIFFICULTY_PATTERN = new RegExp(`(?:^|${SEPARATOR_CLASS})(?:difficulty|diff)\\s*[:：]?\\s*(${NUMBER_SOURCE})(?=$|${SEPARATOR_CLASS})`, 'i');
const SEPARATORS_ONLY_PATTERN = new RegExp(`^${SEPARATOR_CLASS}*$`);
const DEFAULT_POINTS = 1;
const MIN_DIFFICULTY = 1;
const MAX_DIFFICULTY = 5;
const MAX_POINTS = 2147483647;
interface LocalWarning {
    code: DocxParseWarningCode;
    message: string;
}
export interface ParsedAttributes {
    declaredType: 'single' | 'multiple' | null;
    points: number;
    difficulty: number | null;
    warnings: LocalWarning[];
}
const MAX_ATTRIBUTE_CHARS = 512;
interface RuleMatch {
    start: number;
    end: number;
    value: string;
}
function findMatches(pattern: RegExp, text: string): RuleMatch[] {
    const scanner = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    const matches: RuleMatch[] = [];
    let match: RegExpExecArray | null;
    while ((match = scanner.exec(text)) !== null) {
        if (match[0].length === 0) {
            break;
        }
        let value: string = "";
        for (let group = 1; group < match.length; group++) {
            if (match[group] !== undefined) {
                value = match[group];
                break;
            }
        }
        matches.push({ start: match.index, end: match.index + match[0].length, value });
    }
    return matches;
}
export function parseAttributes(attributes: string): ParsedAttributes {
    const warnings: LocalWarning[] = [];
    const raw = typeof attributes === 'string' ? attributes : '';
    const text = raw.length > MAX_ATTRIBUTE_CHARS ? raw.slice(0, MAX_ATTRIBUTE_CHARS) : raw;
    const overflow = raw.length - text.length;
    const rules = [
        { label: 'question type', matches: findMatches(TYPE_PATTERN, text) },
        { label: 'points', matches: findMatches(POINTS_PATTERN, text) },
        { label: 'difficulty', matches: findMatches(DIFFICULTY_PATTERN, text) },
    ];
    const claimed: RuleMatch[] = [];
    const accepted: RuleMatch[][] = [];
    for (const rule of rules) {
        const kept = rule.matches.filter((candidate) => !claimed.some((taken) => overlaps(candidate, taken)));
        accepted.push(kept);
        claimed.push(...kept);
        if (kept.length > 1) {
            warnings.push({
                code: 'unknown-attribute',
                message: `The ${rule.label} attribute is declared ${kept.length} times; the first value was used and the rest were ignored.`,
            });
        }
    }
    const leftover = removeRanges(text, claimed).trim();
    if (leftover !== '' && !SEPARATORS_ONLY_PATTERN.test(leftover)) {
        warnings.push({
            code: 'unknown-attribute',
            message: `Unrecognised attribute text ${JSON.stringify(leftover)} was ignored.`,
        });
    }
    if (overflow > 0) {
        warnings.push({
            code: 'unknown-attribute',
            message: `The attribute text is longer than ${MAX_ATTRIBUTE_CHARS} characters; the final ${overflow} were ignored.`,
        });
    }
    return {
        declaredType: parseDeclaredType(valuesOf(accepted[0])),
        points: parsePoints(valuesOf(accepted[1]), warnings),
        difficulty: parseDifficulty(valuesOf(accepted[2]), warnings),
        warnings,
    };
}
function valuesOf(matches: readonly RuleMatch[]): string[] {
    return matches.length === 0 ? [] : [matches[0].value];
}
function overlaps(left: RuleMatch, right: RuleMatch): boolean {
    return left.start < right.end && right.start < left.end;
}
function removeRanges(text: string, ranges: readonly RuleMatch[]): string {
    if (ranges.length === 0) {
        return text;
    }
    const ordered = ranges.slice().sort((left, right) => left.start - right.start);
    const pieces: string[] = [];
    let cursor = 0;
    for (const range of ordered) {
        pieces.push(text.slice(cursor, range.start), ' ');
        cursor = range.end;
    }
    pieces.push(text.slice(cursor));
    return pieces.join('');
}
function parseDeclaredType(values: readonly string[]): 'single' | 'multiple' | null {
    if (values.length === 0) {
        return null;
    }
    return values[0].toLowerCase() === 'single' ? 'single' : 'multiple';
}
function parsePoints(values: readonly string[], warnings: LocalWarning[]): number {
    if (values.length === 0) {
        return DEFAULT_POINTS;
    }
    const parsed = Number(values[0]);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_POINTS) {
        warnings.push({
            code: 'invalid-points',
            message: `Points must be a whole number from 0 to ${MAX_POINTS}; ${JSON.stringify(values[0])} was ignored and ${DEFAULT_POINTS} used instead.`,
        });
        return DEFAULT_POINTS;
    }
    return parsed;
}
function parseDifficulty(values: readonly string[], warnings: LocalWarning[]): number | null {
    if (values.length === 0) {
        return null;
    }
    const parsed = Number(values[0]);
    if (!isFinite(parsed) || Math.floor(parsed) !== parsed || parsed < MIN_DIFFICULTY || parsed > MAX_DIFFICULTY) {
        warnings.push({
            code: 'invalid-difficulty',
            message: `Difficulty must be a whole number from ${MIN_DIFFICULTY} to ${MAX_DIFFICULTY}; ${JSON.stringify(values[0])} was ignored.`,
        });
        return null;
    }
    return parsed;
}
