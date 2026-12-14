import { crc32, inflateRawSync } from 'node:zlib';

import { expect, type APIRequestContext } from '@playwright/test';

import { strapiOrigin } from '../harness-urls';
import { personaIdentities, strapiRequest, type Persona, type StrapiResult } from './strapi-api';

/*
 * Phase 18 (18-05; D-29): a risk table's records, created per run through the published operations today's flow uses,
 * never a shared seed. Jane raises and submits a request; Bob picks it up (13's self-assignment), generates the
 * deterministic questionnaire and releases it; Jane answers and submits it; Bob generates the deterministic assessment
 * draft and adds UAT-C-like risks (a statement, an on-scale likelihood and consequence, Jane as the risk owner) until the
 * assessment holds `risks`. The risks are added in one bulk call, `POST /v1/risk_assessments/{assessmentId}/risk_changes`
 * (18-07's operation; 18-12), as the table's own save sends them: creates by key, all or nothing.
 *
 * No Phase 18 fixture consumes Jane's seeded work (the re-check's ruling 3; TE-06): every record here is the run's own,
 * so `performance.spec.ts`'s `/app` as the Requestor keeps its populated state. Test code only; never imported by `src`.
 */

export type RiskTableAssessment = { documentId: string; assessmentNumber: string; riskNumbers: string[] };

const LIKELIHOODS = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const;
const CONSEQUENCES = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Severe'] as const;
const CATEGORIES = ['Access control', 'Data protection', 'Third-party', 'Resilience', 'Change management'] as const;
const STATEMENTS = [
  'Unsigned payment files could be altered before the bank receives them',
  'A shared administrator account could be used without a record of who used it',
  'Backups of the payroll database could fail without anyone noticing',
  'A supplier could keep access to employee records after the contract ends',
  'An unpatched file transfer server could be exploited from the internet',
] as const;

const JOB_POLL_INTERVAL_MS = 500;
const JOB_TIMEOUT_MS = 120_000;

type Json = Record<string, unknown>;

function dataOf(result: StrapiResult): Json {
  const json = result.json as { data?: unknown } | null;
  const data = json && typeof json === 'object' ? json.data : undefined;
  if (!data || typeof data !== 'object') throw new Error(`RISK_TABLE_FIXTURE_NO_DATA:${result.status}`);
  return data as Json;
}

function text(value: unknown, what: string): string {
  if (typeof value !== 'string' || value === '') throw new Error(`RISK_TABLE_FIXTURE_MISSING:${what}`);
  return value;
}

async function call(api: APIRequestContext, identity: Persona, method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, body: unknown, label: string): Promise<StrapiResult> {
  const result = await strapiRequest(api, { identity, method, path, body });
  expect(result.status, `${label} (${method} ${path}${result.reason ? `, ${result.reason}` : ''})`).toBeGreaterThanOrEqual(200);
  expect(result.status, `${label} (${method} ${path}${result.reason ? `, ${result.reason}` : ''})`).toBeLessThan(300);
  return result;
}

/** A person's IdamBox User documentId, from the active-user search an analyst's pickers use. */
async function personId(api: APIRequestContext, search: string, displayName: string): Promise<string> {
  const result = await call(api, 'Bob', 'GET', `/v1/users?search=${encodeURIComponent(search)}`, undefined, `the user search for ${displayName}`);
  const people = ((result.json as { data?: unknown[] } | null)?.data ?? []) as { documentId?: string; displayName?: string }[];
  return text(people.find((person) => person.displayName === displayName)?.documentId, `the documentId of ${displayName}`);
}

/** Polls a generation job until it completes; a failed job fails the fixture with its code. */
async function completedJob(api: APIRequestContext, path: string, label: string): Promise<Json> {
  const deadline = Date.now() + JOB_TIMEOUT_MS;
  for (;;) {
    const job = dataOf(await call(api, 'Bob', 'GET', path, undefined, label));
    if (job.status === 'completed') return job;
    if (job.status === 'failed') throw new Error(`RISK_TABLE_FIXTURE_JOB_FAILED:${label}:${String(job.failureCode ?? '')}`);
    if (Date.now() > deadline) throw new Error(`RISK_TABLE_FIXTURE_JOB_TIMEOUT:${label}`);
    await new Promise((settle) => setTimeout(settle, JOB_POLL_INTERVAL_MS));
  }
}

