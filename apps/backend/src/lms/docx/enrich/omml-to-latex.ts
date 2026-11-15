import { MathMLToLaTeX } from 'mathml-to-latex';
const SaxonJS = require('saxon-js') as { transform: (options: Record<string, unknown>) => { principalResult?: unknown }; getPlatform: () => Record<string, unknown> };
import { hasControlCharacters, hasForbiddenLatexDelimiter } from './latex-safety';
export interface OmmlConversion {
    latex: string | null;
    error?: string;
}
import compiledStylesheet from './omml/omml2mml.sef.json';
export const MAX_OMML_XML_LENGTH = 20000;
export const MAX_LATEX_LENGTH = 4000;
function rejection(reason: string): OmmlConversion {
    return { latex: null, error: `Formula could not be transcribed: ${reason}.` };
}
function normaliseLatex(latex: string): string {
    return latex.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}
export function ommlToLatex(ommlXml: string): OmmlConversion {
    if (typeof ommlXml !== 'string' || ommlXml.trim() === '') {
        return rejection('no equation markup to transcribe');
    }
    if (ommlXml.length > MAX_OMML_XML_LENGTH) {
        return rejection('equation markup exceeds the size limit');
    }
    if (/<!DOCTYPE|<!ENTITY|<\?/i.test(ommlXml)) return rejection('external declarations are forbidden');
    let mathml: string;
    const platform = SaxonJS.getPlatform();
    const blocked = ['readFile', 'resource', 'resourcePromise', 'makeHttpRequest', 'writeFileAsync', 'writeFileSync'];
    const saved = blocked.map(key => platform[key]);
    const refuse = () => { throw new Error('External resources are disabled'); };
    blocked.forEach(key => { platform[key] = refuse; });
    try {
        const result = SaxonJS.transform({
            stylesheetInternal: compiledStylesheet,
            sourceText: ommlXml,
            destination: 'serialized',
        });
        mathml = typeof result?.principalResult === 'string' ? result.principalResult : '';
    }
    catch {
        return rejection('equation markup could not be parsed');
    }
    finally { blocked.forEach((key, index) => { platform[key] = saved[index]; }); }
    if (mathml.trim() === '') {
        return rejection('equation produced no content');
    }
    let latex: string;
    try {
        latex = MathMLToLaTeX.convert(mathml);
    }
    catch {
        return rejection('equation structure is not supported');
    }
    const normalised = normaliseLatex(typeof latex === 'string' ? latex : '');
    if (normalised === '') {
        return rejection('equation produced no content');
    }
    if (normalised.length > MAX_LATEX_LENGTH) {
        return rejection('transcribed equation exceeds the size limit');
    }
    if (hasForbiddenLatexDelimiter(normalised)) {
        return rejection('transcribed equation contains an unsupported delimiter');
    }
    if (hasControlCharacters(normalised)) {
        return rejection('transcribed equation contains unsupported characters');
    }
    return { latex: normalised };
}
