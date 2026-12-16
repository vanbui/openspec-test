import { BookOpen, Database, Layers, Server, type LucideIcon } from 'lucide-react';
import { TODAY } from './format';
import { nextSeq } from './store';
import { addRisk, log, updateRisk } from './actions';
import { classLabel, critLabel, residual } from './domain';
import type { AssessmentRequest, DB, HistoryItem, Risk } from './types';

/*
  Reference data: risk types, controls, information systems and information
  assets. One config per collection drives the list, the forms, the record
  page and the CSV import, so the four collections behave the same way.
  Mutations take the draft DB, like lib/actions.ts.
*/

export const collectionKeys = ['risk-types', 'controls', 'information-systems', 'information-assets'] as const;
export type CollectionKey = (typeof collectionKeys)[number];

export const isCollection = (k: unknown): k is CollectionKey =>
  typeof k === 'string' && (collectionKeys as readonly string[]).includes(k);

/* A record as the admin screens see it. Extra optional fields (history,
   applicable controls, system owner…) ride along in the same objects. */
export type AdminRecord = {
  id: string;
  name: string;
  history?: HistoryItem[];
  createdAt?: string;
  updatedAt?: string;
  [k: string]: unknown;
};

export type FieldKind = 'text' | 'longtext' | 'select' | 'boolean' | 'person' | 'controls';

export type FieldSpec = {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  max?: number;
  options?: { value: string; label: string }[];
  hint?: string;
  /** Other header names the CSV import accepts for this field */
  aliases?: string[];
  /** Short line for the import guidance */
  format?: string;
  /** Lay out across both form columns */
  wide?: boolean;
};

export type CollectionConfig = {
  key: CollectionKey;
  /** Sentence-case singular, e.g. "Control" */
  label: string;
  plural: string;
  /** In running text, e.g. "control" */
  running: string;
  runningPlural: string;
  description: string;
  icon: LucideIcon;
  /** The field that identifies a record in a CSV row */
  naturalKey: 'name' | 'number';
  fields: FieldSpec[];
  idPrefix: string;
};

const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));

export const controlTypeLabel = { PREVENTIVE: 'Preventive', DETECTIVE: 'Detective', CORRECTIVE: 'Corrective', COMPENSATING: 'Compensating' } as const;
export const environmentLabel = { PRODUCTION: 'Production', NON_PRODUCTION: 'Non-production' } as const;
export const deploymentLabel = { ON_PREM: 'On-premises', CLOUD: 'Cloud', SAAS: 'SaaS' } as const;
export const lifecycleLabel = { NEW: 'New', CHANGED: 'Changed', EXISTING: 'Existing', DECOMMISSIONING: 'Decommissioning' } as const;
export const riskCategories = ['Confidentiality', 'Integrity', 'Availability', 'Supply chain', 'Compliance'];

const name = (label = 'Name'): FieldSpec => ({ key: 'name', label, kind: 'text', required: true, max: 120, wide: true, format: 'Text, up to 120 characters' });
const description: FieldSpec = { key: 'description', label: 'Description', kind: 'longtext', max: 2000, wide: true, format: 'Text, up to 2,000 characters' };

