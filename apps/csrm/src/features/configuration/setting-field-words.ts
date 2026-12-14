import { AUTHORITY_LABELS } from '../acceptance/decision-record-model';

/*
 * Phase 22 (22-20; 22-UI-SPEC §6.1 to §6.6; X-74, X-78): the words a setting's fields read in, wherever a field is shown:
 * the confirmation's comparison, the setting pages and the change log's cells, sheet and history (22 verification gap 6:
 * SC3's `6 months → 3 months`). One formatter, free of any validation library and of the access review's modules, so
 * the change log can read it with no import cycle. Field paths are the dotted leaf paths Strapi records and its
 * problems name (`bands.High.reviewIntervalMonths`).
 */

export const SETTING_KEYS = ['risk-scale', 'risk-appetite', 'review-policy', 'ai-data-policy', 'record-retention'] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export function isSettingKey(value: unknown): value is SettingKey {
  return typeof value === 'string' && (SETTING_KEYS as readonly string[]).includes(value);
}

export const RISK_RATINGS = ['Low', 'Moderate', 'High', 'Critical'] as const;
export type Rating = (typeof RISK_RATINGS)[number];
export const LIKELIHOOD_LEVELS = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const;
export type LikelihoodLevel = (typeof LIKELIHOOD_LEVELS)[number];
export const CONSEQUENCE_LEVELS = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'] as const;
export type ConsequenceLevel = (typeof CONSEQUENCE_LEVELS)[number];
export const IMPACT_AREAS = ['financial', 'operational', 'regulatoryLegal', 'reputational', 'privacy', 'safety'] as const;
export type ImpactArea = (typeof IMPACT_AREAS)[number];
export const AUTHORITIES = ['risk-owner', 'risk-owner-with-executive-approval', 'executive-exception'] as const;
export type Authority = (typeof AUTHORITIES)[number];
export const PEER_APPROVALS = ['critical', 'high', 'all', 'off'] as const;
export type PeerApproval = (typeof PEER_APPROVALS)[number];

/** X-78 and X-74: an empty value. */
export const NOT_SET = 'Not set';

export const PEER_APPROVAL_LABEL = 'Peer approval is needed for';
export const PEER_APPROVAL_LABELS: Readonly<Record<PeerApproval, string>> = {
  critical: 'Any Critical residual risk',
  high: 'Any High or Critical residual risk',
  all: 'Every assessment',
  off: 'Never',
};

export const IMPACT_AREA_LABELS: Readonly<Record<ImpactArea, string>> = {
  financial: 'Financial',
  operational: 'Operational',
  regulatoryLegal: 'Regulatory and legal',
  reputational: 'Reputational',
  privacy: 'Privacy',
  safety: 'Safety',
};

export const LEVEL_SCORES: Readonly<Record<LikelihoodLevel | ConsequenceLevel, number>> = {
  Rare: 1, Unlikely: 2, Possible: 3, Likely: 4, 'Almost certain': 5,
  Insignificant: 1, Minor: 2, Moderate: 3, Major: 4, Severe: 5,
};

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The AI data policy's two fields, by their paths (taken from keys, so no field name reads as copy). */
export const AI_POLICY_PATHS = Object.keys({ ceiling: 0, unclassifiedDefault: 0 }) as ['ceiling', 'unclassifiedDefault'];

/** A leaf value of a setting. */
export type SettingLeaf = string | number | boolean | null;

const BAND_BOUNDARY_LABELS: Readonly<Record<string, string>> = { lowMax: 'Low: highest score', moderateMax: 'Moderate: highest score', highMax: 'High: highest score' };
const APPETITE_FIELD_LABELS: Readonly<Record<string, string>> = { authority: 'who decides', treatmentExpected: 'treatment expected', reviewIntervalMonths: 'review within' };

const member = (values: readonly string[], value: string | undefined) => value !== undefined && values.includes(value);

/** Whether a dotted path names one of the setting's fields, so it has the confirmation's words. */
export function isSettingFieldPath(key: SettingKey, path: string): boolean {
  const parts = path.split('.');
  switch (key) {
    case 'review-policy':
      return path === 'peerApproval';
    case 'record-retention':
      return path === 'years';
    case 'ai-data-policy':
      return (AI_POLICY_PATHS as readonly string[]).includes(path);
    case 'risk-appetite':
      return parts.length === 3 && parts[0] === 'bands' && member(RISK_RATINGS, parts[1]) && parts[2] !== undefined && parts[2] in APPETITE_FIELD_LABELS;
    case 'risk-scale':
      if (parts[0] === 'bands') return parts.length === 2 && parts[1] !== undefined && parts[1] in BAND_BOUNDARY_LABELS;
      if (parts[0] === 'likelihoodDescriptions') return parts.length === 2 && member(LIKELIHOOD_LEVELS, parts[1]);
      return parts.length === 3 && parts[0] === 'consequenceDescriptions' && member(CONSEQUENCE_LEVELS, parts[1]) && member(IMPACT_AREAS, parts[2]);
  }
}

/** A field's name in the comparison, the invalid summary and the change log (22-UI-SPEC §6.2 to §6.6). */
export function fieldLabel(key: SettingKey, path: string): string {
  const parts = path.split('.');
  switch (key) {
    case 'review-policy':
      return PEER_APPROVAL_LABEL;
    case 'record-retention':
      return 'Years to keep records';
    case 'ai-data-policy':
      return path === 'unclassifiedDefault' ? 'Unclassified requests are treated as' : 'Approved ceiling';
    case 'risk-appetite': {
      const [, band, field] = parts;
      const name = APPETITE_FIELD_LABELS[field ?? ''] ?? field;
      return `${band}: ${name}`;
    }
    case 'risk-scale': {
      if (parts[0] === 'bands') return BAND_BOUNDARY_LABELS[parts[1] ?? ''] ?? parts[1] ?? '';
      if (parts[0] === 'likelihoodDescriptions') {
        const level = parts[1] as LikelihoodLevel;
        return `Likelihood: ${level} (${LEVEL_SCORES[level]})`;
      }
      const level = parts[1] as ConsequenceLevel;
      return `${IMPACT_AREA_LABELS[parts[2] as ImpactArea]}: ${level} (${LEVEL_SCORES[level]})`;
    }
  }
}

/** A field's value as the page, the comparison and the change log show it. */
export function fieldValueText(key: SettingKey, path: string, value: SettingLeaf | undefined): string {
  if (value === null || value === undefined || value === '') return NOT_SET;
  switch (key) {
    case 'review-policy':
      return PEER_APPROVAL_LABELS[value as PeerApproval] ?? String(value);
    case 'record-retention':
      return plural(Number(value), 'year', 'years');
    case 'risk-appetite':
      if (path.endsWith('.authority')) return AUTHORITY_LABELS[value as Authority] ?? String(value);
      if (path.endsWith('.treatmentExpected')) return value ? 'Yes' : 'No';
      return plural(Number(value), 'month', 'months');
    default:
      return String(value);
  }
}