async function readAssessment(api: APIRequestContext, assessmentId: string): Promise<{ assessmentNumber: string; riskNumbers: string[]; riskIds: string[] }> {
  const data = dataOf(await call(api, 'Bob', 'GET', `/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, undefined, 'the analyst detail'));
  const risks = (Array.isArray(data.risks) ? data.risks : []) as { documentId?: string; riskNumber?: string; withdrawal?: unknown }[];
  const active = risks.filter((risk) => !risk.withdrawal);
  return {
    assessmentNumber: text(data.assessmentNumber, 'the assessment number'),
    riskNumbers: active.map((risk) => text(risk.riskNumber, 'a risk number')),
    riskIds: active.map((risk) => text(risk.documentId, 'a risk documentId')),
  };
}

/**
 * Creates an assessment holding `risks` active risks and returns its documentId, number and risk numbers. `title` names
 * the request, so a run's records are told apart.
 */
export async function createRiskTableAssessment(api: APIRequestContext, { risks, add, title, fields = {}, fieldsFor, requestor = 'Jane', withdrawDraftRisks = false }: {
  risks: number;
  /** Adds exactly this many risks, whatever the draft holds (18-14), in place of topping the assessment up to `risks`. */
  add?: number;
  title: string;
  /** Fields every added risk also takes (18-13: a target date for the copied range). */
  fields?: Record<string, string>;
  /** Fields one added risk takes by its 0-based place among the added ones, over `fields` (18-14: ratings, dates, causes). */
  fieldsFor?: (index: number) => Record<string, string>;
  /** Who raises the request and answers its questionnaire; Sam is a Security Analyst with a request of their own. */
  requestor?: 'Jane' | 'Sam';
  /**
   * Withdraws the draft's own risks once the added ones exist (18-13), so the table shows only risks whose values the
   * describe chose, in whatever order the read serves them. The assessment then holds `risks` minus the draft's.
   */
  withdrawDraftRisks?: boolean;
}): Promise<RiskTableAssessment> {
  // The Requestor raises and submits the request. No third party is involved, so the questionnaire asks nothing about one.
  const draft = {
    title,
    description: 'Unsigned payment files could be altered before the bank receives them.',
    assessmentType: 'Project',
    division: 'Corporate',
    businessUnit: 'People and Finance',
    businessPurpose: 'Pay employees accurately and on time.',
    businessCriticality: 'High',
    thirdPartyInvolvement: false,
    regulatoryRequirements: 'Privacy Act 1988 obligations for employee bank details',
  };
  const created = dataOf(await call(api, requestor, 'POST', '/csrm-assessment-requests', { data: draft }, `${requestor} saves the request`));
  const requestId = text(created.documentId, 'the request documentId');
  await call(api, requestor, 'PUT', `/csrm-assessment-requests/${encodeURIComponent(requestId)}`, { data: { ...draft, requestStatus: 'submitted' } }, `${requestor} submits the request`);

  // Bob picks it up, generates the deterministic questionnaire and releases it.
  const bob = await personId(api, 'Bob', 'Bob Doe');
  await call(api, 'Bob', 'PUT', `/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`, { data: { analyst: bob, expectedAnalyst: null } }, 'Bob picks up the request');
  const generation = dataOf(await call(api, 'Bob', 'POST', `/v1/assessment_requests/${encodeURIComponent(requestId)}/generate_questionnaire`, {}, 'Bob generates the questionnaire'));
  const generated = await completedJob(api, `/v1/questionnaire_generation_jobs/${encodeURIComponent(text(generation.jobId, 'the generation job'))}`, 'the questionnaire generation');
  const questionnaireId = text((generated.questionnaire as Json | undefined)?.documentId, 'the questionnaire documentId');
  await call(api, 'Bob', 'POST', `/v1/questionnaires/${encodeURIComponent(questionnaireId)}/release`, undefined, 'Bob releases the questionnaire');

  // The Requestor answers the deterministic questions (Phase 12's) and submits.
  await call(api, requestor, 'PATCH', `/v1/questionnaires/${encodeURIComponent(questionnaireId)}/answers`, {
    answers: [
      { questionKey: 'security-objectives', value: 'Payment files must not be altered before the bank receives them.' },
      { questionKey: 'business-criticality', value: 'High' },
      { questionKey: 'third-party-involvement', value: 'no' },
      { questionKey: 'asset-protection', value: 'Access is limited to the payroll team; files move over an encrypted channel.' },
      { questionKey: 'recovery-tested', value: 'no' },
    ],
  }, `${requestor} answers the questionnaire`);
  await call(api, requestor, 'POST', `/v1/questionnaires/${encodeURIComponent(questionnaireId)}/submit`, undefined, `${requestor} submits the questionnaire`);

  // Bob generates the deterministic assessment draft.
  const drafting = dataOf(await call(api, 'Bob', 'POST', `/v1/questionnaires/${encodeURIComponent(questionnaireId)}/generate_assessment`, undefined, 'Bob generates the assessment draft'));
  const drafted = await completedJob(api, `/v1/assessment_draft_jobs/${encodeURIComponent(text(drafting.jobId, 'the draft job'))}`, 'the assessment draft');
  const documentId = text(drafted.assessmentId, 'the assessment documentId');

  // Bob adds risks until the assessment holds `risks`, in one bulk save (D-29): the creates apply all or nothing.
  const jane = await personId(api, 'Jane', 'Jane Doe');
  const before = await readAssessment(api, documentId);
  const creates = [];
  const target = add === undefined ? risks : before.riskNumbers.length + add;
  for (let index = before.riskNumbers.length; index < target; index += 1) {
    creates.push({
      key: `fixture-${index + 1}`,
      fields: {
        riskStatement: `${STATEMENTS[index % STATEMENTS.length]} (${index + 1}).`,
        riskCategory: CATEGORIES[index % CATEGORIES.length],
        inherentLikelihood: LIKELIHOODS[index % LIKELIHOODS.length],
        highestInherentConsequence: CONSEQUENCES[(index + 2) % CONSEQUENCES.length],
        residualLikelihood: LIKELIHOODS[Math.max(0, (index % LIKELIHOODS.length) - 1)],
        highestResidualConsequence: CONSEQUENCES[(index + 1) % CONSEQUENCES.length],
        riskOwner: jane,
        ...fields,
        ...(fieldsFor ? fieldsFor(creates.length) : {}),
      },
    });
  }
  if (creates.length > 0) {
    await call(api, 'Bob', 'POST', `/v1/risk_assessments/${encodeURIComponent(documentId)}/risk_changes`, { updates: [], creates, controls: [] }, `Bob adds ${creates.length} risks in one save`);
  }
  if (withdrawDraftRisks && before.riskIds.length > 0) {
    await call(api, 'Bob', 'POST', `/v1/risk_assessments/${encodeURIComponent(documentId)}/risk_withdrawals`, { riskIds: before.riskIds, reason: 'Outside this risk table test' }, 'Bob withdraws the draft’s own risks');
  }
  const after = await readAssessment(api, documentId);
  // The draft's own risks stay unless withdrawn, so `add` without a withdrawal holds them plus the added ones (TE-07).
  expect(after.riskNumbers.length, 'the assessment holds the fixture’s risks').toBe(withdrawDraftRisks ? creates.length : before.riskNumbers.length + creates.length);
  return { documentId, assessmentNumber: after.assessmentNumber, riskNumbers: after.riskNumbers };
}

/**
 * UAT-C (18-UI-SPEC §14, SC1; D-29): an assessment of ten risks like UAT-C's, with no treatment owner, target date or
 * treatment status set, so SC1's keyboard pass sets thirty cells in one save.
 */
export async function riskTableUatC(api: APIRequestContext): Promise<RiskTableAssessment> {
  return createRiskTableAssessment(api, { risks: 10, title: `Risk table UAT-C ${Date.now().toString(36)}` });
}

/** The fixture's active risks by number: their documentIds and current risk owners (the analyst detail's ids). */
async function activeRisksOf(api: APIRequestContext, fixture: RiskTableAssessment): Promise<Map<string, { documentId: string; riskOwner: string | null }>> {
  const data = dataOf(await call(api, 'Bob', 'GET', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}`, undefined, 'the analyst detail'));
  const risks = (Array.isArray(data.risks) ? data.risks : []) as { documentId?: string; riskNumber?: string; withdrawal?: unknown; riskOwner?: unknown }[];
  return new Map(risks.filter((risk) => !risk.withdrawal).map((risk) => [
    text(risk.riskNumber, 'a risk number'),
    { documentId: text(risk.documentId, 'a risk documentId'), riskOwner: typeof risk.riskOwner === 'string' ? risk.riskOwner : null },
  ]));
}