export const collections: Record<CollectionKey, CollectionConfig> = {
  'risk-types': {
    key: 'risk-types',
    label: 'Risk type',
    plural: 'Risk types',
    running: 'risk type',
    runningPlural: 'risk types',
    description: 'The kinds of harm a risk can describe. Every risk names one, and each lists the controls that usually apply.',
    icon: Layers,
    naturalKey: 'name',
    idPrefix: 'rt',
    fields: [
      name(),
      { key: 'category', label: 'Category', kind: 'select', required: true, options: riskCategories.map((c) => ({ value: c, label: c })), format: riskCategories.join(', ') },
      description,
      {
        key: 'applicableControlIds',
        label: 'Applicable controls',
        kind: 'controls',
        wide: true,
        hint: 'Suggested first when an analyst links controls to a risk of this type.',
        aliases: ['controls'],
        format: 'Control numbers separated by semicolons, e.g. CTL-001; CTL-005',
      },
    ],
  },
  controls: {
    key: 'controls',
    label: 'Control',
    plural: 'Controls',
    running: 'control',
    runningPlural: 'controls',
    description: 'Safeguards that reduce a risk. Analysts link them to risks with a status and an effectiveness rating.',
    icon: BookOpen,
    naturalKey: 'number',
    idPrefix: 'c',
    fields: [
      { key: 'number', label: 'Control number', kind: 'text', required: true, max: 40, hint: 'For example CTL-017. Must be unique.', aliases: ['controlnumber', 'number', 'id'], format: 'Text, unique' },
      name(),
      { key: 'controlType', label: 'Control type', kind: 'select', required: true, options: opts(controlTypeLabel), aliases: ['type'], format: Object.values(controlTypeLabel).join(', ') },
      { key: 'framework', label: 'Framework', kind: 'text', required: true, max: 80, hint: 'For example Essential Eight or ISO/IEC 27001.', format: 'Text' },
      { key: 'frameworkVersion', label: 'Framework version', kind: 'text', max: 40, aliases: ['version'], format: 'Text' },
      { key: 'controlReference', label: 'Control reference', kind: 'text', max: 120, aliases: ['reference', 'ref'], format: 'Text, e.g. A.5.18' },
      description,
    ],
  },
  'information-systems': {
    key: 'information-systems',
    label: 'Information system',
    plural: 'Information systems',
    running: 'information system',
    runningPlural: 'information systems',
    description: 'Applications and platforms that requests and risks refer to.',
    icon: Server,
    naturalKey: 'name',
    idPrefix: 's',
    fields: [
      name(),
      description,
      { key: 'systemType', label: 'System type', kind: 'text', max: 80, aliases: ['type'], format: 'Text, e.g. Web application' },
      { key: 'ownerId', label: 'System owner', kind: 'person', aliases: ['owner'], format: 'A person’s full name' },
      { key: 'environment', label: 'Environment', kind: 'select', required: true, options: opts(environmentLabel), format: Object.values(environmentLabel).join(', ') },
      { key: 'deploymentModel', label: 'Deployment model', kind: 'select', required: true, options: opts(deploymentLabel), aliases: ['deployment'], format: Object.values(deploymentLabel).join(', ') },
      { key: 'businessCriticality', label: 'Business criticality', kind: 'select', required: true, options: opts(critLabel), aliases: ['criticality'], format: Object.values(critLabel).join(', ') },
      { key: 'lifecycleState', label: 'Lifecycle state', kind: 'select', required: true, options: opts(lifecycleLabel), aliases: ['lifecycle'], format: Object.values(lifecycleLabel).join(', ') },
      { key: 'hostingLocation', label: 'Hosting location', kind: 'text', max: 120, aliases: ['hosting', 'location'], format: 'Text' },
      { key: 'internetFacing', label: 'Internet facing', kind: 'boolean', format: 'Yes or No' },
      { key: 'externalAccessRequired', label: 'External access required', kind: 'boolean', aliases: ['externalaccess'], format: 'Yes or No' },
    ],
  },
  'information-assets': {
    key: 'information-assets',
    label: 'Information asset',
    plural: 'Information assets',
    running: 'information asset',
    runningPlural: 'information assets',
    description: 'The data a system holds, with how sensitive it is.',
    icon: Database,
    naturalKey: 'name',
    idPrefix: 'a',
    fields: [
      name(),
      description,
      { key: 'type', label: 'Asset type', kind: 'text', max: 80, aliases: ['type', 'assettype'], format: 'Text, e.g. Database' },
      { key: 'location', label: 'Location', kind: 'text', max: 120, hint: 'Usually the system that holds it.', format: 'Text' },
      { key: 'dataClassification', label: 'Data classification', kind: 'select', required: true, options: opts(classLabel), aliases: ['classification'], format: Object.values(classLabel).join(', ') },
      { key: 'containsPersonalData', label: 'Contains personal data', kind: 'boolean', aliases: ['personaldata', 'personal'], format: 'Yes or No' },
      { key: 'containsCreditCardData', label: 'Contains card data', kind: 'boolean', aliases: ['carddata', 'creditcarddata', 'card'], format: 'Yes or No' },
      { key: 'containsLegalData', label: 'Contains legal data', kind: 'boolean', aliases: ['legaldata', 'legal'], format: 'Yes or No' },
      { key: 'comments', label: 'Comments', kind: 'longtext', max: 2000, wide: true, format: 'Text' },
    ],
  },
};

const prop: Record<CollectionKey, keyof DB> = {
  'risk-types': 'riskTypes',
  controls: 'controls',
  'information-systems': 'systems',
  'information-assets': 'assets',
};

export function recordsOf(db: DB, key: CollectionKey): AdminRecord[] {
  return db[prop[key]] as unknown as AdminRecord[];
}

export function findRecord(db: DB, key: CollectionKey, id: string) {
  return recordsOf(db, key).find((r) => r.id === id);
}

export const hrefOf = (key: CollectionKey, id: string) => `/app/admin/${key}/${id}`;

/** What a person reads as the record's handle: control number, else name */
export function recordKey(cfg: CollectionConfig, r: AdminRecord) {
  return cfg.naturalKey === 'number' ? String(r.number ?? '') : r.name;
}

export const normalise = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

/* ---------- Form values ---------- */

export type FormValue = string | boolean | string[];
export type FormValues = Record<string, FormValue>;

export function emptyValues(cfg: CollectionConfig): FormValues {
  const v: FormValues = {};
  for (const f of cfg.fields) v[f.key] = f.kind === 'boolean' ? false : f.kind === 'controls' ? [] : '';
  return v;
}

