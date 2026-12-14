import type { ConfigurationChangeItem } from '../access-review/access-review-schema';
import { AUTHORITY_LABELS } from '../acceptance/decision-record-model';
import { COULD_NOT_BE_READ, changeLogSearch, changedByLabel, isUnreadableChange } from '../access-review/access-review-domain';
import {
  AI_POLICY_PATHS,
  AUTHORITIES,
  NOT_SET,
  PEER_APPROVAL_LABEL,
  PEER_APPROVAL_LABELS,
  RISK_RATINGS,
  fieldLabel,
  fieldValueText,
  plural,
  type Authority,
  type ConsequenceLevel,
  type ImpactArea,
  type LikelihoodLevel,
  type PeerApproval,
  type Rating,
  type SettingKey,
  type SettingLeaf,
} from './setting-field-words';

/*
 * Phase 22 (22-20; D-10, D-13 to D-17, D-25; X-74, X-75; 22-UI-SPEC §5, §6): the configuration feature's words and rules,
 * free of any validation library so the setting pages' client modules can read them. The values are the settings as
 * Strapi serves them (22-05); the on-blur checks mirror 22-02's parsers as advice only, and Strapi's parser decides every
 * change (CONFIGURATION_INVALID). The only figure the web works out is the band preview while bands are edited (UI-D6).
 */

/* The settings' keys, levels and field words (setting-field-words.ts): one formatter the change log shares (22 gap 6). */
export * from './setting-field-words';

export const CLASSIFICATIONS = ['Public', 'Internal', 'Restricted', 'Critical Infrastructure Sensitive'] as const;
export type Classification = (typeof CLASSIFICATIONS)[number];
export const UNCLASSIFIED_DEFAULTS = ['Internal', 'Restricted', 'Critical Infrastructure Sensitive'] as const;
export type UnclassifiedDefault = (typeof UNCLASSIFIED_DEFAULTS)[number];
export const AI_POLICY_SOURCES = ['setting', 'deployment', 'none'] as const;
export type AiPolicySource = (typeof AI_POLICY_SOURCES)[number];
export const PROBLEM_CODES = ['required', 'too-long', 'not-allowed', 'not-increasing', 'band-empty', 'authority-weakens', 'treatment-dropped', 'interval-lengthens', 'out-of-range', 'not-integer'] as const;
export type ProblemCode = (typeof PROBLEM_CODES)[number];

/** The fourteen distinct products of a likelihood score and a consequence score (1 to 5 each), ascending (22-02). */
export const SCALE_PRODUCTS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20, 25] as const;
export type ScaleProduct = (typeof SCALE_PRODUCTS)[number];
export const HIGHEST_PRODUCT = 25;

/** 22-02's SETTING_BOUNDS. */
export const BOUNDS = {
  descriptionMaxLength: 300,
  reviewIntervalMonths: { min: 1, max: 24 },
  retentionYears: { min: 1, max: 99 },
  reasonMaxLength: 500,
} as const;

export type ScaleBands = { lowMax: ScaleProduct; moderateMax: ScaleProduct; highMax: ScaleProduct };
export type RiskScaleValue = {
  schemaVersion: 1;
  bands: ScaleBands;
  likelihoodDescriptions: Record<LikelihoodLevel, string>;
  consequenceDescriptions: Record<ConsequenceLevel, Record<ImpactArea, string>>;
};
export type AppetiteBand = { authority: Authority; treatmentExpected: boolean; reviewIntervalMonths: number };
export type RiskAppetiteValue = { schemaVersion: 1; bands: Record<Rating, AppetiteBand> };
export type ReviewPolicyValue = { schemaVersion: 1; peerApproval: PeerApproval };
export type AiDataPolicyValue = { schemaVersion: 1; ceiling: Classification | null; unclassifiedDefault: UnclassifiedDefault };
export type RecordRetentionValue = { schemaVersion: 1; years: number };

