import { campuses, classes, people, subjectLevels, topics } from './seed-reference';
import {
  aiSample,
  feedbackPool,
  leoFeedback,
  leoWriting,
  passages,
  questions,
  variants,
  zaraFeedback,
  zaraWriting,
  type Essay,
} from './seed-content';
import { applyFixes, rubricScore, scoreAnswers } from './scoring';
import { addDays, TODAY } from './format';
import type {
  Announcement,
  Attempt,
  Attendance,
  AbsenceReason,
  Class,
  Consent,
  Criterion,
  DB,
  Homework,
  Marking,
  Material,
  Module,
  PracticeItem,
  Session,
  Submission,
  Test,
  Video,
} from './types';

/* ---------- Helpers ---------- */

const NOW = TODAY.getTime();

/** Centre time: AEDT from 4 Oct 2026, AEST before (and before 5 Apr 2026, AEDT) */
const offset = (key: string) => (key >= '2026-10-04' || key < '2026-04-05' ? '+11:00' : '+10:00');
export const at = (key: string, hm = '09:00') => new Date(`${key}T${hm}:00${offset(key)}`).toISOString();
const plusMin = (iso: string, min: number) => new Date(new Date(iso).getTime() + min * 60000).toISOString();
const before = (iso: string) => new Date(iso).getTime() < NOW;

const sydHour = (ms: number) =>
  Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Australia/Sydney' }).format(ms));