/**
 * 18-18: names a person as one risk's owner, through the table's own bulk save with the stored owner as its base, before
 * any round opens. Returns the risk's documentId. A Security Analyst named so reads the table read-only (17 §5.2).
 */
export async function nameRiskOwner(api: APIRequestContext, fixture: RiskTableAssessment, { riskNumber, displayName }: { riskNumber: string; displayName: string }): Promise<string> {
  const risk = (await activeRisksOf(api, fixture)).get(riskNumber);
  if (!risk) throw new Error(`RISK_TABLE_FIXTURE_MISSING:${riskNumber}`);
  const person = await personId(api, displayName.split(' ')[0]!, displayName);
  await call(api, 'Bob', 'POST', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}/risk_changes`, {
    updates: [{ riskId: risk.documentId, fields: { riskOwner: person }, bases: { riskOwner: risk.riskOwner } }],
    creates: [],
    controls: [],
  }, `Bob names ${displayName} the risk owner of ${riskNumber}`);
  return risk.documentId;
}

/**
 * 18-18: opens response round 1 on the fixture, which opens the participant gate (17 D-09). Bob prepares the
 * release-for-response readiness through the published operations: he confirms every AI value the draft still proposes
 * (the assessment details and each active risk), the fixture's risks already name an eligible owner, and he then
 * releases the assessment for response. Returns the active risks' documentIds by number.
 */
export async function openResponseRoundOn(api: APIRequestContext, fixture: RiskTableAssessment): Promise<Map<string, string>> {
  const risks = await activeRisksOf(api, fixture);
  // Only the targets still holding proposed values are decided: a decision on a target with none is refused (400).
  const detail = dataOf(await call(api, 'Bob', 'GET', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}`, undefined, 'the analyst detail'));
  const outstanding = (value: unknown) => Number((value as { aiProvenance?: { outstanding?: unknown } | null } | null)?.aiProvenance?.outstanding ?? 0) > 0;
  const active = new Set([...risks.values()].map((risk) => risk.documentId));
  const decisions = [
    ...(outstanding(detail) ? [{ target: { kind: 'assessment' }, action: 'accept' }] : []),
    ...((Array.isArray(detail.risks) ? detail.risks : []) as { documentId?: string }[])
      .filter((risk) => risk.documentId && active.has(risk.documentId) && outstanding(risk))
      .map((risk) => ({ target: { kind: 'risk', riskId: risk.documentId }, action: 'accept' })),
  ];
  if (decisions.length > 0) {
    await call(api, 'Bob', 'POST', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}/ai_proposal_decisions`, { decisions }, 'Bob confirms the AI values the draft still proposes');
  }
  const opened = await strapiRequest(api, { identity: 'Bob', method: 'POST', path: `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}/response_rounds`, body: {} });
  const refusal = JSON.stringify((opened.json as { error?: { details?: unknown } } | null)?.error?.details ?? null);
  expect(opened.status, `Bob opens response round 1 (${opened.reason ?? ''} ${refusal})`).toBeGreaterThanOrEqual(200);
  expect(opened.status, `Bob opens response round 1 (${opened.reason ?? ''} ${refusal})`).toBeLessThan(300);
  return new Map([...risks].map(([number, risk]) => [number, risk.documentId]));
}

/**
 * 18-18 (UAT-039's other half): a generated questionnaire in the analyst's review, not yet released, through the published
 * operations: Jane, or the named requestor, raises and submits a request, Bob picks it up and generates the deterministic questionnaire. Returns
 * its documentId, for Phase 10 D-04's in-place question form.
 */
export async function questionnaireInReview(api: APIRequestContext, title: string, requestor: 'Jane' | 'Sam' = 'Jane'): Promise<string> {
  const draft = {
    title,
    description: 'Payroll files move to the bank each fortnight.',
    assessmentType: 'Project',
    division: 'Corporate',
    businessUnit: 'People and Finance',
    businessPurpose: 'Pay employees accurately and on time.',
    businessCriticality: 'High',
    thirdPartyInvolvement: false,
    regulatoryRequirements: 'Privacy Act 1988 obligations for employee bank details',
  };
  const created = dataOf(await call(api, requestor, 'POST', '/csrm-assessment-requests', { data: draft }, `${requestor} saves the request`));
  const requestId = text(created.documentId, 'the request documentId');
  await call(api, requestor, 'PUT', `/csrm-assessment-requests/${encodeURIComponent(requestId)}`, { data: { ...draft, requestStatus: 'submitted' } }, `${requestor} submits the request`);
  const bob = await personId(api, 'Bob', 'Bob Doe');
  await call(api, 'Bob', 'PUT', `/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`, { data: { analyst: bob, expectedAnalyst: null } }, 'Bob picks up the request');
  const generation = dataOf(await call(api, 'Bob', 'POST', `/v1/assessment_requests/${encodeURIComponent(requestId)}/generate_questionnaire`, {}, 'Bob generates the questionnaire'));
  const generated = await completedJob(api, `/v1/questionnaire_generation_jobs/${encodeURIComponent(text(generation.jobId, 'the generation job'))}`, 'the questionnaire generation');
  return text((generated.questionnaire as Json | undefined)?.documentId, 'the questionnaire documentId');
}

/**
 * 18-18: closes the fixture's response round 1 once its describe is done, so no later spec meets a round of this run's
 * still awaiting Jane's or Riley's response (the navigation's `My risk assessments` count, UX07).
 */
export async function closeResponseRoundOn(api: APIRequestContext, fixture: RiskTableAssessment): Promise<void> {
  await call(api, 'Bob', 'POST', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}/response_rounds/1/close`, {}, 'Bob closes response round 1');
}