export type SettingValues = {
  'risk-scale': RiskScaleValue;
  'risk-appetite': RiskAppetiteValue;
  'review-policy': ReviewPolicyValue;
  'ai-data-policy': AiDataPolicyValue;
  'record-retention': RecordRetentionValue;
};
export type SettingValue = SettingValues[SettingKey];

export type SettingPerson = { documentId: string; displayName: string };

/** One setting as the index reads it. */
export type SettingSummary<K extends SettingKey = SettingKey> = {
  key: K;
  value: SettingValues[K];
  version: number;
  changedAt: string | null;
  changedBy: SettingPerson | null;
  source?: AiPolicySource;
  /** The AI data policy's ceiling in force: the Admin's once recorded, else the deployment's, else none (22 review F HI-01). */
  ceilingInForce?: Classification | null;
  /** Whether Strapi runs as development by its own rule, where no ceiling admits everything (22 review F MD-01). */
  developmentRuntime?: boolean;
};

/** One setting as its page reads it, with its five latest changes. */
export type SettingDetail<K extends SettingKey = SettingKey> = SettingSummary<K> & { recentChanges: ConfigurationChangeItem[] };

/** One problem Strapi served with a refused change (ConfigurationProblem). */
export type SettingProblem = { path: string; code: ProblemCode };

/* ---- Names (22-UI-SPEC "Voice"; §1.2) ---- */

export const SETTING_LABELS: Readonly<Record<SettingKey, string>> = {
  'risk-scale': 'Scale and rating bands',
  'risk-appetite': 'Risk appetite',
  'review-policy': 'Peer review',
  'ai-data-policy': 'AI data policy',
  'record-retention': 'Records retention',
};

export const SETTING_DESCRIPTIONS: Readonly<Record<SettingKey, string>> = {
  'risk-scale': 'How likelihood and consequence are described, and which scores fall in each rating band.',
  'risk-appetite': 'Who may accept a risk at each residual rating, whether treatment is expected, and how often the decision is reviewed.',
  'review-policy': 'When a second Security Analyst approves an assessment before it’s submitted for decisions.',
  'ai-data-policy': 'The highest information classification the AI provider is approved for, and how unclassified requests are treated.',
  'record-retention': 'How long assessment records and their files are kept after a request closes.',
};

/** X-74's primary header action per page. */
export const EDIT_LABELS: Readonly<Record<SettingKey, string>> = {
  'risk-scale': 'Edit scale',
  'risk-appetite': 'Edit appetite',
  'review-policy': 'Edit peer review',
  'ai-data-policy': 'Edit AI policy',
  'record-retention': 'Edit retention',
};

export const CONFIGURATION_HEADING = 'Configuration';
export const CONFIGURATION_DESCRIPTION = 'The risk criteria, review rules and data policies CSRM applies. Each change applies from now on and is kept in the change log.';
export const CONFIGURATION_PERMISSION_TITLE = 'You don’t have permission to change configuration';
export const CONFIGURATION_PERMISSION_DESCRIPTION = 'CSRM’s configuration is maintained by the Admin.';
export const NEVER_CHANGED = 'Default values, never changed';
export const NAME_NOT_AVAILABLE = 'Name not available';

export const ACTIVE_RISK_TYPES = 'Active Risk Types';
export const DIVISIONS_HEADING = 'Divisions and business units';
export const DIVISIONS_DESCRIPTION = 'The divisions and business units people choose from when they raise a request.';

export const PEER_APPROVAL_NEVER_WARNING = 'Submissions will need no second Security Analyst.';

export const AUTHORITY_OPTIONS: readonly { value: Authority; label: string }[] = AUTHORITIES.map((value) => ({ value, label: AUTHORITY_LABELS[value] }));

/** The index's appetite summary words for each authority (22-UI-SPEC §5's example: `risk owner with executive approval`). */
const AUTHORITY_SUMMARY: Readonly<Record<Authority, string>> = {
  'risk-owner': 'risk owner',
  'risk-owner-with-executive-approval': 'risk owner with executive approval',
  'executive-exception': 'executive approver, as a time-limited exception',
};

