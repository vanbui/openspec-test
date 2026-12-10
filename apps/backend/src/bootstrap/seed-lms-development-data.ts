import { withSeedClassMemberships } from "../lms/enrolment/membership";
import type { Core } from "@strapi/strapi";
import { DEVELOPMENT_FIXTURE_SUBJECTS, developmentFixtureSubject } from "../keycloak/development-fixture-subjects";
import { subjectLevelKey } from "../lms/model/reference";
import { recordConsent } from "../lms/family/consents";
import { LMS_LEARNER_CONSENT_UID } from "../lms/model/family";
import { linkGuardian } from "../lms/family/links";

const USER = "api::idambox-user.idambox-user";
const ROLE = "api::role.role";
const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const PERIOD = "api::lms-academic-period.lms-academic-period";
const CLASS = "api::lms-class.lms-class";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";

type FixtureEmail = keyof typeof DEVELOPMENT_FIXTURE_SUBJECTS;
type Person = { key: "studentOne" | "studentTwo" | "tutor" | "tutorAnalyst" | "adminOne" | "adminTwo"; email: FixtureEmail; username: string; firstName: string; lastName: string };
type Row = { id: number; documentId: string; [attribute: string]: unknown };

// The D-27 people of the approved record (lms-domain-seeds-people, "Development people and realm fixture").
export const LMS_DEVELOPMENT_PEOPLE: readonly Person[] = Object.freeze([
  { key: "studentOne", email: "lms.student.one@idambox.com", username: "lms.student.one", firstName: "Student", lastName: "One" },
  { key: "studentTwo", email: "lms.student.two@idambox.com", username: "lms.student.two", firstName: "Student", lastName: "Two" },
  { key: "tutor", email: "lms.tutor@idambox.com", username: "lms.tutor", firstName: "Tutor", lastName: "One" },
  { key: "tutorAnalyst", email: "lms.tutor.analyst@idambox.com", username: "lms.tutor.analyst", firstName: "Tutor", lastName: "Analyst" },
] as const);

export const LMS_DEVELOPMENT_CLASSES = Object.freeze([
  { className: "LMS Development Class A", subject: "English", grade: 3, students: ["studentOne"], tutors: ["tutor"] },
  { className: "LMS Development Class B", subject: "Maths", grade: 3, students: ["studentTwo"], tutors: ["tutorAnalyst", "adminTwo"] },
] as const);

/**
 * lms Phase 21 (21-07): Administrator One holds only the explicit LMS Administrator Role; Administrator Two also
 * teaches Class B and is Student Two's Parent, so combined-role navigation and self refusals have a real person.
 */
export const LMS_PHASE21_ADMINS: readonly Person[] = Object.freeze([
  { key: "adminOne", email: "lms.admin.one@idambox.com", username: "lms.admin.one", firstName: "Administrator", lastName: "One" },
  { key: "adminTwo", email: "lms.admin.two@idambox.com", username: "lms.admin.two", firstName: "Administrator", lastName: "Two" },
] as const);

export const LMS_DEVELOPMENT_PERIOD = Object.freeze({ year: 2026, periodType: "TERM", sequence: 1 } as const);

/**
 * lms-phase-20-personas (decision 8, option A): five more sign-in people. Their classes are the UAT2 term's
 * (seed-lms-uat2-term.ts, with IDAMBOX_SEED_LMS_UAT); the development classes above stay as they are.
 */
export const LMS_PHASE20_PERSONAS = Object.freeze([
  { key: "pip", email: "lms.student.year2@idambox.com", username: "lms.student.year2", firstName: "Pip", lastName: "Ngata", yearLevel: "Y2", role: null, aiConsent: true },
  { key: "year11", email: "lms.student.year11@idambox.com", username: "lms.student.year11", firstName: "Mia", lastName: "Chen", yearLevel: "Y11", role: null, aiConsent: true },
  { key: "tutorTwo", email: "lms.tutor.two@idambox.com", username: "lms.tutor.two", firstName: "Tutor", lastName: "Two", yearLevel: null, role: "Tutor", aiConsent: false },
  { key: "parent", email: "lms.parent@idambox.com", username: "lms.parent", firstName: "Parent", lastName: "One", yearLevel: null, role: "Parent", aiConsent: false },
  { key: "newStudent", email: "lms.student.new@idambox.com", username: "lms.student.new", firstName: "New", lastName: "Student", yearLevel: null, role: null, aiConsent: false },
] as const);
/** Parent One's children (decision 8): Student One and Pip, in different classes. */
export const LMS_PHASE20_PARENT_CHILDREN = Object.freeze(["lms.student.one@idambox.com", "lms.student.year2@idambox.com"] as const);

export const SECURITY_ANALYST_SKIPPED = "lms.dev_fixture: the CSRM Security Analyst Role is absent; the dual person's CSRM grant was skipped.";

