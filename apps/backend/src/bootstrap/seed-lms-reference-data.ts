import type { Core } from "@strapi/strapi";
import { canonicalKnowledgePointCode, normaliseStrandName, strandKey, subjectLevelKey } from "../lms/model/reference";
import knowledgePointFile from "./lms-knowledge-point-catalogue.json";
import referenceFile from "./lms-reference-data.json";

const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const STRAND = "api::lms-strand.lms-strand";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";

type ReferenceData = {
  levels: { name: string; value: number }[];
  subjects: { name: string; displayOrder: number }[];
  subjectLevels: { subject: string; level: number }[];
  strands: { subject: string; name: string; sourceId: string }[];
};
type KnowledgePointSeed = { code: string; subject: string; grade: number; title: string; description: string; strand: string };
type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Documents = { create: (input: { data: Record<string, unknown> }) => Promise<Row> };

const EXPECTED = { levels: 6, subjects: 3, subjectLevels: 16, strands: 9, knowledgePoints: 266 } as const;

function invalid(detail: string): never {
  throw new Error(`LMS_REFERENCE_DATA_INVALID: ${detail}`);
}

function collision(detail: string): never {
  throw new Error(`LMS_REFERENCE_SEED_COLLISION: ${detail}`);
}

const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const unique = <T>(values: T[], label: string) => { if (new Set(values).size !== values.length) invalid(`duplicate ${label}`); };

/** Validate both data files fully before any read or write (record 03-12 step 2). */
export function validateLmsReferenceData(reference: unknown, catalogue: unknown): { reference: ReferenceData; knowledgePoints: KnowledgePointSeed[] } {
  const data = reference as Partial<ReferenceData> | null;
  const kps = (catalogue as { knowledgePoints?: unknown } | null)?.knowledgePoints as KnowledgePointSeed[] | undefined;
  if (!data || !Array.isArray(data.levels) || !Array.isArray(data.subjects) || !Array.isArray(data.subjectLevels) || !Array.isArray(data.strands) || !Array.isArray(kps)) invalid("shape");
  const { levels, subjects, subjectLevels, strands } = data as ReferenceData;
  if (levels.length !== EXPECTED.levels || subjects.length !== EXPECTED.subjects || subjectLevels.length !== EXPECTED.subjectLevels
    || strands.length !== EXPECTED.strands || kps.length !== EXPECTED.knowledgePoints) invalid("counts");
  if (levels.some((level) => !text(level.name) || !Number.isInteger(level.value))) invalid("level");
  unique(levels.map((level) => level.name), "level name");
  unique(levels.map((level) => level.value), "level value");
  if (subjects.some((subject) => !text(subject.name) || !Number.isInteger(subject.displayOrder))) invalid("subject");
  unique(subjects.map((subject) => subject.name), "subject name");
  const subjectNames = new Set(subjects.map((subject) => subject.name));
  const levelValues = new Set(levels.map((level) => level.value));
  if (subjectLevels.some((pair) => !subjectNames.has(pair.subject) || !levelValues.has(pair.level))) invalid("subject-level reference");
  unique(subjectLevels.map((pair) => `${pair.subject}|${pair.level}`), "subject-level pair");
  if (strands.some((strand) => !subjectNames.has(strand.subject) || !text(strand.name))) invalid("strand");
  unique(strands.map((strand) => `${strand.subject}|${normaliseStrandName(strand.name)}`), "strand");
  const pairs = new Set(subjectLevels.map((pair) => `${pair.subject}|${pair.level}`));
  const strandNames = new Set(strands.map((strand) => `${strand.subject}|${strand.name}`));
  const codes: string[] = [];
  for (const kp of kps) {
    if (!kp || !text(kp.title) || typeof kp.description !== "string" || !Number.isInteger(kp.grade)) invalid(`knowledge point ${String(kp?.code)}`);
    let code: string;
    try { code = canonicalKnowledgePointCode(kp.code); } catch { return invalid(`knowledge point code ${String(kp.code)}`); }
    if (code !== kp.code || Number(/^G(\d+)-/.exec(code)?.[1]) !== kp.grade) invalid(`knowledge point code ${kp.code}`);
    if (!pairs.has(`${kp.subject}|${kp.grade}`)) invalid(`knowledge point ${kp.code} subject-level`);
    if (!strandNames.has(`${kp.subject}|${kp.strand}`)) invalid(`knowledge point ${kp.code} strand`);
    codes.push(code);
  }
  unique(codes, "knowledge point code");
  return { reference: data as ReferenceData, knowledgePoints: kps };
}

const relationId = (value: unknown) => (value as { documentId?: string } | null)?.documentId;

