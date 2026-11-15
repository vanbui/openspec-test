import { warn, type BuildState } from './build-state';
import type { DocxParagraph } from './extract';
const TITLE_PATTERN = /^\s*test\s*title\s*[:：]\s*([\s\S]*)$/i;
const DURATION_PATTERN = /^\s*duration\s*(?:\(\s*min(?:ute)?s?\.?\s*\))?\s*[:：]\s*([\s\S]*)$/i;
const DURATION_VALUE_PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:min(?:ute)?s?\.?)?$/i;
const SECONDS_PER_MINUTE = 60;
const MAX_DURATION_SECONDS = 24 * 60 * 60;
export interface ParsedHeader {
    title: string;
    durationSeconds: number;
}
export function parseHeader(state: BuildState, paragraphs: readonly DocxParagraph[]): ParsedHeader {
    let title: string | null = null;
    let durationSeconds: number | null = null;
    for (const paragraph of paragraphs) {
        const text = paragraph.text;
        if (text.trim() === '') {
            continue;
        }
        const titleMatch = TITLE_PATTERN.exec(text);
        if (titleMatch !== null) {
            if (title === null) {
                title = titleMatch[1].trim();
            }
            else {
                warn(state, 'text-outside-block', 'A second test-title line was ignored.', paragraph.index);
            }
            continue;
        }
        const durationMatch = DURATION_PATTERN.exec(text);
        if (durationMatch !== null) {
            if (durationSeconds === null) {
                durationSeconds = parseDurationSeconds(state, durationMatch[1], paragraph.index);
            }
            else {
                warn(state, 'text-outside-block', 'A second duration line was ignored.', paragraph.index);
            }
            continue;
        }
        warn(state, 'text-outside-block', 'Text before the first block marker was ignored.', paragraph.index);
    }
    if (title === null || title === '') {
        warn(state, 'missing-title', 'The document has no `Test title:` line.');
        title = '';
    }
    if (durationSeconds === null) {
        warn(state, 'missing-duration', 'The document has no `Duration (min):` line.');
        durationSeconds = 0;
    }
    return { title, durationSeconds };
}
function parseDurationSeconds(state: BuildState, rawValue: string, paragraphIndex: number): number {
    const value = rawValue.trim();
    const match = DURATION_VALUE_PATTERN.exec(value);
    const minutes = match === null ? NaN : Number(match[1]);
    const seconds = Math.round(minutes) * SECONDS_PER_MINUTE;
    if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds > MAX_DURATION_SECONDS) {
        warn(state, 'invalid-duration', `The duration ${JSON.stringify(value)} is not a positive number of minutes up to ${MAX_DURATION_SECONDS / SECONDS_PER_MINUTE}; 0 was used instead.`, paragraphIndex);
        return 0;
    }
    return seconds;
}