/** The confirmation's forward effect per setting (22-UI-SPEC §6.2 to §6.6; D-11). */
export const FORWARD_EFFECTS: Readonly<Record<SettingKey, string>> = {
  'risk-scale': 'This applies from now on. Ratings already recorded keep their values, released risks keep theirs, and an open acceptance round keeps the bands it opened with. Unreleased assessments list any rating outside the new bands to fix before submission.',
  'risk-appetite': 'This applies from each assessment’s next submission. Open acceptance rounds and recorded decisions keep their authority and review dates. Decision reviews use the appetite current when they happen.',
  'review-policy': 'This applies to assessments not yet submitted and to each assessment at its next submission. An open acceptance round keeps the rule it opened with.',
  'ai-data-policy': 'This applies to the next generation, and to any queued generation when it runs, so a lower ceiling refuses queued generations above it. Records already generated don’t change.',
  'record-retention': 'The files section shows the new period from now on. Tell your operator so the file storage matches it.',
};

/* ---- The scale (22-UI-SPEC §6.2; D-13; UI-D7) ---- */

export const SCALE_FIXED_CAPTION = 'Level and band names, scores and impact areas are fixed. Stored ratings and imports depend on them.';
export const SCORES_CHANGING_BAND = 'Scores that change band';

/* ---- The risk appetite (22-UI-SPEC §6.3; D-14) ---- */

export const APPETITE_AI_CAPTION = 'The AI may propose Accept only for Low or Moderate residual risk, and only where the risk owner decides alone with no treatment expected.';

/* ---- The AI data policy (22-UI-SPEC §6.5; D-16) ---- */

/* The AI data policy's two fields, by their paths: AI_POLICY_PATHS (setting-field-words.ts). */

export const CEILING_LABEL = 'Approved ceiling';
export const CEILING_HINT = 'The highest classification the AI provider is approved to receive.';
export const UNCLASSIFIED_LABEL = 'Unclassified requests are treated as';
export const UNCLASSIFIED_HINT = 'For requests with no classified information asset. Never Public.';

export type SourceLine = { tone: 'info' | 'warning'; title: string; description: string };

/**
 * The source line's state from the served source: recorded here, the deployment's bootstrap, or nothing set (in
 * development nothing is refused until a ceiling is set; elsewhere every generation is). The recorded state names its
 * editor and instant, which the page renders before `description` (`Changed {instant} by {name}.`).
 */
export function aiSourceLine(source: AiPolicySource, development: boolean): SourceLine {
  switch (source) {
    case 'setting':
      return { tone: 'info', title: 'Set here', description: 'The deployment setting is ignored.' };
    case 'deployment':
      return { tone: 'info', title: 'Using the deployment setting', description: 'The ceiling comes from the deployment until you record one here. Recording one replaces it.' };
    case 'none':
      return development
        ? { tone: 'info', title: 'No ceiling in development', description: 'Nothing is refused in development until a ceiling is set.' }
        : { tone: 'warning', title: 'No ceiling set', description: 'AI generation is refused for every request until you set one.' };
  }
}

/* ---- Records retention (22-UI-SPEC §6.6; D-17) ---- */

export const RETENTION_LABEL = 'Years to keep records';
export const RETENTION_HINT = 'Assessment records and their files.';
export const RETENTION_CAPTION = 'CSRM records this rule and shows it with request files. It doesn’t delete anything itself: your operator sets the file storage to keep files this long.';

/* ---- X-74's words ---- */

export const REASON_LABEL = 'Reason for this change';
export const REASON_HINT = 'Say who decided it, such as a committee minute. It’s kept in the change log.';
export const REASON_REQUIRED = 'Write why you’re making this change.';
export const REASON_TOO_LONG = 'Keep this to 500 characters or fewer.';
export const RECENT_CHANGES_HEADING = 'Recent changes';
export const NO_CHANGES_TITLE = 'No changes yet';
export const NO_CHANGES_DESCRIPTION = 'These are CSRM’s default values.';