/** Students don't submit at 3 am: move a small-hours time back to about 9 pm the evening before (never later, so nothing turns late) */
function waking(ms: number) {
  const h = sydHour(ms);
  if (h < 7) return ms - (h + 3) * 3600000;
  if (h >= 23) return ms - 2 * 3600000;
  return ms;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
/** Deterministic 0–1 for a key */
function rand(s: string) {
  let a = hash(s);
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(arr: T[], key: string) => arr[Math.floor(rand(key) * arr.length)];

const ability = (id: string) =>
  id === 's-zara' || id === 's-leo' ? 0.8 : id === 's-hamish-walker' ? 0.45 : 0.55 + rand(`ab${id}`) * 0.4;

const cls = (id: string) => classes.find((c) => c.id === id)!;
const firstName = (id: string) => people.find((p) => p.id === id)!.firstName;
const sid = (name: string) => `s-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`;

/* ---------- Modules, materials, videos ---------- */

const mod = (
  id: string,
  classId: string,
  order: number,
  title: string,
  type: Module['type'],
  start: string,
  end: string,
  description: string,
): Module => ({ id, classId, order, title, type, start: at(start), end: at(end, '18:00'), description });

const modules: Module[] = [
  mod('mo-en8-1', 'cl-en8', 1, 'Persuasive writing', 'LESSON', '2026-10-12', '2026-11-01', 'Claims, evidence and the devices that make an argument land.'),
  mod('mo-en8-2', 'cl-en8', 2, 'Poetry and imagery', 'LESSON', '2026-11-02', '2026-11-15', 'Reading poems closely and borrowing their tools for our own descriptions.'),
  mod('mo-en8-3', 'cl-en8', 3, 'Reading test', 'TEST', '2026-11-16', '2026-11-22', 'A 40-minute reading test on an unseen passage.'),
  mod('mo-en8-4', 'cl-en8', 4, 'Narrative writing', 'LESSON', '2026-11-23', '2026-12-13', 'Openings that hook, characters that breathe, endings that surprise.'),
  mod('mo-en8-5', 'cl-en8', 5, 'End-of-term test', 'TEST', '2026-12-07', '2026-12-19', 'Everything from this term, online, plus a short spoken task in class.'),
  mod('mo-ma8-1', 'cl-ma8', 1, 'Linear equations', 'LESSON', '2026-10-12', '2026-11-08', 'Solving one- and two-step equations, then writing our own.'),
  mod('mo-ma8-2', 'cl-ma8', 2, 'Ratios and rates', 'LESSON', '2026-11-09', '2026-12-06', 'Simplifying and sharing in a ratio; speed and best buys.'),
  mod('mo-ma8-3', 'cl-ma8', 3, 'Percentages', 'LESSON', '2026-12-07', '2026-12-19', 'Percentages of amounts, discounts and charts.'),
  mod('mo-sc8-1', 'cl-sc8', 1, 'Cells and body systems', 'LESSON', '2026-07-20', '2026-09-26', 'From cells to systems, with a first proper lab report.'),
  mod('mo-en5-1', 'cl-en5', 1, 'Describing places', 'LESSON', '2026-10-12', '2026-11-08', 'Using our senses and describing words.'),
  mod('mo-en5-2', 'cl-en5', 2, 'Reading and responding', 'LESSON', '2026-11-09', '2026-12-06', 'Finding the main idea and saying what we think of a book.'),
  mod('mo-en5-3', 'cl-en5', 3, 'Persuasive letters', 'LESSON', '2026-12-07', '2026-12-19', 'Writing a letter that changes someone’s mind.'),
  mod('mo-ma5-1', 'cl-ma5', 1, 'Fractions and decimals', 'LESSON', '2026-10-12', '2026-12-19', 'Equivalent fractions, adding fractions, and tenths and hundredths.'),
  mod('mo-en10-1', 'cl-en10', 1, 'Macbeth', 'LESSON', '2026-10-12', '2026-11-22', 'Power, guilt and the supernatural, act by act.'),
  mod('mo-en10-2', 'cl-en10', 2, 'Unseen poetry', 'LESSON', '2026-11-23', '2026-12-19', 'A reading routine for poems you have never seen before.'),
];

const mat = (id: string, moduleId: string, title: string, description: string, fileName: string, pages: number, sizeKb: number): Material => ({
  id,
  moduleId,
  classId: modules.find((m) => m.id === moduleId)!.classId,
  title,
  description,
  fileName,
  pages,
  sizeKb,
});

const materials: Material[] = [
  mat('mat-en8-1', 'mo-en8-1', 'Persuasive techniques', 'The devices we use: statistics, rhetorical questions, emotive language and more, each with an example.', 'persuasive-techniques.pdf', 4, 820),
  mat('mat-en8-2', 'mo-en8-2', 'Imagery toolkit', 'Simile, metaphor, personification and sensory detail, with examples from the poems we read.', 'imagery-toolkit.pdf', 6, 1240),
  mat('mat-en8-3', 'mo-en8-4', 'Story planner', 'Plan your narrative: hook, complication, climax and resolution.', 'story-planner.pdf', 2, 310),
  mat('mat-ma8-1', 'mo-ma8-1', 'Equations: worked examples', 'Twelve worked examples, from one-step to brackets on both sides.', 'equations-worked-examples.pdf', 8, 960),
  mat('mat-ma8-2', 'mo-ma8-2', 'Ratio tables', 'A quick way to scale ratios up and down.', 'ratio-tables.pdf', 3, 450),
  mat('mat-sc8-1', 'mo-sc8-1', 'Cell diagrams', 'Labelled plant and animal cells to learn from.', 'cell-diagrams.pdf', 5, 2100),
  mat('mat-en5-1', 'mo-en5-1', 'Describing words', 'A word bank for colours, sounds, smells and feelings.', 'describing-words.pdf', 2, 380),
  mat('mat-en5-2', 'mo-en5-3', 'How to write a letter', 'Layout, greeting, paragraphs and sign-off.', 'letter-writing.pdf', 2, 290),
  mat('mat-ma5-1', 'mo-ma5-1', 'Fraction wall', 'Halves to twelfths, lined up so you can compare them.', 'fraction-wall.pdf', 1, 240),
  mat('mat-en10-1', 'mo-en10-1', 'Macbeth: act by act', 'Summaries, key quotations and themes for each act.', 'macbeth-act-summaries.pdf', 12, 1680),
  mat('mat-en10-2', 'mo-en10-2', 'Unseen poetry: a reading routine', 'Four readings, four questions: a routine for any poem.', 'unseen-poetry-routine.pdf', 3, 520),
];

const vid = (
  id: string,
  moduleId: string,
  kind: Video['kind'],
  title: string,
  description: string,
  uploaded: string,
  minutes: number,
  status: Video['status'] = 'READY',
  chapters?: Video['chapters'],
): Video => ({
  id,
  moduleId,
  classId: modules.find((m) => m.id === moduleId)!.classId,
  kind,
  title,
  description,
  uploaded,
  durationSec: minutes * 60,
  status,
  chapters,
});

const videos: Video[] = [
  vid('vid-en8-1', 'mo-en8-1', 'RECORDING', 'Week 2 class: building an argument', 'The full class, including the rebuttal workshop.', at('2026-10-24', '11:40'), 88, 'READY', [
    { at: 0, title: 'Warm-up: spot the device' },
    { at: 780, title: 'Claim, reason, evidence' },
    { at: 2400, title: 'Writing a rebuttal' },
    { at: 4200, title: 'Homework briefing' },
  ]),
  vid('vid-en8-2', 'mo-en8-2', 'HOMEWORK_VIDEO', 'How to annotate a poem', 'Watch before you start “A place I know well”.', at('2026-11-03', '16:00'), 12),
  vid('vid-en8-3', 'mo-en8-4', 'RECORDING', 'Week 7 class: openings that hook', 'Five ways to start a story, and why most of us start too early.', at('2026-11-28', '11:20'), 85, 'READY', [
    { at: 0, title: 'Openings we liked' },
    { at: 1500, title: 'Start late, leave early' },
    { at: 3600, title: 'Planning “The door”' },
  ]),
  vid('vid-en8-4', 'mo-en8-4', 'HOMEWORK_VIDEO', 'Show, don’t tell', 'Nine minutes on revealing a character through action.', at('2026-11-30', '17:00'), 9),
  vid('vid-ma8-1', 'mo-ma8-2', 'RECORDING', 'Week 6 class: unit rates', 'Best buys and speed, with the worked examples from the board.', at('2026-11-18', '18:30'), 82),
  vid('vid-en5-1', 'mo-en5-2', 'RECORDING', 'Week 6 class: finding the main idea', 'Our reading routine for short stories.', at('2026-11-21', '13:00'), 80),
  vid('vid-en10-1', 'mo-en10-1', 'RECORDING', 'Week 5 class: Lady Macbeth', 'Act 1 scene 5 and Act 5 scene 1, side by side.', at('2026-11-12', '19:00'), 90),
  vid('vid-en10-2', 'mo-en10-2', 'RECORDING', 'Week 8 class: comparing poems', 'Uploaded after class.', at('2026-12-04', '08:10'), 88, 'UPLOADING'),
];

/* ---------- Writing homework ---------- */

const C = (id: string, name: string, description: string, tiers: [number, string][]): Criterion => ({
  id,
  name,
  description,
  tiers: tiers.map(([points, d]) => ({ points, description: d })),
});

const crLan = C('cr-lan', 'Language and punctuation', 'Accurate sentences and punctuation', [
  [0, 'Errors get in the way'],
  [2, 'Mostly accurate'],
  [3, 'Accurate and varied'],
]);
const crS5 = C('cr-s5', 'Sentences and punctuation', 'Capital letters, full stops and commas', [
  [0, 'Not yet'],
  [1, 'Mostly correct'],
  [2, 'Correct throughout'],
]);
const crExp = C('cr-exp', 'Expression', 'Formal, fluent and accurate', [
  [0, 'Errors get in the way'],
  [2, 'Mostly clear'],
  [3, 'Clear and formal'],
  [4, 'Fluent and precise'],
]);

const hw = (
  id: string,
  moduleId: string,
  title: string,
  writingType: string,
  prompt: string,
  opens: string,
  due: string,
  closes: string,
  criteria: Criterion[],
  words?: [number, number],
): Homework => ({
  id,
  moduleId,
  classId: modules.find((m) => m.id === moduleId)!.classId,
  title,
  writingType,
  prompt,
  opens,
  due,
  closes,
  criteria,
  words,
});

const homework: Homework[] = [
  hw('hw-en8-1', 'mo-en8-1', 'Should homework be banned?', 'Persuasive',
    'Write a persuasive piece arguing for or against this statement:\n\n**Homework should be banned for students under 14.**\n\nUse at least three devices from the techniques sheet, and finish with a call to action.',
    at('2026-10-17', '10:30'), at('2026-10-30', '18:00'), at('2026-11-06', '18:00'),
    [
      C('cr-arg', 'Argument', 'A clear position, held throughout', [[0, 'No clear position'], [2, 'Position stated, not developed'], [4, 'Convincing position with reasons']]),
      C('cr-evi', 'Evidence', 'Facts, examples and expert views', [[0, 'No evidence'], [2, 'Some evidence, loosely linked'], [3, 'Well-chosen evidence for each point']]),
      C('cr-dev', 'Persuasive devices', 'Rhetorical questions, emotive language, statistics', [[0, 'None used'], [1, 'One or two devices'], [2, 'A range, used for effect']]),
      crLan,
    ], [250, 400]),
  hw('hw-en8-2', 'mo-en8-2', 'A place I know well', 'Descriptive',
    'Describe a place you know well so that a reader feels they are standing in it.\n\nUse at least **three senses** and **two pieces of figurative language**.',
    at('2026-11-07', '10:30'), at('2026-11-13', '18:00'), at('2026-11-20', '18:00'),
    [
      C('cr-img', 'Imagery', 'Similes, metaphors and personification', [[0, 'Little imagery'], [2, 'Some imagery'], [4, 'Fresh, precise imagery throughout']]),
      C('cr-sen', 'Sensory detail', 'Sight, sound, smell, touch and taste', [[0, 'One sense'], [1, 'Two or three senses'], [2, 'Rich detail across the senses']]),
      C('cr-wrd', 'Word choice', 'Precise nouns, verbs and adjectives', [[0, 'Plain or repeated words'], [2, 'Some precise choices'], [3, 'Consistently precise']]),
      crLan,
    ], [200, 350]),
  hw('hw-en8-3', 'mo-en8-4', 'Character sketch', 'Character sketch',
    'Write a character sketch of someone you see often but don’t know well: a shopkeeper, a bus driver, a neighbour.\n\nShow their personality through what they **do** and **say**.',
    at('2026-11-28', '10:30'), at('2026-12-03', '18:00'), at('2026-12-10', '18:00'),
    [
      C('cr-cha', 'Characterisation', 'Appearance, actions, speech and thoughts', [[0, 'Only appearance'], [2, 'Two or more ways'], [4, 'A vivid, rounded character']]),
      C('cr-sdt', 'Show, don’t tell', 'Actions reveal personality', [[0, 'Mostly telling'], [2, 'Some showing'], [3, 'Showing throughout']]),
      crLan,
    ], [150, 300]),
  hw('hw-en8-4', 'mo-en8-4', 'Narrative: the door that wasn’t there', 'Narrative',
    'Write a short story that begins with a door that should not exist.\n\nPlan with the story planner first. Aim for a clear complication and an ending that surprises the reader.',
    at('2026-11-28', '10:30'), at('2026-12-09', '18:00'), at('2026-12-16', '18:00'),
    [
      C('cr-ide', 'Ideas and events', 'An engaging idea with a clear complication', [[0, 'Events are unclear'], [2, 'A clear sequence'], [4, 'Original and engaging']]),
      C('cr-str', 'Structure', 'Orientation, complication, resolution', [[0, 'No clear structure'], [2, 'Clear beginning, middle and end'], [3, 'Structure builds tension']]),
      C('cr-voi', 'Voice', 'A consistent narrator', [[0, 'Inconsistent'], [1, 'Mostly consistent'], [2, 'Distinct and consistent']]),
      crLan,
    ], [400, 700]),
  hw('hw-ma8-1', 'mo-ma8-2', 'Explain your method: best buy', 'Explanation',
    'Pack A is 500 g for $4.00. Pack B is 750 g for $5.25.\n\nWhich is the better buy? Explain your method in words and show every step.',
    at('2026-12-02', '18:00'), at('2026-12-09', '16:30'), at('2026-12-16', '16:30'),
    [
      C('cr-met', 'Method', 'A method that works', [[0, 'No method shown'], [2, 'Method partly works'], [3, 'Efficient, correct method']]),
      C('cr-wor', 'Working', 'Each step is shown', [[0, 'No working'], [1, 'Some steps shown'], [2, 'Every step shown']]),
      C('cr-ans', 'Answer and reasoning', 'A correct answer explained in words', [[0, 'Incorrect'], [1, 'Correct, not explained'], [2, 'Correct and explained']]),
    ]),
  hw('hw-sc8-1', 'mo-sc8-1', 'Lab report: osmosis', 'Lab report',
    'Write up the potato osmosis experiment with an aim, method, results and conclusion.',
    at('2026-08-21', '18:00'), at('2026-08-28', '18:00'), at('2026-09-04', '18:00'),
    [
      C('cr-lme', 'Method', 'A fair test with repeatable steps', [[0, 'Unclear'], [2, 'Mostly repeatable'], [3, 'Fair and repeatable']]),
      C('cr-res', 'Results', 'Measurements, clearly presented', [[0, 'Missing'], [2, 'Given in words'], [3, 'In a table with units']]),
      C('cr-con', 'Conclusion', 'Explains results with science ideas', [[0, 'Missing'], [2, 'States what happened'], [4, 'Explains why, using osmosis']]),
    ]),
  hw('hw-en5-1', 'mo-en5-1', 'My favourite place', 'Descriptive',
    'Write about your favourite place. What can you **see**, **hear** and **smell** there? Why do you like it?',
    at('2026-10-31', '12:30'), at('2026-11-06', '18:00'), at('2026-11-13', '18:00'),
    [
      C('cr-i5', 'Ideas', 'Interesting details about the place', [[0, 'Not yet'], [1, 'A few details'], [2, 'Good details'], [3, 'Rich, interesting details']]),
      C('cr-d5', 'Describing words', 'Adjectives and the senses', [[0, 'Not yet'], [1, 'Some describing words'], [2, 'Lots of well-chosen words']]),
      crS5,
    ], [80, 200]),
  hw('hw-en5-2', 'mo-en5-2', 'Book review', 'Review',
    'Write a review of a book you have read this term. Say what it is about (no spoilers!), what you thought of it, and who would enjoy it.',
    at('2026-11-28', '12:30'), at('2026-12-04', '18:00'), at('2026-12-11', '18:00'),
    [
      C('cr-sum', 'Summary', 'What the book is about, without spoilers', [[0, 'Not yet'], [1, 'Some of the story'], [2, 'A clear summary']]),
      C('cr-opi', 'Opinion and reasons', 'What you thought, and why', [[0, 'No opinion'], [1, 'Opinion only'], [2, 'Opinion with a reason'], [3, 'Opinion with several reasons']]),
      crS5,
    ], [80, 200]),
  hw('hw-en5-3', 'mo-en5-3', 'Letter to the principal', 'Persuasive letter',
    'Write a letter to your school principal asking for one change at school. Give at least two reasons.',
    at('2026-11-28', '12:30'), at('2026-12-11', '18:00'), at('2026-12-18', '18:00'),
    [
      C('cr-fmt', 'Letter layout', 'Greeting, paragraphs and sign-off', [[0, 'Not yet'], [1, 'Some parts'], [2, 'All parts']]),
      C('cr-rea', 'Reasons', 'Reasons that would convince the principal', [[0, 'No reasons'], [1, 'One reason'], [2, 'Two reasons'], [3, 'Three or more strong reasons']]),
      crS5,
    ], [80, 200]),
  hw('hw-en10-1', 'mo-en10-1', 'Essay: power in Macbeth', 'Analytical essay',
    '**How does Shakespeare present the corrupting effect of power in Macbeth?**\n\nRefer closely to at least three scenes, and consider how a Jacobean audience might have responded.',
    at('2026-11-05', '18:30'), at('2026-11-26', '18:00'), at('2026-12-03', '18:00'),
    [
      C('cr-the', 'Thesis', 'A clear, arguable answer to the question', [[0, 'No thesis'], [2, 'A general statement'], [4, 'A clear thesis'], [5, 'A sophisticated, sustained thesis']]),
      C('cr-ana', 'Analysis of evidence', 'Quotations explained, techniques named', [[0, 'Retells the plot'], [3, 'Some analysis'], [5, 'Detailed analysis'], [7, 'Perceptive analysis throughout']]),
      C('cr-ctx', 'Context', 'Jacobean beliefs and audience', [[0, 'None'], [2, 'Mentioned'], [3, 'Linked to the argument'], [4, 'Woven through the argument']]),
      crExp,
    ], [600, 900]),
  hw('hw-en10-2', 'mo-en10-2', 'Comparative paragraph', 'Comparative',
    'Compare how “Harbour, Early” and “Night Shift” present the city. Write one well-developed paragraph.',
    at('2026-12-03', '18:30'), at('2026-12-10', '18:00'), at('2026-12-17', '18:00'),
    [
      C('cr-cmp', 'Comparison', 'Similarities and differences, side by side', [[0, 'One poem only'], [2, 'Some comparison'], [4, 'Sustained comparison']]),
      C('cr-evd', 'Evidence', 'Quotations from both poems', [[0, 'None'], [2, 'From one poem'], [4, 'Well chosen, from both']]),
      crExp,
    ], [200, 300]),
];

/* ---------- Submissions ---------- */

type Plan = 'NONE' | 'DRAFT' | 'TO_MARK' | 'READY' | 'PUBLISHED';

/** Per homework: who is in which state. Unlisted students default to `rest`. */
const plans: Record<string, { rest: Plan; set: Record<string, Plan>; publishBase?: string }> = {
  'hw-en8-1': { rest: 'PUBLISHED', set: { 'Hamish Walker': 'NONE' }, publishBase: at('2026-11-06', '15:30') },
  'hw-en8-2': {
    rest: 'PUBLISHED',
    set: { 'Hamish Walker': 'READY', 'Sienna Lopez': 'READY', 'Yusuf Demir': 'TO_MARK' },
    publishBase: at('2026-12-01', '17:00'),
  },
  'hw-en8-3': {
    rest: 'TO_MARK',
    set: { "Grace O'Brien": 'DRAFT', 'Hamish Walker': 'NONE', 'Sienna Lopez': 'DRAFT', 'Yusuf Demir': 'DRAFT', 'Zara Ahmed': 'NONE' },
  },
  'hw-en8-4': {
    rest: 'NONE',
    set: {
      'Oliver Chen': 'TO_MARK', 'Noah Patel': 'TO_MARK', 'Chloe Taylor': 'TO_MARK',
      'Amelia Brown': 'DRAFT', 'Isla Nguyen': 'DRAFT', 'Ethan Wilson': 'DRAFT', 'Mia Rossi': 'DRAFT', 'Lucas Kim': 'DRAFT',
      'Zara Ahmed': 'DRAFT',
    },
  },
  'hw-ma8-1': { rest: 'NONE', set: { 'Oliver Chen': 'TO_MARK', 'Amelia Brown': 'TO_MARK', 'Noah Patel': 'DRAFT' } },
  'hw-sc8-1': { rest: 'PUBLISHED', set: {}, publishBase: at('2026-09-03', '16:00') },
  'hw-en5-1': { rest: 'PUBLISHED', set: {}, publishBase: at('2026-11-12', '16:30') },
  'hw-en5-2': {
    rest: 'TO_MARK',
    set: { 'Tom Nakamura': 'READY', 'Aria Hassan': 'NONE', 'Sam Kelly': 'NONE', 'Matilda Evans': 'NONE' },
  },
  'hw-en5-3': { rest: 'NONE', set: { 'Ava Martin': 'DRAFT', 'Lily Huang': 'DRAFT' } },
  'hw-en10-1': {
    rest: 'TO_MARK',
    set: {
      'Jasmine Wong': 'PUBLISHED', 'Daniel Murphy': 'PUBLISHED',
      'Priyanka Rao': 'READY', 'Liam Johnson': 'READY', 'Josh Mitchell': 'NONE',
    },
    publishBase: at('2026-12-02', '20:00'),
  },
  'hw-en10-2': {
    rest: 'NONE',
    set: { 'Jasmine Wong': 'TO_MARK', 'Priyanka Rao': 'TO_MARK', 'Omar Farouk': 'DRAFT', 'Emily Davies': 'DRAFT', 'Ryan Tan': 'DRAFT' },
  },
};

/* Rubric choices fixed for the demo people */
const fixedRubric: Record<string, Record<string, number>> = {
  'hw-en8-1|s-zara': { 'cr-arg': 4, 'cr-evi': 2, 'cr-dev': 1, 'cr-lan': 2 },
  'hw-en8-2|s-zara': { 'cr-img': 4, 'cr-sen': 2, 'cr-wrd': 2, 'cr-lan': 2 },
  'hw-sc8-1|s-zara': { 'cr-lme': 3, 'cr-res': 2, 'cr-con': 2 },
  'hw-en5-1|s-leo': { 'cr-i5': 2, 'cr-d5': 1, 'cr-s5': 2 },
  'hw-en8-1|s-mia-rossi': { 'cr-arg': 2, 'cr-evi': 3, 'cr-dev': 1, 'cr-lan': 2 },
};

const fixedPublished: Record<string, string> = {
  'hw-en8-1|s-zara': at('2026-11-06', '16:10'),
  'hw-en8-2|s-zara': at('2026-12-04', '16:15'),
  'hw-sc8-1|s-zara': at('2026-09-03', '16:40'),
  'hw-en5-1|s-leo': at('2026-11-12', '17:00'),
};

function rubricFor(h: Homework, studentId: string) {
  const fixed = fixedRubric[`${h.id}|${studentId}`];
  if (fixed) return fixed;
  const ab = ability(studentId);
  const r: Record<string, number> = {};
  for (const c of h.criteria) {
    const pts = c.tiers.map((t) => t.points).sort((a, b) => a - b);
    const idx = Math.max(0, Math.min(pts.length - 1, Math.round(ab * (pts.length - 1) + (rand(`${h.id}${c.id}${studentId}`) - 0.5) * 1.2)));
    r[c.id] = pts[idx];
  }
  return r;
}

function essayFor(h: Homework, studentId: string): Essay {
  if (studentId === 's-zara' && zaraWriting[h.id]) return zaraWriting[h.id];
  if (studentId === 's-leo' && leoWriting[h.id]) return leoWriting[h.id];
  const pool = variants[h.id] ?? [{ text: 'My answer is attached below.', fixes: [] }];
  return pool[hash(h.id + studentId) % pool.length];
}

function feedbackFor(h: Homework, studentId: string) {
  if (studentId === 's-zara' && zaraFeedback[h.id]) return zaraFeedback[h.id];
  if (studentId === 's-leo' && leoFeedback[h.id]) return leoFeedback[h.id];
  return `${firstName(studentId)}, ${pick(feedbackPool, h.id + studentId).replace(/^./, (c) => c.toLowerCase())}`;
}

const submissions: Submission[] = [];

for (const h of homework) {
  const c = cls(h.classId);
  const plan = plans[h.id];
  const tutor = c.tutorIds[0];
  let pubIndex = 0;
  let readyIndex = 0;
  for (const studentId of c.studentIds) {
    const name = people.find((p) => p.id === studentId)!.name;
    const state = plan.set[name] ?? plan.rest;
    if (state === 'NONE') continue;
    const essay = essayFor(h, studentId);
    const key = h.id + studentId;
    const dueMs = Math.min(new Date(h.due).getTime(), NOW);
    if (state === 'DRAFT') {
      const words = essay.text.split(/(?<=\.)\s+/);
      const text = studentId === 's-zara' ? essay.text : words.slice(0, Math.max(2, Math.ceil(words.length * 0.5))).join(' ');
      const savedAt = studentId === 's-zara' ? at('2026-12-04', '20:41') : new Date(waking(NOW - (2 + rand(`sv${key}`) * 40) * 3600000)).toISOString();
      submissions.push({
        id: `sub-${h.id.slice(3)}-${studentId.slice(2)}`,
        homeworkId: h.id,
        studentId,
        text,
        status: 'DRAFT',
        startedAt: studentId === 's-zara' ? at('2026-12-01', '19:05') : plusMin(savedAt, -60 * 24),
        savedAt,
      });
      continue;
    }
    const submittedAt =
      studentId === 's-leo' && h.id === 'hw-en5-2'
        ? at('2026-12-03', '19:12')
        : name === 'Yusuf Demir' && h.id === 'hw-en8-2'
          ? at('2026-11-13', '17:52')
          : new Date(waking(dueMs - (1 + rand(`st${key}`) * 60) * 3600000)).toISOString();
    const sub: Submission = {
      id: `sub-${h.id.slice(3)}-${studentId.slice(2)}`,
      homeworkId: h.id,
      studentId,
      text: essay.text,
      status: 'SUBMITTED',
      startedAt: new Date(waking(new Date(submittedAt).getTime() - 60000 * 60 * (20 + rand(`sa${key}`) * 80))).toISOString(),
      savedAt: submittedAt,
      submittedAt,
      ai: { status: 'none' },
    };
    if (state === 'READY' || state === 'PUBLISHED') {
      const rubric = rubricFor(h, studentId);
      const score = rubricScore(h.criteria, rubric);
      const correction = applyFixes(essay.text, essay.fixes);
      const marking: Marking = {
        feedback: feedbackFor(h, studentId),
        correction: essay.fixes.length ? correction : '',
        rubric,
        version: 0,
        history: [],
      };
      if (state === 'PUBLISHED') {
        const publishedAt =
          fixedPublished[`${h.id}|${studentId}`] ?? plusMin(plan.publishBase ?? submittedAt, 9 * pubIndex++);
        marking.markedAt = plusMin(publishedAt, -25);
        marking.savedAt = plusMin(publishedAt, -2);
        marking.publishedAt = publishedAt;
        marking.publishedBy = tutor;
        marking.version = 1;
        marking.history = [{ version: 1, at: publishedAt, score, by: tutor }];
        if (h.id === 'hw-en8-1' && studentId === 's-mia-rossi') {
          const amendedAt = at('2026-11-10', '17:20');
          marking.version = 2;
          marking.amendedAt = amendedAt;
          marking.amendNote = 'Raised Evidence after re-reading your second paragraph: the survey example does support your point.';
          marking.history = [
            { version: 1, at: publishedAt, score: score - 1, by: tutor },
            { version: 2, at: amendedAt, score, by: tutor, note: marking.amendNote },
          ];
        }
      } else {
        marking.markedAt = plusMin(at('2026-12-04', '20:00'), 11 * readyIndex++);
        marking.savedAt = marking.markedAt;
      }
      sub.marking = marking;
    }
    submissions.push(sub);
  }
}

/* AI suggestions on a few submissions waiting for Sofia */
function withAi(id: string, status: Submission['ai']) {
  const s = submissions.find((x) => x.id === id);
  if (s) s.ai = status;
}
{
  const h3 = homework.find((h) => h.id === 'hw-en8-3')!;
  const oliver = submissions.find((s) => s.id === 'sub-en8-3-oliver-chen')!;
  withAi('sub-en8-3-oliver-chen', {
    status: 'ready',
    requestedAt: at('2026-12-04', '21:02'),
    feedback: aiSample.feedback,
    correction: applyFixes(oliver.text, essayFor(h3, oliver.studentId).fixes),
    rubric: { 'cr-cha': 4, 'cr-sdt': 2, 'cr-lan': 2 },
    adopted: [],
  });
  withAi('sub-en8-3-amelia-brown', { status: 'processing', requestedAt: at('2026-12-05', '09:20') });
  const h10 = homework.find((h) => h.id === 'hw-en10-1')!;
  const sophie = submissions.find((s) => s.id === 'sub-en10-1-sophie-anderson')!;
  withAi('sub-en10-1-sophie-anderson', {
    status: 'ready',
    requestedAt: at('2026-12-03', '21:40'),
    feedback: `Strengths: a clear focus on guilt and paranoia, supported by the banquet scene.\n\nNext steps: name the techniques you quote (imagery, soliloquy) and explain their effect. Link your point about divine right to a specific moment, such as Duncan's murder.`,
    correction: applyFixes(sophie.text, essayFor(h10, sophie.studentId).fixes),
    rubric: { 'cr-the': 2, 'cr-ana': 3, 'cr-ctx': 2, 'cr-exp': 2 },
    adopted: [],
  });
}

/* ---------- Tests and attempts ---------- */

const test = (
  id: string,
  moduleId: string,
  title: string,
  minutes: number | null,
  opens: string,
  closes: string,
  questionIds: string[],
  extra: Partial<Test> = {},
): Test => ({
  id,
  moduleId,
  classId: modules.find((m) => m.id === moduleId)?.classId ?? 'cl-ma8',
  title,
  type: 'MODULE',
  delivery: 'ONLINE',
  durationSec: minutes == null ? undefined : minutes * 60,
  opens,
  closes,
  due: closes,
  questionIds,
  ...extra,
});

const range = (prefix: string, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `${prefix}-q${a + i}`);

const tests: Test[] = [
  test('test-en8-1', 'mo-en8-3', 'Reading test: The Lighthouse Keeper', 40, at('2026-11-21', '09:00'), at('2026-11-22', '23:59'), range('en8', 1, 8)),
  test('test-en8-2', 'mo-en8-4', 'Vocabulary check: week 8', 20, at('2026-11-30', '09:00'), at('2026-12-08', '23:59'), range('en8', 9, 16)),
  test('test-en8-3', 'mo-en8-5', 'Term 4 English test', 60, at('2026-12-10', '09:00'), at('2026-12-12', '18:00'), [...range('en8', 1, 8), 'en8-q12', 'en8-q15']),
  test('test-en8-4', 'mo-en8-5', 'Spoken persuasion task', null, at('2026-12-12', '09:00'), at('2026-12-12', '10:30'), [], { delivery: 'OFFLINE' }),
  test('test-ma8-1', 'mo-ma8-1', 'Algebra test', 45, at('2026-11-04', '16:30'), at('2026-11-08', '23:59'), range('ma8', 1, 6)),
  test('test-ma8-2', 'mo-ma8-2', 'Ratios and rates quiz', 20, at('2026-11-23', '09:00'), at('2026-11-29', '23:59'), range('ma8', 7, 11)),
  test('test-ma8-3', 'mo-ma8-3', 'Percentages test', 30, at('2026-12-09', '16:30'), at('2026-12-13', '23:59'), range('ma8', 12, 15)),
  test('test-sc8-1', 'mo-sc8-1', 'Cells and systems test', 30, at('2026-09-04', '16:30'), at('2026-09-06', '23:59'), range('sc8', 1, 5)),
  test('test-en5-1', 'mo-en5-2', 'Spelling and grammar check', 25, at('2026-11-21', '12:30'), at('2026-11-29', '23:59'), range('en5', 1, 6)),
  test('test-ma5-1', 'mo-ma5-1', 'Fractions and decimals test', 30, at('2026-12-01', '16:30'), at('2026-12-07', '23:59'), range('ma5', 1, 5)),
  test('test-en10-1', 'mo-en10-2', 'Unseen poetry analysis', 50, at('2026-11-26', '18:30'), at('2026-11-29', '23:59'), range('en10', 1, 6)),
  test('test-pl-ma8', '', 'Year 8 Maths placement test', 30, at('2026-12-01', '09:00'), at('2026-12-12', '23:59'), ['ma8-q1', 'ma8-q4', 'ma8-q7', 'ma8-q9', 'ma8-q12', 'ma8-q13'], { type: 'ENTRANCE', classId: 'cl-ma8' }),
];

type AttemptPlan = { rest: 'SUBMITTED' | 'NONE'; set: Record<string, 'SUBMITTED' | 'NONE' | 'IN_PROGRESS'> };
const attemptPlans: Record<string, AttemptPlan> = {
  'test-en8-1': { rest: 'SUBMITTED', set: { 'Hamish Walker': 'NONE', 'Yusuf Demir': 'NONE' } },
  'test-en8-2': {
    rest: 'NONE',
    set: {
      'Oliver Chen': 'SUBMITTED', 'Amelia Brown': 'SUBMITTED', 'Noah Patel': 'SUBMITTED', 'Isla Nguyen': 'SUBMITTED',
      'Ethan Wilson': 'SUBMITTED', 'Mia Rossi': 'SUBMITTED', 'Lucas Kim': 'SUBMITTED', 'Chloe Taylor': 'SUBMITTED',
      'Arjun Singh': 'IN_PROGRESS',
    },
  },
  'test-ma8-1': { rest: 'SUBMITTED', set: {} },
  'test-ma8-2': { rest: 'SUBMITTED', set: { 'Zara Ahmed': 'NONE', 'Ruby Clarke': 'NONE' } },
  'test-sc8-1': { rest: 'SUBMITTED', set: {} },
  'test-en5-1': { rest: 'SUBMITTED', set: { 'Sam Kelly': 'NONE' } },
  'test-ma5-1': { rest: 'NONE', set: { 'Ava Martin': 'SUBMITTED', 'Jack Thompson': 'SUBMITTED', 'Lily Huang': 'SUBMITTED', 'Henry Scott': 'IN_PROGRESS' } },
  'test-en10-1': { rest: 'SUBMITTED', set: { 'Josh Mitchell': 'NONE' } },
};

const fixedAnswers: Record<string, Record<string, number[]>> = {
  'test-en8-1|s-zara': { 'en8-q1': [1], 'en8-q2': [1], 'en8-q3': [2], 'en8-q4': [1], 'en8-q5': [0, 1, 2], 'en8-q6': [0], 'en8-q7': [1], 'en8-q8': [2] },
  'test-ma8-1|s-zara': { 'ma8-q1': [0], 'ma8-q2': [0], 'ma8-q3': [0], 'ma8-q4': [1], 'ma8-q5': [0], 'ma8-q6': [0] },
  'test-sc8-1|s-zara': { 'sc8-q1': [0], 'sc8-q2': [0, 1], 'sc8-q3': [0], 'sc8-q4': [1], 'sc8-q5': [0] },
  'test-en5-1|s-leo': { 'en5-q1': [0], 'en5-q2': [0], 'en5-q3': [0], 'en5-q4': [1], 'en5-q5': [0], 'en5-q6': [0, 1] },
};
const fixedSubmitted: Record<string, string> = {
  'test-en8-1|s-zara': at('2026-11-21', '09:38'),
  'test-ma8-1|s-zara': at('2026-11-04', '17:12'),
  'test-sc8-1|s-zara': at('2026-09-04', '17:05'),
  'test-en5-1|s-leo': at('2026-11-21', '13:10'),
};

const qById = new Map(questions.map((q) => [q.id, q]));

function answersFor(t: Test, studentId: string, partial = false) {
  const fixed = fixedAnswers[`${t.id}|${studentId}`];
  if (fixed) return fixed;
  const out: Record<string, number[]> = {};
  const ab = ability(studentId);
  t.questionIds.forEach((qid, i) => {
    if (partial && i >= t.questionIds.length / 2) return;
    const q = qById.get(qid)!;
    const r = rand(`${t.id}${qid}${studentId}`);
    if (r > 0.97) return; // left blank
    const p = ab - (q.difficulty - 2) * 0.08;
    if (r < p) out[qid] = [...q.correct];
    else if (q.mode === 'MULTIPLE') out[qid] = q.correct.slice(0, -1).length ? q.correct.slice(0, -1) : [0];
    else {
      const wrong = q.options.map((_, k) => k).filter((k) => !q.correct.includes(k));
      out[qid] = [wrong[Math.floor(rand(`w${t.id}${qid}${studentId}`) * wrong.length)]];
    }
  });
  return out;
}

const attempts: Attempt[] = [];
for (const t of tests) {
  const plan = attemptPlans[t.id];
  if (!plan) continue;
  const c = cls(t.classId);
  const qs = t.questionIds.map((id) => qById.get(id)!);
  for (const studentId of c.studentIds) {
    const name = people.find((p) => p.id === studentId)!.name;
    const state = plan.set[name] ?? plan.rest;
    if (state === 'NONE') continue;
    const key = `${t.id}|${studentId}`;
    const dur = t.durationSec ?? 1800;
    if (state === 'IN_PROGRESS') {
      const startedAt = new Date(NOW - (3 + rand(key) * 20) * 3600000).toISOString();
      attempts.push({
        id: `at-${t.id.slice(5)}-${studentId.slice(2)}`,
        testId: t.id,
        studentId,
        status: 'IN_PROGRESS',
        startedAt,
        elapsedSec: Math.round(dur * 0.4),
        answers: answersFor(t, studentId, true),
        flagged: [],
      });
      continue;
    }
    const openMs = new Date(t.opens).getTime();
    const closeMs = Math.min(new Date(t.closes).getTime(), NOW);
    const submittedAt =
      fixedSubmitted[key] ??
      new Date(Math.max(openMs + 20 * 60000, waking(openMs + rand(`sub${key}`) * (closeMs - openMs) * 0.85 + 20 * 60000))).toISOString();
    const elapsedSec = Math.round(dur * (0.5 + rand(`el${key}`) * 0.45));
    const answers = answersFor(t, studentId);
    const timedOut = t.id === 'test-ma8-1' && studentId === 's-hamish-walker';
    attempts.push({
      id: `at-${t.id.slice(5)}-${studentId.slice(2)}`,
      testId: t.id,
      studentId,
      status: 'SUBMITTED',
      startedAt: new Date(new Date(submittedAt).getTime() - (timedOut ? dur : elapsedSec) * 1000).toISOString(),
      submittedAt,
      elapsedSec: timedOut ? dur : elapsedSec,
      answers,
      flagged: [],
      score: scoreAnswers(qs, answers).pct,
      origin: timedOut ? 'TIMER_EXPIRED' : 'EXPLICIT',
    });
  }
}

/* Zara is part-way through the vocabulary check */
attempts.push({
  id: 'at-en8-2-zara',
  testId: 'test-en8-2',
  studentId: 's-zara',
  status: 'IN_PROGRESS',
  startedAt: at('2026-12-04', '19:40'),
  elapsedSec: 380,
  answers: { 'en8-q9': [0], 'en8-q10': [1], 'en8-q12': [0] },
  flagged: ['en8-q11'],
});

/* ---------- Practice (spaced repetition) ---------- */

const pi = (
  studentId: string,
  questionId: string,
  source: PracticeItem['source'],
  addedAt: string,
  answers: [string, boolean][],
  nextReviewAt: string,
): PracticeItem => {
  let streak = 0;
  let resolvedAt: string | undefined;
  for (const [when, ok] of answers) {
    streak = ok ? streak + 1 : 0;
    if (streak >= 2 && !resolvedAt) resolvedAt = when;
  }
  return {
    id: `pr-${studentId.slice(2)}-${questionId}`,
    studentId,
    questionId,
    source,
    addedAt,
    streak,
    nextReviewAt,
    resolvedAt,
    answers: answers.map(([a, correct]) => ({ at: a, correct })),
  };
};

const practice: PracticeItem[] = [
  pi('s-zara', 'en8-q3', 'TEST', at('2026-11-21', '09:38'), [], at('2026-11-21', '09:38')),
  pi('s-zara', 'en8-q6', 'TEST', at('2026-11-21', '09:38'), [[at('2026-11-23', '17:40'), false], [at('2026-11-25', '18:10'), false]], at('2026-11-25', '18:10')),
  pi('s-zara', 'en8-q8', 'TEST', at('2026-11-21', '09:38'), [[at('2026-11-28', '08:00'), true]], at('2026-12-05', '08:00')),
  pi('s-zara', 'ma8-q4', 'TEST', at('2026-11-04', '17:12'), [[at('2026-11-15', '16:00'), true]], at('2026-11-22', '16:00')),
  pi('s-zara', 'ma8-q8', 'PRACTICE', at('2026-12-01', '19:00'), [[at('2026-12-01', '19:00'), false]], at('2026-12-01', '19:00')),
  pi('s-zara', 'en8-q15', 'PRACTICE', at('2026-11-27', '17:30'), [[at('2026-11-27', '17:30'), false], [at('2026-11-27', '17:32'), true]], at('2026-12-04', '17:32')),
  pi('s-zara', 'en8-q13', 'PRACTICE', at('2026-12-02', '18:00'), [[at('2026-12-02', '18:00'), true]], at('2026-12-09', '18:00')),
  pi('s-zara', 'en8-q12', 'PRACTICE', at('2026-10-30', '17:00'), [[at('2026-10-30', '17:00'), true], [at('2026-11-06', '17:00'), true], [at('2026-11-20', '17:00'), true]], at('2026-12-20', '17:00')),
  pi('s-zara', 'ma8-q1', 'PRACTICE', at('2026-11-10', '18:00'), [[at('2026-11-10', '18:00'), true], [at('2026-11-17', '18:00'), true]], at('2026-12-17', '18:00')),
  pi('s-zara', 'ma8-q12', 'PRACTICE', at('2026-11-29', '16:00'), [[at('2026-11-29', '16:00'), true]], at('2026-12-06', '16:00')),
  pi('s-zara', 'ma8-q10', 'PRACTICE', at('2026-11-29', '16:05'), [[at('2026-11-29', '16:05'), true]], at('2026-12-06', '16:05')),
  pi('s-zara', 'en8-q16', 'PRACTICE', at('2026-12-02', '18:04'), [[at('2026-12-02', '18:04'), true]], at('2026-12-09', '18:04')),
  pi('s-zara', 'en8-q9', 'PRACTICE', at('2026-11-18', '17:20'), [[at('2026-11-18', '17:20'), true], [at('2026-11-25', '17:20'), true]], at('2026-12-23', '17:20')),
  pi('s-zara', 'en8-q1', 'PRACTICE', at('2026-11-30', '18:15'), [[at('2026-11-30', '18:15'), true]], at('2026-12-07', '18:15')),
  pi('s-zara', 'ma8-q9', 'PRACTICE', at('2026-11-22', '16:10'), [[at('2026-11-22', '16:10'), true], [at('2026-11-29', '16:10'), true]], at('2026-12-27', '16:10')),
  pi('s-zara', 'ma8-q13', 'PRACTICE', at('2026-11-30', '16:20'), [[at('2026-11-30', '16:20'), false], [at('2026-12-02', '16:20'), true]], at('2026-12-09', '16:20')),
  pi('s-leo', 'en5-q4', 'TEST', at('2026-11-21', '13:10'), [], at('2026-11-21', '13:10')),
];

/* ---------- Sessions and attendance ---------- */

const schedule: Record<string, { dow: number; s: string; e: string; monday: string; focus: string[] }> = {
  'cl-en8': { dow: 5, s: '09:00', e: '10:30', monday: '2026-10-12', focus: ['Persuasive techniques', 'Building an argument', 'Rebuttal and evidence', 'Reading poems closely', 'Imagery workshop', 'Reading test', 'Openings that hook', 'Character and voice', 'Revision', 'Term test review'] },
  'cl-ma8': { dow: 2, s: '16:30', e: '18:00', monday: '2026-10-12', focus: ['One-step equations', 'Two-step equations', 'Brackets', 'Algebra test', 'Simplifying ratios', 'Unit rates', 'Speed', 'Ratios quiz review', 'Percentages', 'Discounts'] },
  'cl-sc8': { dow: 4, s: '16:30', e: '18:00', monday: '2026-07-20', focus: ['Microscopes', 'Plant and animal cells', 'Osmosis lab', 'Lab reports', 'Digestive system', 'Circulatory system', 'Cells test', 'Respiratory system', 'Revision', 'Systems project'] },
  'cl-en5': { dow: 5, s: '11:00', e: '12:30', monday: '2026-10-12', focus: ['Using our senses', 'Describing words', 'Favourite places', 'Editing together', 'Main ideas', 'Finding the main idea', 'Spelling check', 'Book reviews', 'Letters', 'Persuasive letters'] },
  'cl-ma5': { dow: 1, s: '16:30', e: '17:30', monday: '2026-10-12', focus: ['Fraction walls', 'Equivalent fractions', 'Comparing fractions', 'Adding fractions', 'Tenths', 'Hundredths', 'Decimals and money', 'Fractions test prep', 'Fractions test', 'Maths games'] },
  'cl-en10': { dow: 3, s: '17:00', e: '18:30', monday: '2026-10-12', focus: ['Act 1: prophecy', 'Act 2: the murder', 'Act 3: the banquet', 'Essay planning', 'Lady Macbeth', 'Act 5: endings', 'Unseen poetry routine', 'Comparing poems', 'Exam technique', 'Year 11 preview'] },
};

const sessions: Session[] = [];
for (const c of classes) {
  const p = schedule[c.id];
  for (let w = 1; w <= 10; w++) {
    const key = addDays(p.monday, 7 * (w - 1) + p.dow);
    sessions.push({
      id: `se-${c.id.slice(3)}-w${w}`,
      classId: c.id,
      start: at(key, p.s),
      end: at(key, p.e),
      status: 'SCHEDULED',
      kind: 'REGULAR',
      focus: p.focus[w - 1],
    });
  }
}
{
  const s5 = sessions.find((s) => s.id === 'se-en8-w5')!;
  s5.status = 'CANCELLED';
  s5.note = 'Sofia is unwell. The make-up class is on Tuesday 17 November.';
  sessions.push({
    id: 'se-en8-mu',
    classId: 'cl-en8',
    start: at('2026-11-17', '16:30'),
    end: at('2026-11-17', '18:00'),
    status: 'SCHEDULED',
    kind: 'MAKE_UP',
    makeUpFor: s5.start,
    focus: 'Imagery workshop',
  });
  const m = sessions.find((s) => s.id === 'se-en5-w9')!;
  m.movedFrom = m.start;
  m.start = at('2026-12-13', '10:00');
  m.end = at('2026-12-13', '11:30');
  m.note = 'Room 3 is set up for the end-of-year concert on Saturday.';
}
sessions.sort((a, b) => a.start.localeCompare(b.start));

const reasons: AbsenceReason[] = ['SICK', 'FAMILY', 'APPOINTMENT', 'TRAVEL', 'OTHER'];
const override: Record<string, Partial<Attendance>> = {
  'se-en8-w3|s-zara': { status: 'LATE', note: 'Joined 10 minutes late: her internet dropped out.' },
  'se-ma8-w6|s-zara': { status: 'ABSENT', reason: 'SICK' },
  'se-en5-w4|s-leo': { status: 'EXCUSED', reason: 'FAMILY', note: 'Grandmother visiting from overseas.' },
};
/** Rolls left open on purpose: one due, one part-done */
const rollDue = new Set(['se-en10-w8']);
const partial = 'se-en8-mu';

const attendance: Attendance[] = [];
for (const s of sessions) {
  if (s.status !== 'SCHEDULED' || !before(s.end) || rollDue.has(s.id)) continue;
  const c = cls(s.classId);
  const roster = s.id === partial ? c.studentIds.slice(0, -2) : c.studentIds;
  for (const studentId of roster) {
    const k = `${s.id}|${studentId}`;
    const r = rand(k);
    const p = studentId === 's-hamish-walker' ? 0.22 : 0.04;
    let status: Attendance['status'] = 'PRESENT';
    let reason: AbsenceReason | undefined;
    let note: string | undefined;
    if (studentId !== 's-zara' && studentId !== 's-leo') {
      if (r < p) {
        status = 'ABSENT';
        reason = pick(reasons, `r${k}`);
      } else if (r < p + 0.03) {
        status = 'EXCUSED';
        reason = pick(reasons, `r${k}`);
      } else if (r < p + 0.1) {
        status = 'LATE';
        if (rand(`n${k}`) < 0.4) note = pick(['Traffic on the way in.', 'Came straight from sport.', 'Bus was late.'], `nn${k}`);
      }
    }
    attendance.push({
      id: `att-${s.id.slice(3)}-${studentId.slice(2)}`,
      sessionId: s.id,
      studentId,
      status,
      reason,
      note,
      recordedAt: plusMin(s.end, 8),
      recordedBy: c.tutorIds[0],
      ...override[k],
    });
  }
}

/* ---------- Announcements ---------- */

const current = classes.filter((c) => c.period === 'Term 4 2026').map((c) => c.id);
const announcements: Announcement[] = [
  {
    id: 'an-concert',
    title: 'End-of-year concert: Saturday 12 December',
    body: 'Join us at the Parramatta campus from 2:00 pm for performances, prize-giving and afternoon tea. Families are welcome.\n\nRoom 3 is being set up for the concert, so Year 5 English moves to Sunday 13 December at 10:00 am that weekend. Online classes run as normal.',
    start: at('2026-12-01'),
    end: at('2026-12-12', '23:59'),
    audience: 'ALL',
    classIds: current,
    author: 'Centre team',
    readBy: ['t-sofia'],
    pinned: true,
  },
  {
    id: 'an-en8-test',
    title: 'Term 4 English test opens Thursday',
    body: 'The Term 4 English test opens on Thursday 10 December at 9:00 am and closes on Saturday 12 December at 6:00 pm. You have 60 minutes once you start, and the timer keeps running if you leave the page, so find a quiet hour.\n\nIt covers everything from this term: persuasive devices, imagery and close reading. Use Practice to revise any topic marked Starting or Building.',
    start: at('2026-12-03', '18:00'),
    end: at('2026-12-12', '18:00'),
    audience: 'STUDENTS',
    classIds: ['cl-en8'],
    author: 'Sofia Marin',
    readBy: [],
  },
  {
    id: 'an-calculator',
    title: 'Bring a calculator on Wednesday',
    body: 'We start percentages on Wednesday 9 December. Please bring a calculator: the one on your phone is fine for the lesson, but not for the test.',
    start: at('2026-12-02', '18:00'),
    end: at('2026-12-09', '18:00'),
    audience: 'STUDENTS',
    classIds: ['cl-ma8'],
    author: 'Marcus Lee',
    readBy: ['s-zara'],
  },
  {
    id: 'an-holiday',
    title: 'Holiday program bookings are open',
    body: 'Our January holiday program runs from 12 to 23 January: writing workshops, maths challenges and a robotics day. Ask at reception, or reply to the email we sent on 20 November.',
    start: at('2026-11-20'),
    end: at('2026-12-19', '23:59'),
    audience: 'ALL',
    classIds: current,
    author: 'Centre team',
    readBy: ['s-zara', 't-sofia'],
  },
  {
    id: 'an-parking',
    title: 'Church Street car park closed until 11 December',
    body: 'The car park on Church Street is closed for resurfacing. Please use the council car park on Macquarie Street. Drop-off at the front gate is still available.',
    start: at('2026-11-30'),
    end: at('2026-12-11', '23:59'),
    audience: 'ALL',
    classIds: ['cl-ma8', 'cl-en5', 'cl-ma5'],
    author: 'Centre team',
    readBy: [],
  },
  {
    id: 'an-poetry',
    title: 'Unseen poetry: what to do next',
    body: 'Results for the unseen poetry analysis are in. Most of you found the imagery; fewer explained its effect. Before Thursday, reread your answers to questions 4 and 6 and practise the four-readings routine on a new poem.',
    start: at('2026-12-01', '18:00'),
    end: at('2026-12-17', '18:00'),
    audience: 'STUDENTS',
    classIds: ['cl-en10'],
    author: 'Sofia Marin',
    readBy: [],
  },
  {
    id: 'an-tutors',
    title: 'Publish Term 4 marking by 18 December',
    body: 'Please publish all Term 4 marking by Friday 18 December so families have feedback before the break. Anything still to mark after that date will be reassigned.',
    start: at('2026-12-01'),
    end: at('2026-12-19', '23:59'),
    audience: 'TUTORS',
    classIds: current,
    author: 'Centre team',
    readBy: [],
  },
];

/* ---------- Family, consents, exam links ---------- */

const enrolledAt = at('2025-01-28', '10:00');
const consents: Consent[] = [
  { id: 'cn-zara-ai', studentId: 's-zara', kind: 'AI_MARKING', history: [{ status: 'GIVEN', at: enrolledAt, via: 'ENROLMENT', by: 'Nadia Ahmed' }] },
  {
    id: 'cn-zara-media',
    studentId: 's-zara',
    kind: 'MEDIA',
    history: [
      { status: 'GIVEN', at: enrolledAt, via: 'ENROLMENT', by: 'Nadia Ahmed' },
      { status: 'WITHDRAWN', at: at('2026-06-10', '20:15'), via: 'PARENT', by: 'Nadia Ahmed' },
    ],
  },
  { id: 'cn-zara-comm', studentId: 's-zara', kind: 'COMMUNICATION', history: [{ status: 'GIVEN', at: enrolledAt, via: 'ENROLMENT', by: 'Nadia Ahmed' }] },
  { id: 'cn-leo-media', studentId: 's-leo', kind: 'MEDIA', history: [{ status: 'GIVEN', at: enrolledAt, via: 'ENROLMENT', by: 'Nadia Ahmed' }] },
  { id: 'cn-leo-comm', studentId: 's-leo', kind: 'COMMUNICATION', history: [{ status: 'GIVEN', at: enrolledAt, via: 'ENROLMENT', by: 'Nadia Ahmed' }] },
];
for (const p of people) {
  if (!p.roles.includes('student') || ['s-zara', 's-leo', 's-kai', sid('Layla Haddad')].includes(p.id)) continue;
  consents.push({ id: `cn-${p.id.slice(2)}-ai`, studentId: p.id, kind: 'AI_MARKING', history: [{ status: 'GIVEN', at: enrolledAt, via: 'ENROLMENT', by: 'Parent' }] });
}

/* ---------- Assemble ---------- */

export function createSeed(): DB {
  return {
    seq: 1000,
    people,
    campuses,
    subjectLevels,
    topics,
    classes: classes as Class[],
    modules,
    materials,
    videos,
    homework,
    submissions,
    passages,
    questions,
    tests,
    attempts,
    practice,
    sessions,
    attendance,
    announcements,
    links: [
      { id: 'lk-zara', parentId: 'p-nadia', studentId: 's-zara', relationship: 'PARENT', status: 'ACTIVE', since: enrolledAt },
      { id: 'lk-leo', parentId: 'p-nadia', studentId: 's-leo', relationship: 'PARENT', status: 'ACTIVE', since: enrolledAt },
    ],
    consents,
    examLinks: [
      { token: 'placement-7K2Q', testId: 'test-pl-ma8', candidate: 'Riley Jones', expiresAt: at('2026-12-12', '23:59') },
      { token: 'placement-EXPIRED', testId: 'test-pl-ma8', candidate: 'Sam Ortiz', expiresAt: at('2026-11-30', '23:59') },
      {
        token: 'placement-DONE',
        testId: 'test-pl-ma8',
        candidate: 'Mei Lin',
        expiresAt: at('2026-12-12', '23:59'),
        submitted: { at: at('2026-12-03', '16:05'), reference: 'PL-3Q8D-41', answers: { 'ma8-q1': [0], 'ma8-q4': [0] } },
      },
    ],
    enrolments: [],
    changeRequests: [],
  };
}
