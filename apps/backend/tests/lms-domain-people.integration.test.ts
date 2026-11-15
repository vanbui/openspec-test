import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
// appendLmsEvent's trusted marker is module-private: call the copy the booted backend loaded, not the test build's.
const servedEventLog = () => require(path.resolve(__dirname, "..", "..", "..", "dist", "src", "lms", "audit", "event-log.js")) as typeof import("../src/lms/audit/event-log");


const USER = "api::idambox-user.idambox-user";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
const EVENT = "api::lms-event-log.lms-event-log";
const CAMPUS = "api::lms-campus.lms-campus";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";

// The runtime boundary deliberately receives malformed and relation-delta inputs too.
type Row = { id?: number; documentId: string; [attribute: string]: unknown };
type Documents = {
  create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row | null>;
  delete: (input: { documentId: string }) => Promise<unknown>;
  findOne: (input: { documentId: string; populate?: Record<string, unknown> }) => Promise<Row | null>;
  findMany: (input?: Record<string, unknown>) => Promise<Row[]>;
};

export function hasCode(code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(`^${code}:`));
    assert.equal((error as Error & { details: { code: string } }).details.code, code);
    return true;
  };
}

// Errors raised before any Document Service call keep their domain code on the error itself.
const domainCode = (code: string) => (error: unknown) => (error as { code?: string }).code === code;

// Users are created through the Document Service, so the platform identity write path runs; never a raw insert.
export async function peopleFixture(strapi: { documents: (uid: never) => unknown }) {
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as Documents;
  const user = (name: string) => docs(USER).create({ data: { username: name, email: `${name}@lms.test`, displayName: name, accountStatus: "active", protected: false } });
  const [learner, other] = [await user("people-learner"), await user("people-other")];
  const campus = await docs(CAMPUS).create({ data: { name: "City", code: "CITY" } });
  return { docs, learner, other, campus };
}

// Compiled to .tmp/tests-dist/tests.
const backendDir = path.resolve(__dirname, "..", "..", "..");