/** X-54's count: `{n} unsaved {change|changes}`. */
export function unsavedLine(count: number): string {
  return plural(count, 'unsaved change', 'unsaved changes');
}

export function confirmationTitle(key: SettingKey): string {
  return `Apply this change to ${SETTING_LABELS[key]}?`;
}

export function updatedToast(key: SettingKey): string {
  return `${SETTING_LABELS[key]} updated.`;
}

/** The discard toast (18-UI-SPEC §3.2's words). */
export function discardedToast(count: number): string {
  return `Discarded ${unsavedLine(count)}.`;
}

/** The leave warning's words while a setting holds edits (10 §6.3's dialog; 18's `Keep editing` and 17.2's `Leave page`). */
export function settingLeaveCopy(key: SettingKey, count: number) {
  return {
    title: `Leave ${SETTING_LABELS[key]} without saving?`,
    description: `You have ${unsavedLine(count)}. If you leave now, they’ll be lost.`,
    cancelLabel: 'Keep editing',
    confirmLabel: 'Leave page',
    pendingLabel: 'Leaving page…',
  };
}

/** The reason's check (1 to 500 characters after trimming), as Strapi's shared reason rule reads it. */
export function reasonError(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length === 0) return REASON_REQUIRED;
  if (trimmed.length > BOUNDS.reasonMaxLength) return REASON_TOO_LONG;
  return null;
}

/* ---- Who changed it (X-74's meta line; pilot amendment 10) ---- */

/**
 * The name in `Changed {instant} by {name}`: the served editor; when the setting was changed and its editor's IdamBox
 * User is gone, the newest change's `{name} (deleted user)`, or `Name not available` when that change cannot be read or
 * is not served (the index's read carries no changes).
 */
export function changedByName(setting: { changedAt: string | null; changedBy: SettingPerson | null; recentChanges?: readonly ConfigurationChangeItem[] }): string | null {
  if (setting.changedAt === null) return null;
  if (setting.changedBy !== null) return setting.changedBy.displayName || NAME_NOT_AVAILABLE;
  const newest = setting.recentChanges?.[0];
  if (newest === undefined || isUnreadableChange(newest)) return NAME_NOT_AVAILABLE;
  return changedByLabel(newest.changedBy);
}

export { COULD_NOT_BE_READ };

/* ---- Values as flat fields ---- */

type Leaf = SettingLeaf;

/** A value as its dotted leaf paths (`bands.High.reviewIntervalMonths`), the form Strapi's problems name. */
export function flattenValue(value: unknown, prefix = ''): Map<string, Leaf> {
  const out = new Map<string, Leaf>();
  const walk = (node: unknown, path: string) => {
    if (node !== null && typeof node === 'object' && !Array.isArray(node)) {
      for (const [key, child] of Object.entries(node)) walk(child, path ? `${path}.${key}` : key);
      return;
    }
    if (path !== 'schemaVersion') out.set(path, node as Leaf);
  };
  walk(value, prefix);
  return out;
}

/** The value with one leaf replaced, copied along its path. */
export function withLeaf<T>(value: T, path: string, leaf: Leaf): T {
  const [head, ...rest] = path.split('.');
  const record = value as Record<string, unknown>;
  if (head === undefined) return value;
  return { ...record, [head]: rest.length === 0 ? leaf : withLeaf(record[head], rest.join('.'), leaf) } as T;
}

export function leafAt(value: unknown, path: string): Leaf | undefined {
  return path.split('.').reduce<unknown>((node, key) => (node !== null && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined), value) as Leaf | undefined;
}

/** The leaf paths whose values differ between two values of one setting. */
export function changedPaths(before: unknown, after: unknown): string[] {
  const left = flattenValue(before);
  const right = flattenValue(after);
  return [...right.keys()].filter((path) => left.get(path) !== right.get(path));
}