/*
 * 18-19 (SC4; D-23, D-24): a workbook's parts, read from its ZIP's central directory with node's zlib, so a spec can name
 * an export's sheets and read their cells without a spreadsheet library (no dependency is added for a test).
 */
export function readZipParts(bytes: Buffer): Map<string, Buffer> {
  const parts = new Map<string, Buffer>();
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('the file is not a ZIP package');
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  for (let index = 0; index < count; index += 1) {
    const method = bytes.readUInt16LE(offset + 10);
    const compressed = bytes.readUInt32LE(offset + 20);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const local = bytes.readUInt32LE(offset + 42);
    const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    const dataStart = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(dataStart, dataStart + compressed);
    parts.set(name, method === 0 ? Buffer.from(data) : inflateRawSync(data));
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return parts;
}

/** A workbook's sheet names, in order, from its `xl/workbook.xml`. */
export function workbookSheetNames(bytes: Buffer): string[] {
  const workbook = readZipParts(bytes).get('xl/workbook.xml')?.toString('utf8') ?? '';
  return [...workbook.matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((match) => match[1]!.replace(/&amp;/g, '&'));
}

/** RFC 4180 rows of a CSV export (its byte order mark dropped), every cell as text. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

/** The rows written back as a UTF-8 CSV with its byte order mark, every cell quoted. */
export function writeCsv(rows: readonly (readonly string[])[]): Buffer {
  const lines = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','));
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

/*
 * 18-19 Task 2 (D-23): a workbook a spreadsheet user would send, written here as a ZIP of stored parts with inline-string
 * cells: one sheet per name, in order, each row of text. Strapi's reader picks the sheet named for the table.
 */
export function writeXlsx(sheets: Readonly<Record<string, readonly (readonly string[])[]>>): Buffer {
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /* A cell's column letters, base 26 as a spreadsheet counts them: A to Z, then AA, AB and on (TE-08). */
  const column = (index: number): string => (index < 26 ? '' : column(Math.floor(index / 26) - 1)) + String.fromCharCode(65 + (index % 26));
  const names = Object.keys(sheets);
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const parts: [string, string][] = [
    ['[Content_Types].xml', `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${names.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${head}<workbook xmlns="${main}" xmlns:r="${relationships}"><sheets>${names.map((name, index) => `<sheet name="${escape(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${relationships}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}</Relationships>`],
    ...names.map((name, index): [string, string] => [`xl/worksheets/sheet${index + 1}.xml`, `${head}<worksheet xmlns="${main}"><sheetData>${sheets[name]!.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((cell, cellIndex) => `<c r="${column(cellIndex)}${rowIndex + 1}" t="inlineStr"><is><t>${escape(cell)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`]),
  ];
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of parts) {
    const data = Buffer.from(text, 'utf8');
    const fileName = Buffer.from(name, 'utf8');
    const checksum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt32LE(checksum, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(fileName.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(0, 10);
    central.writeUInt32LE(checksum, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(fileName.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, fileName, data);
    centrals.push(central, fileName);
    offset += local.length + fileName.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(parts.length, 8); end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** A person's own saved views of the risk table by name (18-10's list: `mine` marks the caller's own). */
async function ownSavedViewsNamed(api: APIRequestContext, identity: Persona, names: readonly string[]): Promise<{ id: string; name: string }[]> {
  const result = await call(api, identity, 'GET', '/v1/saved_views?viewKey=assessment-risks', undefined, `${identity}'s saved views`);
  const listed = ((result.json as { data?: unknown[] } | null)?.data ?? []) as { id?: string; name?: string; mine?: boolean }[];
  return listed.filter((view) => view.mine === true && typeof view.name === 'string' && names.includes(view.name))
    .map((view) => ({ id: text(view.id, 'a saved view id'), name: text(view.name, 'a saved view name') }));
}

/**
 * 18-REVIEW TE-02 (17.2 ruling 38: a spec leaves its personas clean): deletes the person's own saved views of these names
 * through `DELETE /api/v1/saved_views/{viewId}` (204), then lists none of them. strapi-api.ts sends no DELETE and is
 * frozen, so this sends the same single development identity header itself.
 */
export async function deleteOwnSavedViews(api: APIRequestContext, identity: Persona, names: readonly string[]): Promise<void> {
  if (names.length === 0) return;
  for (const view of await ownSavedViewsNamed(api, identity, names)) {
    const response = await api.fetch(`${strapiOrigin}/api/v1/saved_views/${encodeURIComponent(view.id)}`, {
      method: 'DELETE',
      headers: { 'x-csrm-dev-identity': personaIdentities[identity] },
      failOnStatusCode: false,
      maxRetries: 1,
    });
    expect(response.status(), `${identity} deletes the saved view “${view.name}”`).toBe(204);
  }
  expect(await ownSavedViewsNamed(api, identity, names), `${identity} keeps none of the run's saved views`).toEqual([]);
}

/** 18-19 Task 2: Bob saves one risk's Comments through the table's bulk save, as another analyst would mid-review. */
export async function saveRiskComments(api: APIRequestContext, fixture: RiskTableAssessment, riskNumber: string, comments: string): Promise<void> {
  const data = dataOf(await call(api, 'Bob', 'GET', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}`, undefined, 'the analyst detail'));
  const risk = ((Array.isArray(data.risks) ? data.risks : []) as Json[]).find((entry) => entry.riskNumber === riskNumber && !entry.withdrawal);
  if (!risk) throw new Error(`RISK_TABLE_FIXTURE_MISSING:${riskNumber}`);
  await call(api, 'Bob', 'POST', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}/risk_changes`, {
    updates: [{ riskId: text(risk.documentId, 'a risk documentId'), fields: { comments }, bases: { comments: typeof risk.comments === 'string' ? risk.comments : null } }],
    creates: [],
    controls: [],
  }, `Bob saves ${riskNumber}'s comments`);
}

/** 18-19 Task 2: one risk's mitigation controls as the analyst detail serves them: each control number and its status. */
export async function riskControlsOf(api: APIRequestContext, fixture: RiskTableAssessment, riskNumber: string): Promise<{ controlNumber: string | null; status: string | null }[]> {
  const data = dataOf(await call(api, 'Bob', 'GET', `/v1/risk_assessments/${encodeURIComponent(fixture.documentId)}`, undefined, 'the analyst detail'));
  const risk = ((Array.isArray(data.risks) ? data.risks : []) as Json[]).find((entry) => entry.riskNumber === riskNumber);
  const controls = (Array.isArray(risk?.controlImplementations) ? risk.controlImplementations : []) as Json[];
  return controls.map((control) => ({ controlNumber: typeof control.controlNumber === 'string' ? control.controlNumber : null, status: typeof control.status === 'string' ? control.status : null }));
}