for (const enabled of ["true", "false"]) {
  bothEngines(`people model with LMS ${enabled}`, async (dialect, t) => {
    const booted = await bootLmsDomainRuntime("domain_people", { dialect, environment: { IDAMBOX_APP_LMS_ENABLED: enabled } });
    try {
      const strapi = booted.strapi;
      const { docs, learner, other, campus } = await peopleFixture(strapi as never);
      let profileId = "";

      await t.test("profile belongs to exactly one IdamBox User", async () => {
        const profile = await docs(PROFILE).create({ data: { idamboxUser: learner.documentId, campus: campus.documentId, daySchoolLevel: "Y6", guardianName: "Guardian" } });
        profileId = profile.documentId;
        const stored = await docs(PROFILE).findOne({ documentId: profileId, populate: { idamboxUser: true, campus: true } });
        assert.equal((stored?.idamboxUser as Row).documentId, learner.documentId);
        assert.equal((stored?.campus as Row).documentId, campus.documentId);
        assert.equal(stored?.points, 0);
        assert.equal(stored?.enrolmentSource, "MANUAL");
        const fromCampus = await docs(CAMPUS).findOne({ documentId: campus.documentId, populate: { learnerProfiles: true } });
        assert.deepEqual((fromCampus?.learnerProfiles as Row[]).map((row) => row.documentId), [profileId]);
        await assert.rejects(docs(PROFILE).create({ data: { daySchoolLevel: "Y6" } }), hasCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(docs(PROFILE).create({ data: { idamboxUser: "missing-user" } }), hasCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("profile user is immutable", async () => {
        await assert.rejects(docs(PROFILE).update({ documentId: profileId, data: { idamboxUser: other.documentId } }), hasCode("LMS_IMMUTABLE_IDENTITY"));
        await assert.rejects(docs(PROFILE).update({ documentId: profileId, data: { idamboxUser: null } }), hasCode("LMS_REQUIRED_RELATION"));
        await docs(PROFILE).update({ documentId: profileId, data: { points: 5 } });
        const stored = await docs(PROFILE).findOne({ documentId: profileId, populate: { idamboxUser: true } });
        assert.equal((stored?.idamboxUser as Row).documentId, learner.documentId);
        assert.equal(stored?.points, 5);
      });

      await t.test("a campus with learner profiles cannot be deleted", async () => {
        await assert.rejects(docs(CAMPUS).delete({ documentId: campus.documentId }), hasCode("LMS_DEPENDANTS_EXIST"));
      });

      await t.test("enrolment defaults to PENDING", async () => {
        const enrolment = await docs(ENROLMENT).create({ data: { firstName: "Ada", lastName: "Lovelace", contactEmail: "ada@lms.test", campus: campus.documentId } });
        const stored = await docs(ENROLMENT).findOne({ documentId: enrolment.documentId, populate: { campus: true, provisionedUser: true } });
        assert.equal(stored?.enrolmentStatus, "PENDING");
        assert.equal(stored?.provisionedUser, null);
        assert.equal((stored?.campus as Row).documentId, campus.documentId);
      });

      await t.test("appendLmsEvent is idempotent by dedupeKey", async () => {
        const event = { eventType: "practice.attempted", occurredAt: "2026-06-01T09:00:00.000Z", userDocumentId: learner.documentId,
          actorDocumentId: other.documentId, actorRole: "tutor", sourceType: "lms-question-attempt", sourceId: 7, sourceDocumentId: "attempt-7",
          dedupeKey: `practice.attempted:${learner.documentId}:attempt-7`, payload: { correct: true } };
        const first = await servedEventLog().appendLmsEvent(strapi, event);
        const again = await servedEventLog().appendLmsEvent(strapi, { ...event, payload: { correct: false } });
        assert.equal(again.documentId, first.documentId);
        const rows = await strapi.db.query(EVENT as never).findMany({ where: { dedupeKey: event.dedupeKey }, populate: { actor: true } }) as Row[];
        assert.equal(rows.length, 1);
        assert.equal(rows[0].userId, learner.id);
        assert.equal(rows[0].userDocumentId, learner.documentId);
        assert.equal((rows[0].actor as Row).documentId, other.documentId);
        assert.deepEqual(rows[0].payload, { correct: true });
        assert.equal(rows[0].schemaVersion, 1);
      });

      await t.test("appendLmsEvent validates the event shape and its user", async () => {
        const base = { eventType: "x", occurredAt: "2026-06-01T09:00:00.000Z", userDocumentId: learner.documentId, sourceType: "s", dedupeKey: "k1", payload: {} };
        for (const bad of [{ eventType: "" }, { eventType: "e".repeat(121) }, { sourceType: " " }, { occurredAt: "not a time" }, { dedupeKey: "" },
          { dedupeKey: "d".repeat(256) }, { payload: [] }, { payload: null }, { schemaVersion: 0 }, { schemaVersion: 1.5 }, { sourceId: -1 }]) {
          await assert.rejects(servedEventLog().appendLmsEvent(strapi, { ...base, ...bad } as never), domainCode("LMS_FIELD_INVALID"), JSON.stringify(bad));
        }
        await assert.rejects(servedEventLog().appendLmsEvent(strapi, { ...base, userDocumentId: "missing-user" }), domainCode("LMS_REQUIRED_RELATION"));
        await assert.rejects(servedEventLog().appendLmsEvent(strapi, { ...base, actorDocumentId: "missing-user" }), domainCode("LMS_REQUIRED_RELATION"));
      });

      await t.test("IdamBox User schema is unchanged", () => {
        const file = JSON.parse(readFileSync(path.join(backendDir, "src/api/idambox-user/content-types/idambox-user/schema.json"), "utf8")) as {
          attributes: Record<string, { target?: string }>;
        };
        const runtime = (strapi.contentTypes[USER as never] as unknown as { attributes: Record<string, { target?: string }> }).attributes;
        const system = ["id", "documentId", "createdAt", "updatedAt", "publishedAt", "createdBy", "updatedBy", "locale", "localizations"];
        assert.deepEqual(Object.keys(runtime).filter((name) => !system.includes(name)).sort(), Object.keys(file.attributes).sort());
        for (const attribute of Object.values(file.attributes)) assert.ok(!attribute.target?.startsWith("api::lms-"), attribute.target);
      });
    } finally {
      await booted.close();
    }
  });
}