/* ---- Field names and value words, per setting: fieldLabel and fieldValueText (setting-field-words.ts) ---- */

/**
 * One row of the confirmation's comparison: a changed field with its value now and after; a score that changes band,
 * with both bands (X-75, drawn as badges); or a heading row over a group (`Scores that change band`).
 */
export type ComparisonRow = {
  path: string;
  label: string;
  now: string;
  after: string;
  bands?: { now: Rating; after: Rating };
  heading?: boolean;
};

/**
 * The confirmation's rows: only the changed fields, in the page's order (X-74). The scale lists its changed boundaries,
 * then `Scores that change band` with each score's band now and after, then each changed description (X-75).
 */
export function settingChanges(key: SettingKey, before: SettingValue, after: SettingValue): ComparisonRow[] {
  const left = flattenValue(before);
  const rows: ComparisonRow[] = changedPaths(before, after).map((path) => ({
    path,
    label: fieldLabel(key, path),
    now: fieldValueText(key, path, left.get(path)),
    after: fieldValueText(key, path, leafAt(after, path)),
  }));
  if (key !== 'risk-scale') return rows;
  const boundaries = rows.filter((row) => row.path.startsWith('bands.'));
  const descriptions = rows.filter((row) => !row.path.startsWith('bands.'));
  const moved = scoresChangingBand((before as RiskScaleValue).bands, (after as RiskScaleValue).bands);
  const scores: ComparisonRow[] = moved.length
    ? [
        { path: 'scores', label: SCORES_CHANGING_BAND, now: '', after: '', heading: true },
        ...moved.map((entry) => ({ path: `score.${entry.score}`, label: `Score ${entry.score}`, now: entry.now, after: entry.after, bands: { now: entry.now, after: entry.after } })),
      ]
    : [];
  return [...boundaries, ...scores, ...descriptions];
}

/**
 * The value the page reads and edits from (22 review F HI-01): the stored value, except that the AI data policy's ceiling is
 * the one in force as Strapi serves it. Until the Admin records a policy the stored value is the code default, whose
 * ceiling is null while the deployment's applies, so editing from it would record no ceiling and drop the deployment's.
 */
export function policyInForce(setting: SettingSummary): SettingValue {
  if (setting.key !== 'ai-data-policy' || setting.ceilingInForce === undefined) return setting.value;
  return { ...(setting.value as AiDataPolicyValue), ceiling: setting.ceilingInForce };
}

/**
 * The confirmation's rows (X-74), with one exception (22 review F HI-01): the AI data policy always shows its ceiling row,
 * changed or not, because applying records the ceiling shown, the deployment's included.
 */
export function confirmationRows(key: SettingKey, before: SettingValue, after: SettingValue): ComparisonRow[] {
  const rows = settingChanges(key, before, after);
  const [ceilingPath] = AI_POLICY_PATHS;
  if (key !== 'ai-data-policy' || rows.some((row) => row.path === ceilingPath)) return rows;
  const ceiling = fieldValueText(key, ceilingPath, leafAt(before, ceilingPath));
  return [{ path: ceilingPath, label: fieldLabel(key, ceilingPath), now: ceiling, after: ceiling }, ...rows];
}

/* ---- The index's summaries (22-UI-SPEC §5) ---- */

export function retentionLine(years: number): string {
  return `Keep records for ${plural(years, 'year', 'years')} after the request closes.`;
}