/**
 * The example people and classes load with exactly IDAMBOX_SEED_LMS=true, whatever NODE_ENV says, as the CSRM example
 * people do behind IDAMBOX_SEED_CSRM. The fixed Keycloak subjects stay development-only (developmentFixtureSubject).
 */
export function lmsDevelopmentFixturesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.IDAMBOX_SEED_LMS === "true";
}

function fail(code: string): never {
  throw new Error(code);
}

const ids = (rows: unknown) => ((rows as Row[] | null | undefined) ?? []).map((row) => row.documentId);

/**
 * Seed the four D-27 development people and the two development classes (record 03-12). People are found by email,
 * username and fixed subject and created through the Document Service so the identity-write invariants apply; Role
 * links are merged, never replaced; class members are set exactly as the record lists. Runs after the catalogue and
 * reference seeds.
 */
export async function seedLmsDevelopmentData(strapi: Core.Strapi): Promise<void> {
  if (!lmsDevelopmentFixturesEnabled()) return;
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as {
    findOne: (input: Record<string, unknown>) => Promise<Row | null>; findMany: (input: Record<string, unknown>) => Promise<Row[]>;
  };
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as {
    create: (input: { data: Record<string, unknown> }) => Promise<Row>; update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row>;
  };

  const tutorRole = await query(ROLE).findOne({ where: { name: "Tutor", application: { slug: "lms" } } });
  const pairs = new Map<string, Row>();
  for (const entry of LMS_DEVELOPMENT_CLASSES) {
    const [subject, level] = await Promise.all([query(SUBJECT).findOne({ where: { name: entry.subject } }), query(LEVEL).findOne({ where: { value: entry.grade } })]);
    const pair = subject && level ? await query(SUBJECT_LEVEL).findOne({ where: { uniqueKey: subjectLevelKey(subject.documentId, level.documentId) } }) : null;
    if (!pair) fail("LMS_DEV_FIXTURE_PREREQUISITE_MISSING");
    pairs.set(entry.className, pair);
  }
  if (!tutorRole) fail("LMS_DEV_FIXTURE_PREREQUISITE_MISSING");
  const analystRole = await query(ROLE).findOne({ where: { name: "Security Analyst", application: { slug: "csrm" } } });
  const adminRole = await query(ROLE).findOne({ where: { name: "LMS Administrator", application: { slug: "lms" } } });
  const parentRole = await query(ROLE).findOne({ where: { name: "Parent", application: { slug: "lms" } } });
  if (!adminRole || !parentRole) fail("LMS_DEV_FIXTURE_PREREQUISITE_MISSING");

  const people = new Map<Person["key"], string>();
  for (const person of [...LMS_DEVELOPMENT_PEOPLE, ...LMS_PHASE21_ADMINS]) {
    const matches = await query(USER).findMany({
      where: { $or: [{ email: person.email }, { username: person.username }, { externalSubject: DEVELOPMENT_FIXTURE_SUBJECTS[person.email] }] },
      populate: { roles: true },
    });
    if (new Set(matches.map((row) => row.documentId)).size > 1) fail("LMS_DEV_FIXTURE_IDENTITY_CONFLICT");
    const wanted: string[] = [];
    if (person.key === "tutor" || person.key === "tutorAnalyst") wanted.push(tutorRole.documentId);
    if (person.key === "adminOne" || person.key === "adminTwo") wanted.push(adminRole!.documentId);
    if (person.key === "adminTwo") wanted.push(tutorRole.documentId, parentRole!.documentId);
    if (person.key === "tutorAnalyst") {
      if (analystRole) wanted.push(analystRole.documentId);
      else strapi.log.info(SECURITY_ANALYST_SKIPPED);
    }
    const existing = matches[0];
    if (!existing) {
      const created = await docs(USER).create({ data: {
        email: person.email, username: person.username, firstName: person.firstName, lastName: person.lastName,
        displayName: `${person.firstName} ${person.lastName}`, accountStatus: "active", protected: false,
        ...developmentFixtureSubject(person.email), ...(wanted.length ? { roles: wanted } : {}),
      } });
      people.set(person.key, created.documentId);
      continue;
    }
    // Merge: connect only the Roles the person does not hold yet; every existing link stays.
    const missing = wanted.filter((id) => !ids(existing.roles).includes(id));
    if (missing.length) await docs(USER).update({ documentId: existing.documentId, data: { roles: { connect: missing } } });
    people.set(person.key, existing.documentId);
  }

  const period = await query(PERIOD).findOne({ where: { ...LMS_DEVELOPMENT_PERIOD } })
    ?? await docs(PERIOD).create({ data: { ...LMS_DEVELOPMENT_PERIOD } });
  for (const entry of LMS_DEVELOPMENT_CLASSES) {
    const members = { students: entry.students.map((key) => people.get(key)!), tutors: entry.tutors.map((key) => people.get(key)!) };
    const found = await query(CLASS).findMany({ where: { className: entry.className, academicPeriod: { documentId: period.documentId } }, populate: { students: true, tutors: true } });
    if (found.length > 1) fail("LMS_DEV_FIXTURE_IDENTITY_CONFLICT");
    const current = found[0];
    if (!current) {
      await withSeedClassMemberships(strapi, () => docs(CLASS).create({ data: { className: entry.className, subjectLevel: pairs.get(entry.className)!.documentId, academicPeriod: period.documentId, ...members } }));
      continue;
    }
    const same = (left: string[], right: string[]) => left.length === right.length && left.every((id) => right.includes(id));
    if (!same(ids(current.students), members.students) || !same(ids(current.tutors), members.tutors)) {
      await withSeedClassMemberships(strapi, () => docs(CLASS).update({ documentId: current.documentId, data: members }));
    }
  }
  // lms-phase-20-personas: the five personas, their Roles and year levels, and Parent One's links.
  const personaIds = new Map<string, string>();
  for (const persona of LMS_PHASE20_PERSONAS) {
    const matches = await query(USER).findMany({ where: { $or: [{ email: persona.email }, { username: persona.username },
      { externalSubject: DEVELOPMENT_FIXTURE_SUBJECTS[persona.email] }] }, populate: { roles: true } });
    if (new Set(matches.map((row) => row.documentId)).size > 1) fail("LMS_DEV_FIXTURE_IDENTITY_CONFLICT");
    const role = persona.role === "Tutor" ? tutorRole : persona.role === "Parent" ? parentRole : null;
    if (persona.role && !role) fail("LMS_DEV_FIXTURE_PREREQUISITE_MISSING");
    const wanted = role ? [role.documentId] : [];
    let documentId = matches[0]?.documentId;
    if (!documentId) {
      documentId = (await docs(USER).create({ data: { email: persona.email, username: persona.username, firstName: persona.firstName, lastName: persona.lastName,
        displayName: `${persona.firstName} ${persona.lastName}`, accountStatus: "active", protected: false,
        ...developmentFixtureSubject(persona.email), ...(wanted.length ? { roles: wanted } : {}) } })).documentId;
    } else {
      const missing = wanted.filter((id) => !ids(matches[0].roles).includes(id));
      if (missing.length) await docs(USER).update({ documentId, data: { roles: { connect: missing } } });
    }
    personaIds.set(persona.email, documentId);
    if (persona.yearLevel && !await query(PROFILE).findOne({ where: { idamboxUser: { documentId } } })) {
      await docs(PROFILE).create({ data: { idamboxUser: documentId, enrolmentSource: "MANUAL", daySchoolLevel: persona.yearLevel } });
    }
    if (persona.aiConsent && !await query(LMS_LEARNER_CONSENT_UID).findOne({ where: { student: { documentId }, kind: "AI_MARKING" } })) {
      await recordConsent(strapi, { student: documentId, kind: "AI_MARKING", status: "GIVEN", via: "CENTRE", actorDocumentId: null, actorRole: "Seed" });
    }
  }
  const parent = personaIds.get("lms.parent@idambox.com")!;
  for (const email of LMS_PHASE20_PARENT_CHILDREN) {
    const child = email === "lms.student.one@idambox.com" ? people.get("studentOne")! : personaIds.get(email)!;
    await linkGuardian(strapi, { guardian: parent, student: child, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Seed" });
  }
  await linkGuardian(strapi, { guardian: people.get("adminTwo")!, student: people.get("studentTwo")!, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Seed" });
  // lms-phase-20-ai-consent item 2: existing learners default to "not given"; the seeded Students the AI journeys use
  // have recorded consent, written once (a later withdrawal is never overwritten by a reboot).
  for (const key of ["studentOne", "studentTwo"] as const) {
    const student = people.get(key)!;
    if (await query(LMS_LEARNER_CONSENT_UID).findOne({ where: { student: { documentId: student }, kind: "AI_MARKING" } })) continue;
    await recordConsent(strapi, { student, kind: "AI_MARKING", status: "GIVEN", via: "CENTRE", actorDocumentId: null, actorRole: "Seed" });
  }
  strapi.log.info(`IdamBox LMS development data seed complete: people ${[...LMS_DEVELOPMENT_PEOPLE, ...LMS_PHASE21_ADMINS].map((person) => person.username).join(", ")} and classes `
    + `${LMS_DEVELOPMENT_CLASSES.map((entry) => `${entry.className} (${entry.subject} Grade ${entry.grade})`).join(", ")} `
    + `for ${LMS_DEVELOPMENT_PERIOD.year} ${LMS_DEVELOPMENT_PERIOD.periodType} ${LMS_DEVELOPMENT_PERIOD.sequence} reconciled`);
}