export function toValues(cfg: CollectionConfig, r: AdminRecord): FormValues {
  const v = emptyValues(cfg);
  for (const f of cfg.fields) {
    const x = r[f.key];
    if (f.kind === 'boolean') v[f.key] = !!x;
    else if (f.kind === 'controls') v[f.key] = Array.isArray(x) ? (x as string[]) : [];
    else v[f.key] = typeof x === 'string' ? x : '';
  }
  return v;
}

function fromValues(cfg: CollectionConfig, v: FormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of cfg.fields) {
    const x = v[f.key];
    if (f.kind === 'boolean') out[f.key] = !!x;
    else if (f.kind === 'controls') out[f.key] = Array.isArray(x) ? x : [];
    else if (f.kind === 'person') out[f.key] = typeof x === 'string' && x ? x : null;
    else out[f.key] = typeof x === 'string' ? x.trim() : '';
  }
  return out;
}

/** Field errors, keyed by field. Required, length, and a unique name or number. */
export function validate(db: DB, cfg: CollectionConfig, v: FormValues, selfId?: string): Record<string, string> {
  const e: Record<string, string> = {};
  for (const f of cfg.fields) {
    const x = v[f.key];
    if (f.kind === 'text' || f.kind === 'longtext') {
      const s = typeof x === 'string' ? x.trim() : '';
      if (f.required && !s) e[f.key] = `Enter the ${f.label.toLowerCase()}.`;
      else if (f.max && s.length > f.max) e[f.key] = `Use ${f.max.toLocaleString('en-AU')} characters or fewer (now ${s.length.toLocaleString('en-AU')}).`;
    } else if (f.kind === 'select' && f.required && !x) {
      e[f.key] = `Choose the ${f.label.toLowerCase()}.`;
    }
  }
  const keyField = cfg.naturalKey;
  const keyVal = typeof v[keyField] === 'string' ? normalise(v[keyField] as string) : '';
  if (keyVal && !e[keyField]) {
    const clash = recordsOf(db, cfg.key).find((r) => r.id !== selfId && normalise(String(r[keyField] ?? '')) === keyVal);
    if (clash)
      e[keyField] = `${cfg.label} ${keyField === 'number' ? String(clash.number) : `“${clash.name}”`} already exists. Use a different ${keyField === 'number' ? 'number' : 'name'}.`;
  }
  return e;
}

/* ---------- Display ---------- */

export function displayValue(db: DB, f: FieldSpec, x: unknown): string {
  if (f.kind === 'boolean') return x ? 'Yes' : 'No';
  if (f.kind === 'select') return f.options?.find((o) => o.value === x)?.label ?? (x ? String(x) : 'Not set');
  if (f.kind === 'person') return (typeof x === 'string' && db.people.find((p) => p.id === x)?.name) || 'Not set';
  if (f.kind === 'controls') {
    const ids = Array.isArray(x) ? (x as string[]) : [];
    if (!ids.length) return 'None';
    return ids.map((id) => db.controls.find((c) => c.id === id)?.number ?? id).join(', ');
  }
  const s = typeof x === 'string' ? x.trim() : '';
  return s || 'Not set';
}

/* ---------- Mutations ---------- */

const now = () => new Date(TODAY.getTime() + (Date.now() % 3_600_000)).toISOString();

function listed(items: string[]) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function createRecord(d: DB, key: CollectionKey, me: string, v: FormValues, via: 'form' | 'import' = 'form') {
  const cfg = collections[key];
  const id = `${cfg.idPrefix}-${nextSeq(d)}`;
  const at = now();
  const rec: AdminRecord = {
    ...(fromValues(cfg, v) as { name: string }),
    id,
    createdAt: at,
    updatedAt: at,
    history: [{ at, actorId: me, text: via === 'import' ? 'Created by CSV import' : `Created the ${cfg.running}` }],
  };
  recordsOf(d, key).push(rec);
  if (via === 'form') log(d, me, `added the ${cfg.running} ${recordKey(cfg, rec)}`, hrefOf(key, id));
  return id;
}

/** Applies changed fields only; returns the labels of what changed */
export function updateRecord(d: DB, key: CollectionKey, id: string, me: string, v: Partial<FormValues>, via: 'form' | 'import' = 'form') {
  const cfg = collections[key];
  const rec = findRecord(d, key, id);
  if (!rec) return [];
  const next = fromValues(cfg, { ...toValues(cfg, rec), ...v } as FormValues);
  const changed: string[] = [];
  for (const f of cfg.fields) {
    if (JSON.stringify(rec[f.key] ?? (f.kind === 'boolean' ? false : f.kind === 'controls' ? [] : f.kind === 'person' ? null : '')) !== JSON.stringify(next[f.key])) {
      changed.push(f.label.toLowerCase());
      rec[f.key] = next[f.key];
    }
  }
  if (changed.length) {
    const at = now();
    rec.updatedAt = at;
    rec.history = [
      { at, actorId: me, text: `${via === 'import' ? 'CSV import changed' : 'Changed'} ${listed(changed)}` },
      ...(rec.history ?? []),
    ];
    if (via === 'form') log(d, me, `edited the ${cfg.running} ${recordKey(cfg, rec)}`, hrefOf(key, id));
  }
  return changed;
}

