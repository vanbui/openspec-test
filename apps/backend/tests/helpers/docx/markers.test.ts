import { describe, it } from "node:test";
import { expect } from "./expect";
import type { DocxParagraph } from '../../../src/lms/docx/extract';
import { findFirstMarker, matchMarker } from '../../../src/lms/docx/markers';
describe('matchMarker', () => {
    it('matches PASSAGE with 【 】 brackets', () => {
        expect(matchMarker('【PASSAGE】')).toEqual({ kind: 'passage', attributes: '' });
    });
    it('matches PASSAGE with [ ] brackets', () => {
        expect(matchMarker('[PASSAGE]')).toEqual({ kind: 'passage', attributes: '' });
    });
    it('matches QUESTION as standalone-question with 【 】 brackets', () => {
        expect(matchMarker('【QUESTION】')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
    it('matches QUESTION as standalone-question with [ ] brackets', () => {
        expect(matchMarker('[QUESTION]')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
    it('matches Q as standalone-question with 【 】 brackets', () => {
        expect(matchMarker('【Q】')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
    it('matches Q as standalone-question with [ ] brackets', () => {
        expect(matchMarker('[Q]')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
    it('matches PQUESTION as passage-question with 【 】 brackets', () => {
        expect(matchMarker('【PQUESTION】')).toEqual({ kind: 'passage-question', attributes: '' });
    });
    it('matches PQUESTION as passage-question with [ ] brackets', () => {
        expect(matchMarker('[PQUESTION]')).toEqual({ kind: 'passage-question', attributes: '' });
    });
    it('matches PQ as passage-question with 【 】 brackets', () => {
        expect(matchMarker('【PQ】')).toEqual({ kind: 'passage-question', attributes: '' });
    });
    it('matches PQ as passage-question with [ ] brackets', () => {
        expect(matchMarker('[PQ]')).toEqual({ kind: 'passage-question', attributes: '' });
    });
    it('is case-insensitive for 【question】', () => {
        expect(matchMarker('【question】')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
    it('is case-insensitive for mixed-case 【QuEsTiOn】', () => {
        expect(matchMarker('【QuEsTiOn】')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
    it('is case-insensitive for [pq]', () => {
        expect(matchMarker('[pq]')).toEqual({ kind: 'passage-question', attributes: '' });
    });
    it('is case-insensitive for [Q]', () => {
        expect(matchMarker('[Q]')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
    it('captures attributes text after the marker, including a pipe-separated example', () => {
        expect(matchMarker('【PQUESTION】 single | 1 pt')).toEqual({
            kind: 'passage-question',
            attributes: 'single | 1 pt',
        });
    });
    it('does not read PQUESTION as QUESTION (collision guard)', () => {
        const pquestion = matchMarker('【PQUESTION】');
        const question = matchMarker('【QUESTION】');
        expect(pquestion?.kind).toBe('passage-question');
        expect(question?.kind).toBe('standalone-question');
        expect(pquestion?.kind).not.toBe(question?.kind);
    });
    it('does not read PQ as Q (collision guard)', () => {
        const pq = matchMarker('【PQ】');
        const q = matchMarker('【Q】');
        expect(pq?.kind).toBe('passage-question');
        expect(q?.kind).toBe('standalone-question');
        expect(pq?.kind).not.toBe(q?.kind);
    });
    it('returns null for a non-marker bracketed word [ANSWER]', () => {
        expect(matchMarker('[ANSWER]')).toBeNull();
    });
    it('returns null for a non-marker bracketed word [x]', () => {
        expect(matchMarker('[x]')).toBeNull();
    });
    it('returns null for plain text with no marker', () => {
        expect(matchMarker('just some plain text')).toBeNull();
    });
    it('returns null for an empty string', () => {
        expect(matchMarker('')).toBeNull();
    });
    it('returns null for a non-string input', () => {
        expect(matchMarker(undefined as unknown as string)).toBeNull();
    });
    it('tolerates whitespace inside 【 PQ 】 brackets', () => {
        expect(matchMarker('【 PQ 】')).toEqual({ kind: 'passage-question', attributes: '' });
    });
    it('tolerates whitespace inside [ q ] brackets', () => {
        expect(matchMarker('[ q ]')).toEqual({ kind: 'standalone-question', attributes: '' });
    });
});
describe('findFirstMarker', () => {
    function paragraph(text: string): DocxParagraph {
        return { index: 1, inlines: [], text, allBold: false, isListItem: false } as DocxParagraph;
    }
    it('returns the index of the first paragraph whose text matches a marker', () => {
        const paragraphs = [paragraph('intro text'), paragraph('more text'), paragraph('【QUESTION】')];
        expect(findFirstMarker(paragraphs)).toBe(2);
    });
    it('returns -1 when no paragraph matches a marker', () => {
        const paragraphs = [paragraph('intro text'), paragraph('more text')];
        expect(findFirstMarker(paragraphs)).toBe(-1);
    });
});
