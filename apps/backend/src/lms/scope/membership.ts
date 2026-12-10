import type { Core, UID } from "@strapi/strapi";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
const GUARDIAN_LINK = "api::lms-guardian-link.lms-guardian-link";

/** The caller's class documentIds, read from the lms-class students and tutors link tables (record 03-13). */
export type LmsMembership = {
  userDocumentId: string; studentClassIds: ReadonlySet<string>; tutorClassIds: ReadonlySet<string>;
  /** ENTRANCE tests the caller holds an unrevoked assignment for. */
  entranceTestIds: ReadonlySet<string>;
  /** Students the caller holds an ACTIVE guardian link to (lms-phase-20-families-consent item 6); read only for the Parent branch. */
  childStudentIds?: ReadonlySet<string>;
};

type MembershipHost = Pick<Core.Strapi, "db">;
type LinkAttribute = { joinTable?: { name?: string; joinColumn?: { name?: string }; inverseJoinColumn?: { name?: string } } };

function link(strapi: MembershipHost, attribute: "students" | "tutors") {
  const join = (strapi.db.metadata.get(CLASS as UID.ContentType).attributes[attribute] as LinkAttribute | undefined)?.joinTable;
  if (!join?.name || !join.joinColumn?.name || !join.inverseJoinColumn?.name) throw new Error("LMS_SCOPE_METADATA_MISSING");
  return { table: join.name, classColumn: join.joinColumn.name, userColumn: join.inverseJoinColumn.name };
}

async function classIds(strapi: MembershipHost, attribute: "students" | "tutors", userId: number): Promise<Set<string>> {
  const { table, classColumn, userColumn } = link(strapi, attribute);
  const rows = await strapi.db.getConnection(table).select(classColumn).where(userColumn, userId) as Record<string, number>[];
  const ids = rows.map((row) => row[classColumn]);
  if (!ids.length) return new Set();
  const classes = await strapi.db.query(CLASS as UID.ContentType).findMany({ where: { id: { $in: ids } }, select: ["documentId"] }) as { documentId: string }[];
  return new Set(classes.map((row) => row.documentId));
}

type ScopeRow = { id: number; documentId: string; [attribute: string]: unknown };

/** Parent-chain reads for scope rules, injected so rules stay testable without a boot. */
export type LmsScopeReader = {
  /** One row by documentId with the given relations populated, or null. */
  find: (uid: string, documentId: string, populate?: Record<string, unknown>) => Promise<ScopeRow | null>;
  findMany?: (uid: string, where: Record<string, unknown>, populate?: Record<string, unknown>) => Promise<ScopeRow[]>;
  /** The first row matching a where clause, or null. */
  findFirst: (uid: string, where: Record<string, unknown>, populate?: Record<string, unknown>) => Promise<ScopeRow | null>;
};

export function strapiScopeReader(strapi: MembershipHost): LmsScopeReader {
  const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
  return {
    findMany: async (uid, where, populate) => await query(uid).findMany({ where, ...(populate ? { populate } : {}) }) as ScopeRow[],
    find: async (uid, documentId, populate) => await query(uid).findOne({ where: { documentId }, ...(populate ? { populate } : {}) }) as ScopeRow | null,
    findFirst: async (uid, where, populate) => await query(uid).findOne({ where, ...(populate ? { populate } : {}) }) as ScopeRow | null,
  };
}

/** Membership of an identity the grant gate admitted; an unknown identity has no classes. */
export async function resolveLmsMembership(strapi: MembershipHost, identity: { documentId: string }, options: { children?: boolean; adminOnly?: boolean } = {}): Promise<LmsMembership> {
  const user = await strapi.db.query(USER as UID.ContentType).findOne({ where: { documentId: identity.documentId }, select: ["id", "documentId"] }) as { id: number } | null;
  if (!user || options.adminOnly) return { userDocumentId: identity.documentId, studentClassIds: new Set(), tutorClassIds: new Set(), entranceTestIds: new Set(), childStudentIds: new Set() };
  const [studentClassIds, tutorClassIds, assignments, links] = await Promise.all([
    classIds(strapi, "students", user.id), classIds(strapi, "tutors", user.id),
    strapi.db.query(ASSIGNMENT as UID.ContentType).findMany({ where: { student: { id: user.id }, revokedAt: { $null: true } }, populate: { onlineTest: true } }) as Promise<{ onlineTest?: { documentId: string; testType?: string } | null }[]>,
    // Read per request, never cached, so a revoked link ends access on the next call.
    options.children ? strapi.db.query(GUARDIAN_LINK as UID.ContentType).findMany({ where: { guardian: { id: user.id }, status: "ACTIVE" }, populate: { student: { select: ["documentId"] } } }) as Promise<{ student?: { documentId: string } | null }[]> : Promise.resolve([]),
  ]);
  const entranceTestIds = new Set(assignments.map((row) => row.onlineTest).filter((test) => test?.testType === "ENTRANCE").map((test) => test!.documentId));
  const childStudentIds = new Set(links.map((row) => row.student?.documentId).filter((id): id is string => typeof id === "string"));
  return { userDocumentId: identity.documentId, studentClassIds, tutorClassIds, entranceTestIds, childStudentIds };
}