/* ---------- Where used ---------- */

export type Usage = {
  risks: Risk[];
  openRisks: Risk[];
  requests: AssessmentRequest[];
  /** Controls: risk types that list it. Risk types: its applicable controls. */
  related: AdminRecord[];
  /** Controls: how risks hold it */
  byStatus?: Record<string, number>;
};

const isOpen = (r: Risk) => !r.withdrawn && !r.closureDate;

export function usageOf(db: DB, key: CollectionKey, id: string): Usage {
  let risks: Risk[] = [];
  let requests: AssessmentRequest[] = [];
  let related: AdminRecord[] = [];
  let byStatus: Record<string, number> | undefined;
  if (key === 'risk-types') {
    risks = db.risks.filter((r) => r.riskTypeId === id && !r.withdrawn);
    const rt = findRecord(db, key, id);
    const ids = (rt?.applicableControlIds as string[] | undefined) ?? [];
    related = recordsOf(db, 'controls').filter((c) => ids.includes(c.id));
  } else if (key === 'controls') {
    risks = db.risks.filter((r) => !r.withdrawn && r.controls.some((c) => c.controlId === id));
    byStatus = {};
    for (const r of risks) for (const c of r.controls) if (c.controlId === id) byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
    related = recordsOf(db, 'risk-types').filter((t) => ((t.applicableControlIds as string[] | undefined) ?? []).includes(id));
  } else if (key === 'information-systems') {
    risks = db.risks.filter((r) => r.systemId === id && !r.withdrawn);
    requests = db.requests.filter((r) => r.systemIds.includes(id));
  } else {
    risks = db.risks.filter((r) => r.assetId === id && !r.withdrawn);
    requests = db.requests.filter((r) => r.assetIds.includes(id));
  }
  const order = { Critical: 0, High: 1, Moderate: 2, Low: 3 };
  risks = [...risks].sort((a, b) => order[residual(a)] - order[residual(b)] || a.number.localeCompare(b.number));
  return { risks, openRisks: risks.filter(isOpen), requests, related, byStatus };
}

/** Short "Used in" line for list rows */
export function usageLine(u: Usage) {
  const parts: string[] = [];
  if (u.openRisks.length) parts.push(`${u.openRisks.length} open risk${u.openRisks.length === 1 ? '' : 's'}`);
  if (u.requests.length) parts.push(`${u.requests.length} request${u.requests.length === 1 ? '' : 's'}`);
  return parts.join(' · ') || 'Not used';
}

/* ---------- CSV import ---------- */

export type ImportCheck = {
  row: number;
  key: string;
  state: 'create' | 'update' | 'unchanged' | 'rejected';
  errors: string[];
  warnings: string[];
  details: string[];
  payload: { id?: string; values: Partial<FormValues> };
};

const yes = new Set(['yes', 'y', 'true', '1']);
const no = new Set(['no', 'n', 'false', '0']);
const token = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Reads one CSV cell into a form value. undefined = leave unchanged. */
function readCell(
  db: DB,
  f: FieldSpec,
  raw: string,
  errors: string[],
  warnings: string[],
): FormValue | undefined {
  const s = raw.trim();
  if (!s) return undefined;
  if (s.toUpperCase() === '#CLEAR') {
    if (f.required) {
      errors.push(`${f.label} can’t be cleared; it’s required.`);
      return undefined;
    }
    return f.kind === 'boolean' ? false : f.kind === 'controls' ? [] : '';
  }
  switch (f.kind) {
    case 'text':
    case 'longtext':
      if (f.max && s.length > f.max) {
        errors.push(`${f.label} is ${s.length.toLocaleString('en-AU')} characters; the limit is ${f.max.toLocaleString('en-AU')}.`);
        return undefined;
      }
      return s;
    case 'select': {
      const hit = f.options?.find((o) => token(o.value) === token(s) || token(o.label) === token(s));
      if (!hit) {
        errors.push(`${f.label}: “${s}” isn’t one of ${listed(f.options?.map((o) => o.label) ?? []).replace(/ and /, ' or ')}.`);
        return undefined;
      }
      return hit.value;
    }
    case 'boolean':
      if (yes.has(s.toLowerCase())) return true;
      if (no.has(s.toLowerCase())) return false;
      errors.push(`${f.label}: use Yes or No, not “${s}”.`);
      return undefined;
    case 'person': {
      const p = db.people.find((x) => normalise(x.name) === normalise(s));
      if (!p) {
        warnings.push(`No person called “${s}”, so ${f.label.toLowerCase()} is left as it is.`);
        return undefined;
      }
      return p.id;
    }
    case 'controls': {
      const ids: string[] = [];
      const unknown: string[] = [];
      for (const part of s.split(/[;,]/).map((x) => x.trim()).filter(Boolean)) {
        const c = db.controls.find((x) => normalise(x.number) === normalise(part));
        if (c) ids.push(c.id);
        else unknown.push(part);
      }
      if (unknown.length) warnings.push(`Skipped unknown control${unknown.length === 1 ? '' : 's'} ${listed(unknown)}.`);
      return ids;
    }
  }
}

