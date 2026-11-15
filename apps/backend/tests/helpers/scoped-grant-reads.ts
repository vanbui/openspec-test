/*
 * App-scoped grant loading (LMS plan 01-06) reads an IdamBox User's explicit Roles and the application's birthright
 * Role through filtered Role queries, and checks the Application row. Policy unit tests keep their fakes, which serve a
 * user with populated roles and one birthright Role; this wrapper answers the scoped reads from that same data, every
 * fake Role belonging to the active `csrm` Application. The real queries run in the integration tests.
 */

type Documents = (uid: string) => unknown;
type RoleQuery = { filters?: { idamboxUsers?: { documentId?: { $eq?: string } } } };

export function withScopedGrantReads<T extends { documents: Documents }>(strapi: T): T & { db: { query: Documents } } {
  const documents = strapi.documents.bind(strapi);
  const scoped = {
    ...strapi,
    documents(uid: string) {
      if (uid === "api::application.application") {
        return { findMany: async () => [{ applicationStatus: "active" }] };
      }
      if (uid === "api::role.role") {
        const base = documents(uid) as { findMany: (query: RoleQuery) => Promise<unknown[]> };
        return {
          ...base,
          findMany: async (query: RoleQuery) => {
            const holder = query?.filters?.idamboxUsers?.documentId?.$eq;
            if (holder === undefined) return base.findMany(query);
            const users = documents("api::idambox-user.idambox-user") as { findOne: (input: { documentId: string }) => Promise<{ roles?: unknown[] } | null> };
            return (await users.findOne({ documentId: holder }))?.roles ?? [];
          },
        };
      }
      if (uid === "api::idambox-user.idambox-user") {
        // The admission read (record 5) needs the account's grantsGeneration; fake users are at generation 0.
        const base = documents(uid) as { findOne: (input: unknown) => Promise<Record<string, unknown> | null> };
        return { ...base, findOne: async (input: unknown) => {
          const user = await base.findOne(input);
          return user ? { grantsGeneration: 0, ...user } : user;
        } };
      }
      return documents(uid);
    },
  } as T;
  return {
    ...scoped,
    db: { query(uid: string) {
      const service = scoped.documents(uid) as {
        findOne?: (input: unknown) => Promise<unknown>;
        findMany?: (input: unknown) => Promise<unknown[]>;
      };
      const input = (query: { where?: Record<string, unknown>; select?: string[]; populate?: unknown; limit?: number }) => ({
        ...query, ...query.where, fields: query.select, filters: query.where,
      });
      return {
        findOne: (query: Parameters<typeof input>[0]) => service.findOne!(input(query)),
        findMany: (query: Parameters<typeof input>[0]) => service.findMany!(input(query)),
      };
    } },
  };
}
