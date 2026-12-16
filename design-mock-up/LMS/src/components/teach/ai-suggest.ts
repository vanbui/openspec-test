import { leoWriting, variants, zaraWriting, type Essay } from '@/lib/seed-content';
import { applyFixes, wordCount } from '@/lib/scoring';
import type { Homework } from '@/lib/types';
import { changeCount, diffWords } from './diff';

/*
  The mock's "AI": a suggestion derived from the essay itself, so every
  submission gets one that reads plausibly. Feedback is a short strengths and
  next-steps note, the correction is the essay with small fixes, and the
  rubric sits one tier below the top on every criterion.
*/

const known: Essay[] = [
  ...Object.values(variants).flat(),
  ...Object.values(zaraWriting),
  ...Object.values(leoWriting),
];

const RULES: [RegExp, string][] = [
  [/\balot\b/g, 'a lot'],
  [/\b(should|could|would) of\b/g, '$1 have'],
  [/\bdont\b/g, 'don’t'],
  [/\bcant\b/g, 'can’t'],
  [/\bdidnt\b/g, 'didn’t'],
  [/\bdoesnt\b/g, 'doesn’t'],
  [/\bisnt\b/g, 'isn’t'],
  [/\bim\b/g, 'I’m'],
  [/(^|[\s("“])i(?=[\s,.!?;:'’])/g, '$1I'],
  [/[ \t]{2,}/g, ' '],
  [/ +([,.!?;:])/g, '$1'],
];

/** The essay with small, safe fixes */
export function tidy(text: string) {
  const fixes = known.find((e) => e.text === text)?.fixes ?? [];
  let out = applyFixes(text, fixes);
  for (const [re, to] of RULES) out = out.replace(re, to);
  out = out.replace(/([.!?]["”]?\s+)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
  out = out.replace(/^(\s*)([a-z])/, (_, a: string, b: string) => a + b.toUpperCase());
  if (/[A-Za-z]$/.test(out.trimEnd())) out = `${out.trimEnd()}.`;
  return out;
}

const short = (s: string, n = 64) => {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  return `${t.slice(0, n).replace(/\s+\S*$/, '')}…`;
};

const sentences = (text: string) => text.replace(/\n+/g, ' ').match(/[^.!?]+[.!?]+["”]?/g)?.map((s) => s.trim()) ?? [text.trim()];

export function suggestionFor(hw: Homework, text: string, firstName: string) {
  const correction = tidy(text);
  const fixes = changeCount(diffWords(text, correction));
  const all = sentences(text);
  const words = wordCount(text);
  const paras = text.split(/\n{2,}/).filter((p) => p.trim()).length;

  const image = all.find((s) => /\b(like a|like the|like two|as [a-z]+ as)\b/i.test(s));
  const question = all.find((s) => s.endsWith('?'));
  const dialogue = /["“][^"”]{3,}["”]/.test(text);

  const strengths = [`your opening, “${short(all[0] ?? text, 56)}”, sets up the piece clearly`];
  if (image) strengths.push(`the image “${short(image, 56)}” helps the reader picture it`);
  else if (question) strengths.push(`the question “${short(question, 56)}” pulls the reader in`);
  else if (dialogue) strengths.push('the dialogue lets the reader hear the character');
  else if (paras >= 3) strengths.push('each paragraph has a clear job, so the piece is easy to follow');
  else strengths.push('you answer the task directly and stay on topic');

  const target = [...hw.criteria].sort(
    (a, b) => Math.max(...b.tiers.map((t) => t.points)) - Math.max(...a.tiers.map((t) => t.points)),
  )[0];
  const top = target ? [...target.tiers].sort((a, b) => b.points - a.points)[0] : null;
  const steps: string[] = [];
  if (target && top) steps.push(`Aim for the top tier in ${target.name}: ${top.description.charAt(0).toLowerCase()}${top.description.slice(1)}.`);
  if (hw.words && words < hw.words[0]) steps.push(`Add detail: this is ${words} words, under the ${hw.words[0]}–${hw.words[1]} word guide.`);
  if (fixes) steps.push(`Read the correction: it fixes ${fixes === 1 ? 'one small error' : `${fixes} small errors`} in spelling and punctuation.`);
  else steps.push('Read your work aloud once more to check the punctuation.');

  const feedback = `Strengths: ${firstName}, ${strengths[0]}, and ${strengths[1]}.\n\nNext steps: ${steps.join(' ')}`;

  const rubric: Record<string, number> = {};
  for (const c of hw.criteria) {
    const pts = c.tiers.map((t) => t.points).sort((a, b) => a - b);
    rubric[c.id] = pts[Math.max(0, pts.length - 2)];
  }
  return { feedback, correction, rubric };
}