/** A setting's served summary on its index card. */
export function settingSummaryLine(setting: SettingSummary): string {
  switch (setting.key) {
    case 'risk-scale': {
      const ranges = bandRanges((setting.value as RiskScaleValue).bands);
      return RISK_RATINGS.map((rating) => `${rating}: ${ranges[rating]}`).join(' · ');
    }
    case 'risk-appetite': {
      const high = (setting.value as RiskAppetiteValue).bands.High;
      return `High: ${AUTHORITY_SUMMARY[high.authority]} · review within ${plural(high.reviewIntervalMonths, 'month', 'months')}`;
    }
    case 'review-policy': {
      const choice = PEER_APPROVAL_LABELS[(setting.value as ReviewPolicyValue).peerApproval];
      return `${PEER_APPROVAL_LABEL} ${choice.charAt(0).toLowerCase()}${choice.slice(1)}`;
    }
    case 'ai-data-policy': {
      const value = policyInForce(setting) as AiDataPolicyValue;
      return `Approved ceiling: ${value.ceiling ?? NOT_SET} · Unclassified requests are treated as ${value.unclassifiedDefault}`;
    }
    case 'record-retention':
      return retentionLine((setting.value as RecordRetentionValue).years);
  }
}

/* ---- Rating bands (D-13; X-75) ---- */

/** Each band's score range as the products it holds: `1 to 4`, `5 to 9`, `10 to 16`, `20 to 25`. */
export function bandRanges(bands: ScaleBands): Record<Rating, string> {
  const limits: Record<Rating, [number, number]> = {
    Low: [1, bands.lowMax],
    Moderate: [bands.lowMax + 1, bands.moderateMax],
    High: [bands.moderateMax + 1, bands.highMax],
    Critical: [bands.highMax + 1, HIGHEST_PRODUCT],
  };
  return Object.fromEntries(RISK_RATINGS.map((rating) => {
    const [min, max] = limits[rating];
    const held = SCALE_PRODUCTS.filter((product) => product >= min && product <= max);
    const first = held[0];
    const last = held[held.length - 1];
    if (first === undefined || last === undefined) return [rating, NOT_SET];
    return [rating, first === last ? String(first) : `${first} to ${last}`];
  })) as Record<Rating, string>;
}

/** The bands as the shared rating function reads them (risk-scale-domain's ServedScale bands). */
export function servedBands(bands: ScaleBands): { rating: Rating; minScore: number; maxScore: number }[] {
  return [
    { rating: 'Low', minScore: 1, maxScore: bands.lowMax },
    { rating: 'Moderate', minScore: bands.lowMax + 1, maxScore: bands.moderateMax },
    { rating: 'High', minScore: bands.moderateMax + 1, maxScore: bands.highMax },
    { rating: 'Critical', minScore: bands.highMax + 1, maxScore: HIGHEST_PRODUCT },
  ];
}

function bandOf(bands: ScaleBands, score: number): Rating {
  return servedBands(bands).find((band) => score >= band.minScore && score <= band.maxScore)?.rating ?? 'Critical';
}

/** Each 5 × 5 product whose band changes, with its band now and after (X-75's comparison rows). */
export function scoresChangingBand(before: ScaleBands, after: ScaleBands): { score: number; now: Rating; after: Rating }[] {
  return SCALE_PRODUCTS.flatMap((score) => {
    const now = bandOf(before, score);
    const next = bandOf(after, score);
    return now === next ? [] : [{ score, now, after: next }];
  });
}

/* ---- On-blur advice (22-02's rules; Strapi decides) ---- */

export const SCALE_MESSAGES = {
  moderateNotAbove: 'Choose a score above the Low band’s highest.',
  highNotAbove: 'Choose a score above the Moderate band’s highest.',
  criticalEmpty: 'Leave at least one score for Critical.',
  describe: 'Describe this level.',
  tooLong: `Keep this to ${BOUNDS.descriptionMaxLength} characters or fewer.`,
} as const;

/** A refused value the UI-SPEC words no message for, such as a choice Strapi did not take. */
export const CHOOSE_ANOTHER = 'Choose one of the values offered.';

export const MONTHS_MESSAGE = `Enter whole months from ${BOUNDS.reviewIntervalMonths.min} to ${BOUNDS.reviewIntervalMonths.max}.`;
export const YEARS_MESSAGE = `Enter whole years from ${BOUNDS.retentionYears.min} to ${BOUNDS.retentionYears.max}.`;