export function checkImport(db: DB, key: CollectionKey, rows: { row: number; values: Record<string, string> }[]): ImportCheck[] {
  const cfg = collections[key];
  const keyField = cfg.fields.find((f) => f.key === cfg.naturalKey)!;
  const seen = new Map<string, number>();
  return rows.map(({ row, values }) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const details: string[] = [];
    const rawKey = (values[cfg.naturalKey] ?? '').trim();
    const k = normalise(rawKey);
    if (!k) {
      return { row, key: '', state: 'rejected', errors: [`${keyField.label} is missing.`], warnings, details, payload: { values: {} } };
    }
    if (seen.has(k)) {
      return { row, key: rawKey, state: 'rejected', errors: [`Same ${keyField.label.toLowerCase()} as row ${seen.get(k)}; only the first is imported.`], warnings, details, payload: { values: {} } };
    }
    seen.set(k, row);
    const existing = recordsOf(db, key).find((r) => normalise(String(r[cfg.naturalKey] ?? '')) === k);
    const parsed: Partial<FormValues> = {};
    for (const f of cfg.fields) {
      if (f.key === cfg.naturalKey) continue;
      const v = readCell(db, f, values[f.key] ?? '', errors, warnings);
      if (v !== undefined) parsed[f.key] = v;
    }
    if (existing) {
      const exact = String(existing[cfg.naturalKey] ?? '');
      if (exact !== rawKey) warnings.push(`Matches “${exact}” apart from capitals or spacing, so it’s read as that ${cfg.running}. The stored ${keyField.label.toLowerCase()} is kept.`);
      if (errors.length) return { row, key: rawKey, state: 'rejected', errors, warnings, details, payload: { values: {} } };
      const before = toValues(cfg, existing);
      for (const f of cfg.fields) {
        if (!(f.key in parsed)) continue;
        if (JSON.stringify(before[f.key]) !== JSON.stringify(parsed[f.key]))
          details.push(changeLine(f.label, displayValue(db, f, before[f.key]), displayValue(db, f, parsed[f.key])));
        else delete parsed[f.key];
      }
      return {
        row,
        key: exact,
        state: details.length ? 'update' : 'unchanged',
        errors,
        warnings,
        details: details.length ? details : ['Same as the stored record.'],
        payload: { id: existing.id, values: parsed },
      };
    }
    for (const f of cfg.fields) {
      if (f.required && f.key !== cfg.naturalKey && !(f.key in parsed) && !errors.some((e) => e.startsWith(f.label))) errors.push(`${f.label} is missing.`);
      if (f.key === cfg.naturalKey && f.max && rawKey.length > f.max) errors.push(`${f.label} is longer than ${f.max} characters.`);
    }
    if (errors.length) return { row, key: rawKey, state: 'rejected', errors, warnings, details, payload: { values: {} } };
    details.push(`New ${cfg.running}.`);
    return { row, key: rawKey, state: 'create', errors, warnings, details, payload: { values: { ...parsed, [cfg.naturalKey]: rawKey } } };
  });
}


/** "Label: before → after", trimmed around where long texts start to differ */
function changeLine(label: string, a: string, b: string) {
  if (a.length <= 48 && b.length <= 48) return `${label}: ${a} → ${b}`;
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  const start = p > 24 ? Math.max(0, a.lastIndexOf(' ', p - 12) + 1) : 0;
  const cut = (x: string) => `${start ? '…' : ''}${x.slice(start, start + 44)}${start + 44 < x.length ? '…' : ''}`;
  return `${label}: ${cut(a)} → ${cut(b)}`;
}

export function commitImport(d: DB, key: CollectionKey, me: string, rows: ImportCheck[]) {
  const cfg = collections[key];
  let created = 0;
  let updated = 0;
  for (const r of rows) {
    if (r.state === 'create') {
      createRecord(d, key, me, { ...emptyValues(cfg), ...r.payload.values } as FormValues, 'import');
      created++;
    } else if (r.state === 'update' && r.payload.id) {
      updateRecord(d, key, r.payload.id, me, r.payload.values, 'import');
      updated++;
    }
  }
  if (created || updated)
    log(d, me, `imported ${cfg.runningPlural}: ${created} created, ${updated} updated`, `/app/admin/${key}`);
  return { created, updated };
}