/** One seeding pass: preflight every existing row for collisions, then create what is missing in one transaction. */
async function seedPass(strapi: Core.Strapi, reference: ReferenceData, knowledgePoints: KnowledgePointSeed[]): Promise<void> {
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as { findMany: (input?: Record<string, unknown>) => Promise<Row[]> };
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
  const [levelRows, subjectRows, pairRows, strandRows, kpRows] = await Promise.all([
    query(LEVEL).findMany(), query(SUBJECT).findMany(), query(SUBJECT_LEVEL).findMany({ populate: { subject: true, level: true } }),
    query(STRAND).findMany({ populate: { subject: true } }), query(KNOWLEDGE_POINT).findMany({ populate: { subjectLevel: true, strand: true } }),
  ]);

  // Preflight (step 3): same identity, different structure, aborts before any write.
  for (const level of reference.levels) {
    const byName = levelRows.find((row) => row.name === level.name), byValue = levelRows.find((row) => row.value === level.value);
    if ((byName && byName.value !== level.value) || (byValue && byValue.name !== level.name)) collision(`level ${level.name}`);
  }
  const subjectId = new Map(subjectRows.filter((row) => reference.subjects.some((subject) => subject.name === row.name)).map((row) => [row.name as string, row.documentId]));
  const levelId = new Map(levelRows.map((row) => [row.value as number, row.documentId]));
  const pairKey = (subject: string, grade: number) => {
    const s = subjectId.get(subject), l = levelId.get(grade);
    return s && l ? subjectLevelKey(s, l) : null;
  };
  const existingPair = (subject: string, grade: number) => {
    const key = pairKey(subject, grade);
    return key ? pairRows.find((row) => row.uniqueKey === key) : undefined;
  };
  const existingStrand = (subject: string, name: string) => {
    const s = subjectId.get(subject);
    return s ? strandRows.find((row) => row.uniqueKey === strandKey(s, name)) : undefined;
  };
  for (const kp of knowledgePoints) {
    const row = kpRows.find((candidate) => candidate.code === kp.code);
    if (!row) continue;
    const pair = existingPair(kp.subject, kp.grade), strand = existingStrand(kp.subject, kp.strand);
    if (row.title !== kp.title || !pair || relationId(row.subjectLevel) !== pair.documentId || !strand || relationId(row.strand) !== strand.documentId) {
      collision(`knowledge point ${kp.code}`);
    }
  }

  await strapi.db.transaction(async () => {
    // Levels, subjects, subject-levels, strands, knowledge points; create-only fields are set only here (step 5).
    for (const level of reference.levels) {
      if (!levelRows.some((row) => row.name === level.name)) levelId.set(level.value, (await docs(LEVEL).create({ data: { name: level.name, value: level.value } })).documentId);
    }
    for (const subject of reference.subjects) {
      if (!subjectId.has(subject.name)) subjectId.set(subject.name, (await docs(SUBJECT).create({ data: { name: subject.name, displayOrder: subject.displayOrder } })).documentId);
    }
    const pairs = new Map<string, string>();
    for (const pair of reference.subjectLevels) {
      const level = reference.levels.find((entry) => entry.value === pair.level)!;
      const found = existingPair(pair.subject, pair.level);
      const id = found?.documentId ?? (await docs(SUBJECT_LEVEL).create({ data: { subject: subjectId.get(pair.subject), level: levelId.get(pair.level),
        displayName: `${pair.subject} ${level.name}` } })).documentId;
      pairs.set(`${pair.subject}|${pair.level}`, id);
    }
    const strands = new Map<string, string>();
    for (const strand of reference.strands) {
      const id = existingStrand(strand.subject, strand.name)?.documentId
        ?? (await docs(STRAND).create({ data: { subject: subjectId.get(strand.subject), name: strand.name } })).documentId;
      strands.set(`${strand.subject}|${strand.name}`, id);
    }
    for (const kp of knowledgePoints) {
      if (kpRows.some((row) => row.code === kp.code)) continue;
      await docs(KNOWLEDGE_POINT).create({ data: { code: kp.code, title: kp.title, description: kp.description,
        subjectLevel: pairs.get(`${kp.subject}|${kp.grade}`), strand: strands.get(`${kp.subject}|${kp.strand}`) } });
    }
  });
}

/**
 * Curated LMS reference data and the knowledge-point catalogue (record 03-12), only with IDAMBOX_SEED_LMS exactly
 * "true". A pass that loses a concurrent boot's race on a physical key rolls back and retries once; the retry finds
 * every row and creates nothing. A second failure stops the boot.
 */
export async function seedLmsReferenceData(strapi: Core.Strapi, sources: { reference?: unknown; catalogue?: unknown } = {}): Promise<void> {
  if (process.env.IDAMBOX_SEED_LMS !== "true") return;
  const { reference, knowledgePoints } = validateLmsReferenceData(sources.reference ?? referenceFile, sources.catalogue ?? knowledgePointFile);
  try {
    await seedPass(strapi, reference, knowledgePoints);
  } catch (error) {
    if (!/LMS_DUPLICATE_KEY/.test(String((error as Error)?.message))) throw error;
    try {
      await seedPass(strapi, reference, knowledgePoints);
    } catch {
      throw new Error("LMS_REFERENCE_SEED_CONFLICT");
    }
  }
  strapi.log.info(`IdamBox LMS reference data seed complete: ${reference.levels.length} levels, ${reference.subjects.length} subjects `
    + `(${reference.subjects.map((subject) => subject.name).join(", ")}), ${reference.subjectLevels.length} subject levels, `
    + `${reference.strands.length} strands and ${knowledgePoints.length} knowledge points`);
}