function lowerBand(band: Rating): Rating | null {
  const index = RISK_RATINGS.indexOf(band);
  return index > 0 ? RISK_RATINGS[index - 1] ?? null : null;
}

function wholeWithin(value: unknown, bounds: { min: number; max: number }): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= bounds.min && value <= bounds.max;
}

/** Each field's advice for a draft, by its leaf path; an empty map when nothing needs fixing. */
export function fieldErrors(key: SettingKey, value: SettingValue): Map<string, string> {
  const errors = new Map<string, string>();
  switch (key) {
    case 'risk-scale': {
      const scale = value as RiskScaleValue;
      const { lowMax, moderateMax, highMax } = scale.bands;
      if (moderateMax <= lowMax) errors.set('bands.moderateMax', SCALE_MESSAGES.moderateNotAbove);
      if (highMax <= moderateMax) errors.set('bands.highMax', SCALE_MESSAGES.highNotAbove);
      else if (highMax >= HIGHEST_PRODUCT) errors.set('bands.highMax', SCALE_MESSAGES.criticalEmpty);
      for (const [path, text] of flattenValue({ likelihoodDescriptions: scale.likelihoodDescriptions, consequenceDescriptions: scale.consequenceDescriptions })) {
        const trimmed = String(text ?? '').trim();
        if (trimmed.length === 0) errors.set(path, SCALE_MESSAGES.describe);
        else if (trimmed.length > BOUNDS.descriptionMaxLength) errors.set(path, SCALE_MESSAGES.tooLong);
      }
      break;
    }
    case 'risk-appetite': {
      const bands = (value as RiskAppetiteValue).bands;
      for (const band of RISK_RATINGS) {
        const entry = bands[band];
        const at = `bands.${band}`;
        if (!wholeWithin(entry.reviewIntervalMonths, BOUNDS.reviewIntervalMonths)) errors.set(`${at}.reviewIntervalMonths`, MONTHS_MESSAGE);
        const lower = lowerBand(band);
        if (lower === null) continue;
        const previous = bands[lower];
        if (AUTHORITIES.indexOf(entry.authority) < AUTHORITIES.indexOf(previous.authority)) errors.set(`${at}.authority`, `${band} can’t need a weaker authority than ${lower}.`);
        if (previous.treatmentExpected && !entry.treatmentExpected) errors.set(`${at}.treatmentExpected`, `Treatment is expected for ${lower}, so it must be expected for ${band} too.`);
        if (!errors.has(`${at}.reviewIntervalMonths`) && wholeWithin(previous.reviewIntervalMonths, BOUNDS.reviewIntervalMonths) && entry.reviewIntervalMonths > previous.reviewIntervalMonths) {
          errors.set(`${at}.reviewIntervalMonths`, `${band} can’t be reviewed less often than ${lower}.`);
        }
      }
      break;
    }
    case 'record-retention':
      if (!wholeWithin((value as RecordRetentionValue).years, BOUNDS.retentionYears)) errors.set('years', YEARS_MESSAGE);
      break;
    default:
      break;
  }
  return errors;
}

/**
 * The fields whose rules read this one: the same field of the bands either side (the appetite never weakens upward), or
 * the other band boundaries (the bands increase). Leaving one shows the advice at each, so a rule broken by a change
 * shows where it lands.
 */
export function relatedPaths(key: SettingKey, path: string): string[] {
  const parts = path.split('.');
  if (key === 'risk-appetite' && parts[0] === 'bands' && parts.length === 3) {
    const index = RISK_RATINGS.indexOf(parts[1] as Rating);
    return [RISK_RATINGS[index - 1], RISK_RATINGS[index + 1]].flatMap((band) => (band ? [`bands.${band}.${parts[2]}`] : []));
  }
  if (key === 'risk-scale' && parts[0] === 'bands') return ['bands.lowMax', 'bands.moderateMax', 'bands.highMax'].filter((other) => other !== path);
  return [];
}