/* Invented sample files, one per collection, with a mix of good and bad rows */
export const sampleCsv: Record<CollectionKey, { fileName: string; csv: string }> = {
  'risk-types': {
    fileName: 'risk-types-sample.csv',
    csv: [
      'Name,Category,Description,Applicable controls,Notes',
      'Credential stuffing,Confidentiality,Attackers reuse leaked passwords against our sign-in pages.,CTL-001; CTL-016,From the 2026 threat review',
      'Data leakage,Confidentiality,"Sensitive data leaves its approved boundary, by accident or on purpose, including printouts.",CTL-012; CTL-007,',
      'Physical intrusion,Availability,Someone enters a site or depot without authority.,CTL-099,',
      ',Integrity,A row without a name,,',
      'Cloud cost exhaustion,Finance,Usage spikes exhaust the cloud budget and services are throttled.,,',
      'Credential  Stuffing,Confidentiality,Repeated row,,',
    ].join('\n'),
  },
  controls: {
    fileName: 'controls-sample.csv',
    csv: [
      'Control number,Name,Type,Framework,Version,Reference,Description',
      'CTL-017,Phishing-resistant MFA for administrators,Preventive,Essential Eight,2023,MFA · ML3,Administrators sign in with a hardware security key.',
      'CTL-008,Security event logging and alerting,Detective,NIST CSF,2.0,DE.CM-01,"Authentication, admin and data-access events reach the SIEM within two minutes."',
      'CTL-018,Removable media blocked,Preventive,,2022,A.7.10,USB storage is blocked on corporate laptops.',
      'CTL-019,Quarterly restore test,Recovery,ISO/IEC 27001,2022,A.8.13,A full restore is tested each quarter.',
      'ctl-002,Application control on workstations,Preventive,Essential Eight,2023,App control · ML2,Only approved executables run on user workstations.',
      'CTL-004,Daily backups with offline copy,Corrective,Essential Eight,2023,Backups · ML2,"Backups run daily, one copy is offline, and restores are tested each quarter."',
    ].join('\n'),
  },
  'information-systems': {
    fileName: 'information-systems-sample.csv',
    csv: [
      'Name,Description,System type,Owner,Environment,Deployment model,Business criticality,Lifecycle state,Hosting location,Internet facing,External access required',
      'Asset maintenance planner,Plans preventive maintenance for poles and wires.,Web application,Daniel Ortiz,Production,Cloud,High,New,Sydney cloud region,No,Yes',
      'Customer portal,"Web and mobile self-service for account, billing and payments.",Web application,Priya Nair,Production,Cloud,High,Existing,Sydney cloud region,Yes,No',
      'Vegetation survey app,Records tree clearance near power lines.,Mobile application,Jordan Smith,Production,SaaS,Moderate,New,Provider,Yes,Yes',
      'Load forecasting sandbox,Experiments with demand forecasts.,Analytics,,Staging,Cloud,Low,New,Sydney cloud region,No,No',
      'Depot kiosk,Self-service kiosks at depots.,Kiosk,,Production,On-premises,Moderate,Changed,Depots,maybe,No',
    ].join('\n'),
  },
  'information-assets': {
    fileName: 'information-assets-sample.csv',
    csv: [
      'Name,Description,Asset type,Location,Data classification,Contains personal data,Contains card data,Contains legal data,Comments',
      'Vegetation survey photos,Geotagged photos of trees near lines.,Object store,Vegetation survey app,Internal,No,No,No,',
      'Payroll records,"Pay rates, bank accounts, tax file numbers and leave balances.",Database,CloudPay payroll,Restricted,Yes,No,Yes,Legal holds apply to some records.',
      'Contractor licences,Copies of trade licences and insurance.,Documents,Contractor portal,Confidential,Yes,No,Yes,',
      'Grid Telemetry,Live substation measurements and control signals.,Stream,Grid telemetry gateway,Critical infrastructure sensitive,No,No,No,',
      ',Unnamed export,Spreadsheet,,Internal,No,No,No,',
    ].join('\n'),
  },
};

/* ---------- Risk import (into one assessment) ---------- */

export const riskImportFields: FieldSpec[] = [
  { key: 'number', label: 'Risk number', kind: 'text', aliases: ['risknumber', 'number', 'id'], format: 'Blank creates a risk; a number already on this assessment updates it' },
  { key: 'title', label: 'Title', kind: 'text', required: true, max: 160, aliases: ['risk', 'name', 'risktitle'], format: 'Text, up to 160 characters' },
  { key: 'riskStatement', label: 'Description', kind: 'longtext', required: true, max: 2000, aliases: ['statement', 'riskstatement', 'description'], format: 'What could happen, and why' },
  { key: 'riskTypeId', label: 'Risk type', kind: 'text', required: true, aliases: ['type', 'risktype'], format: 'A risk type’s name, e.g. Unauthorised access' },
  { key: 'inherentL', label: 'Inherent likelihood', kind: 'text', required: true, aliases: ['likelihood', 'inherentlikelihood'], format: '1 to 5, or Rare … Almost certain' },
  { key: 'inherentC', label: 'Inherent consequence', kind: 'text', required: true, aliases: ['consequence', 'inherentconsequence'], format: '1 to 5, or Insignificant … Severe' },
  { key: 'residualL', label: 'Residual likelihood', kind: 'text', aliases: ['residuallikelihood'], format: '1 to 5; blank uses the inherent value' },
  { key: 'residualC', label: 'Residual consequence', kind: 'text', aliases: ['residualconsequence'], format: '1 to 5; blank uses the inherent value' },
  { key: 'ownerId', label: 'Risk owner', kind: 'text', aliases: ['owner', 'riskowner'], format: 'A person’s full name' },
];