/** A served problem's words at its field: the field's own message where the contract names one. */
export function problemMessage(key: SettingKey, problem: SettingProblem): string {
  const { path, code } = problem;
  if (path === 'reason') return code === 'too-long' ? REASON_TOO_LONG : REASON_REQUIRED;
  const parts = path.split('.');
  if (key === 'risk-scale') {
    if (path === 'bands.moderateMax' && code === 'not-increasing') return SCALE_MESSAGES.moderateNotAbove;
    if (path === 'bands.highMax' && code === 'not-increasing') return SCALE_MESSAGES.highNotAbove;
    if (path === 'bands.highMax' && code === 'band-empty') return SCALE_MESSAGES.criticalEmpty;
    if (code === 'too-long') return SCALE_MESSAGES.tooLong;
    if (parts[0] !== 'bands') return SCALE_MESSAGES.describe;
  }
  if (key === 'risk-appetite') {
    const band = parts[1] as Rating;
    const lower = lowerBand(band) ?? band;
    if (code === 'authority-weakens') return `${band} can’t need a weaker authority than ${lower}.`;
    if (code === 'treatment-dropped') return `Treatment is expected for ${lower}, so it must be expected for ${band} too.`;
    if (code === 'interval-lengthens') return `${band} can’t be reviewed less often than ${lower}.`;
    if (path.endsWith('reviewIntervalMonths')) return MONTHS_MESSAGE;
  }
  if (key === 'record-retention' && path === 'years') return YEARS_MESSAGE;
  // A choice the server did not take, or a problem the UI-SPEC words no message for.
  return CHOOSE_ANOTHER;
}

/** The refused fields, one message per path; a reason problem is left to the confirmation, which stays open for it. */
export function fieldProblems(key: SettingKey, problems: readonly SettingProblem[]): Map<string, string> {
  const fields = new Map<string, string>();
  for (const problem of problems) {
    if (problem.path === 'reason' || fields.has(problem.path)) continue;
    fields.set(problem.path, problemMessage(key, problem));
  }
  return fields;
}

/** The setting's own change log address (X-78's `Open in the change log`), in the change log's canonical form. */
export function settingChangeLogHref(key: SettingKey): string {
  return `/app/admin/change-log?${changeLogSearch({ area: 'configuration', subjectType: 'setting', subjectRef: key, page: 1, pageSize: 25 })}`;
}

/** The invalid summary's title: `{k} {value needs|values need} fixing`. */
export function invalidTitle(count: number): string {
  return count === 1 ? '1 value needs fixing' : `${count} values need fixing`;
}

/** A field's element id, so the invalid summary links to it. */
export function fieldId(path: string): string {
  return `setting-${path.replace(/[^A-Za-z0-9]+/g, '-')}`;
}

/* ---- Conflicts (X-56's single-record form) ---- */

export type FieldConflict = { path: string; mine: Leaf; theirs: Leaf };

/**
 * Rebases a draft on the newer value: a field only they changed takes theirs, a field only the Admin changed keeps the
 * Admin's, and a field both changed differently is a conflict that keeps the Admin's until chosen.
 */
export function rebaseDraft<V extends SettingValue>(base: V, draft: V, current: V): { draft: V; conflicts: FieldConflict[] } {
  let next = draft;
  const conflicts: FieldConflict[] = [];
  const baseLeaves = flattenValue(base);
  const draftLeaves = flattenValue(draft);
  for (const [path, theirs] of flattenValue(current)) {
    const was = baseLeaves.get(path);
    const mine = draftLeaves.get(path) ?? null;
    if (theirs === was) continue;
    if (mine === was) next = withLeaf(next, path, theirs);
    else if (mine !== theirs) conflicts.push({ path, mine, theirs });
  }
  return { draft: next, conflicts };
}

export function conflictTitle(key: SettingKey): string {
  return `${SETTING_LABELS[key]} changed while you were editing`;
}