export type RiskImportCheck = Omit<ImportCheck, 'payload'> & {
  payload: { id?: string; fields: Partial<Risk> };
};

const L_LABELS = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'];
const C_LABELS = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'];

function readLevel(raw: string, label: string, names: string[], errors: string[]): Risk['inherentL'] | undefined {
  const s = raw.trim();
  if (!s) return undefined;
  const n = Number(s);
  if (Number.isInteger(n) && n >= 1 && n <= 5) return n as Risk['inherentL'];
  const i = names.findIndex((x) => token(x) === token(s));
  if (i >= 0) return (i + 1) as Risk['inherentL'];
  errors.push(`${label}: “${s}” isn’t 1 to 5 or one of ${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}.`);
  return undefined;
}

export function checkRiskImport(db: DB, assessmentId: string, rows: { row: number; values: Record<string, string> }[]): RiskImportCheck[] {
  const a = db.assessments.find((x) => x.id === assessmentId);
  const onAssessment = db.risks.filter((r) => r.assessmentId === assessmentId);
  const seenNumbers = new Map<string, number>();
  const seenTitles = new Map<string, number>();
  return rows.map(({ row, values: v }) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const details: string[] = [];
    const num = (v.number ?? '').trim();
    const title = (v.title ?? '').trim();
    const reject = (key: string): RiskImportCheck => ({ row, key, state: 'rejected', errors, warnings, details, payload: { fields: {} } });

    let existing: Risk | undefined;
    if (num) {
      if (seenNumbers.has(normalise(num))) {
        errors.push(`Same risk number as row ${seenNumbers.get(normalise(num))}.`);
        return reject(num);
      }
      seenNumbers.set(normalise(num), row);
      existing = onAssessment.find((r) => normalise(r.number) === normalise(num));
      if (!existing) {
        errors.push(`${num} isn’t on ${a?.number ?? 'this assessment'}. Leave the risk number blank to add a new risk.`);
        return reject(num);
      }
    } else if (title) {
      if (seenTitles.has(normalise(title))) {
        errors.push(`Same title as row ${seenTitles.get(normalise(title))}.`);
        return reject(title);
      }
      seenTitles.set(normalise(title), row);
    }

    const f: Partial<Risk> = {};
    if (title) {
      if (title.length > 160) errors.push(`Title is ${title.length} characters; the limit is 160.`);
      else f.title = title;
    }
    const st = (v.riskStatement ?? '').trim();
    if (st) {
      if (st.length > 2000) errors.push('Description is longer than 2,000 characters.');
      else f.riskStatement = st;
    }
    const rt = (v.riskTypeId ?? '').trim();
    if (rt) {
      const t = db.riskTypes.find((x) => normalise(x.name) === normalise(rt));
      if (t) f.riskTypeId = t.id;
      else errors.push(`Risk type: no risk type called “${rt}”. Add it under Reference data first, or use an existing name.`);
    }
    const iL = readLevel(v.inherentL ?? '', 'Inherent likelihood', L_LABELS, errors);
    const iC = readLevel(v.inherentC ?? '', 'Inherent consequence', C_LABELS, errors);
    const rL = readLevel(v.residualL ?? '', 'Residual likelihood', L_LABELS, errors);
    const rC = readLevel(v.residualC ?? '', 'Residual consequence', C_LABELS, errors);
    if (iL) f.inherentL = iL;
    if (iC) f.inherentC = iC;
    if (rL) f.residualL = rL;
    if (rC) f.residualC = rC;
    const ow = (v.ownerId ?? '').trim();
    if (ow) {
      const p = db.people.find((x) => normalise(x.name) === normalise(ow));
      if (p) f.ownerId = p.id;
      else warnings.push(`No person called “${ow}”, so the risk owner is left ${existing?.ownerId ? 'as it is' : 'blank'}.`);
    }

    if (!existing) {
      if (!title) errors.push('Title is missing.');
      if (!st) errors.push('Description is missing.');
      if (!rt) errors.push('Risk type is missing.');
      if (!(v.inherentL ?? '').trim()) errors.push('Inherent likelihood is missing.');
      if (!(v.inherentC ?? '').trim()) errors.push('Inherent consequence is missing.');
      if (errors.length) return reject(title);
      if (!f.residualL || !f.residualC) {
        f.residualL = f.residualL ?? f.inherentL;
        f.residualC = f.residualC ?? f.inherentC;
        warnings.push('No residual rating given, so it starts at the inherent rating.');
      }
      if (f.residualL! * f.residualC! > f.inherentL! * f.inherentC!) warnings.push('Residual rating is higher than the inherent rating.');
      if (onAssessment.some((r) => !r.withdrawn && normalise(r.title) === normalise(title)))
        warnings.push(`${a?.number} already has a risk with this title; this row adds another.`);
      const tmp = { residualL: f.residualL!, residualC: f.residualC! } as Risk;
      details.push(`New risk · residual ${residual(tmp)}${f.ownerId ? ` · owner ${db.people.find((p) => p.id === f.ownerId)?.name}` : ''}`);
      return { row, key: title, state: 'create', errors, warnings, details, payload: { fields: f } };
    }

    if (errors.length) return reject(existing.number);
    const label: Record<string, string> = {
      title: 'Title',
      riskStatement: 'Description',
      riskTypeId: 'Risk type',
      inherentL: 'Inherent likelihood',
      inherentC: 'Inherent consequence',
      residualL: 'Residual likelihood',
      residualC: 'Residual consequence',
      ownerId: 'Risk owner',
    };
    const show = (k: string, x: unknown) => {
      if (x === null || x === undefined || x === '') return 'Not set';
      if (k === 'riskTypeId') return db.riskTypes.find((t) => t.id === x)?.name ?? String(x);
      if (k === 'ownerId') return db.people.find((p) => p.id === x)?.name ?? String(x);
      if (k === 'inherentL' || k === 'residualL') return `${x} ${L_LABELS[Number(x) - 1]}`;
      if (k === 'inherentC' || k === 'residualC') return `${x} ${C_LABELS[Number(x) - 1]}`;
      return String(x);
    };
    for (const k of Object.keys(f) as (keyof Risk)[]) {
      if (existing[k] === f[k]) {
        delete f[k];
        continue;
      }
      details.push(changeLine(label[k], show(k, existing[k]), show(k, f[k])));
    }
    const after = { ...existing, ...f };
    if (after.residualL * after.residualC > after.inherentL * after.inherentC) warnings.push('Residual rating is higher than the inherent rating.');
    return {
      row,
      key: `${existing.number} · ${existing.title}`,
      state: details.length ? 'update' : 'unchanged',
      errors,
      warnings,
      details: details.length ? details : ['Same as the stored risk.'],
      payload: { id: existing.id, fields: f },
    };
  });
}

export function commitRiskImport(d: DB, assessmentId: string, me: string, rows: RiskImportCheck[]) {
  let created = 0;
  let updated = 0;
  const a = d.assessments.find((x) => x.id === assessmentId);
  for (const r of rows) {
    if (r.state === 'create') {
      const f = r.payload.fields as Partial<Risk> & Pick<Risk, 'title' | 'riskStatement' | 'riskTypeId'>;
      const id = addRisk(d, assessmentId, me, f);
      const risk = d.risks.find((x) => x.id === id);
      if (risk) risk.history[0].text = 'Added by CSV import';
      created++;
    } else if (r.state === 'update' && r.payload.id) {
      updateRisk(d, r.payload.id, me, r.payload.fields, 'Updated by CSV import');
      updated++;
    }
  }
  if (a && (created || updated)) {
    a.history.unshift({ at: now(), actorId: me, text: `Imported risks: ${created} added, ${updated} updated` });
    log(d, me, `imported risks into ${a.number}: ${created} added, ${updated} updated`, `/app/review/assessments/${assessmentId}`);
  }
  return { created, updated };
}

/* Invented sample; the update row uses a risk already on the assessment */
export function riskSampleCsv(db: DB, assessmentId: string) {
  const first = db.risks.find((r) => r.assessmentId === assessmentId && !r.withdrawn);
  const lines = [
    'Risk number,Title,Description,Risk type,Inherent likelihood,Inherent consequence,Residual likelihood,Residual consequence,Owner',
    ',Supplier admin account shared between staff,"The supplier’s admin account is shared, so actions can’t be traced to a person.",Unauthorised access,Likely,Major,Possible,Moderate,Elena Marsh',
    ',Payslip emails sent to old addresses,Leavers keep receiving payslips at personal addresses after they leave.,Privacy breach,4,3,2,3,',
    ',Bank file altered before upload,The payment file can be edited between export and upload.,Payment fraud,3,5,,,Tom Reyes',
    ',Overnight batch has no monitoring,Failed batch jobs are only noticed when staff report missing pay.,Service disruption,6,4,2,4,',
    'RSK-999,Unknown risk number,Something that isn’t on this assessment.,Data leakage,2,2,2,2,',
    ',Vendor support access left open,,Third-party compromise,3,4,2,4,Jordan Smith',
  ];
  if (first)
    lines.splice(2, 0, `${first.number},,,,,,${Math.max(1, first.residualL - 1)},${first.residualC},Elena Marsh`);
  return { fileName: 'risks-sample.csv', csv: lines.join('\n') };
}
