import type { Core } from "@strapi/strapi";

import { CSRM_APPLICATION_SLUG, IAM_APPLICATION_SLUG } from "../../src/bootstrap/seed-csrm-data";

/*
 * One place for the Application slugs and Role ownership test fixtures use (plan 01-05, records 1, 2 and 8).
 *
 * Slugs follow the seed's exports, so fixtures match production before and after the canonical switch (01-05e).
 * These are Application row slugs, never OIDC client ids or token audiences.
 *
 * Role ownership (`Role.application`, `Role.birthright`) is supplied only when the running schema has those
 * attributes (01-05h); before that a fixture keeps its legacy payload. Once they exist the payload names exactly one
 * owner, so a fixture can never hide missing ownership.
 */
export const FIXTURE_APPLICATION_SLUGS: Readonly<Record<"csrm" | "iam", string>> = Object.freeze({ csrm: CSRM_APPLICATION_SLUG, iam: IAM_APPLICATION_SLUG });

type ContentTypeReader = Pick<Core.Strapi, "contentTypes">;

export function roleOwnershipSupported(strapi: ContentTypeReader): boolean {
  const attributes = (strapi.contentTypes as unknown as Record<string, { attributes?: Record<string, unknown> }>)["api::role.role"]?.attributes ?? {};
  return "application" in attributes && "birthright" in attributes;
}

/** Spread into a Role create: `{}` before the ownership schema, else exactly one owner and an explicit birthright. */
export function roleOwnership(strapi: ContentTypeReader, applicationDocumentId: string, options: { birthright?: boolean } = {}):
  { application: string; birthright: boolean } {
  // A legacy runtime (the IAM invariants' schema-only copies) gets the legacy payload.
  if (!roleOwnershipSupported(strapi)) return {} as { application: string; birthright: boolean };
  if (typeof applicationDocumentId !== "string" || !applicationDocumentId) throw new Error("ROLE_FIXTURE_OWNER_REQUIRED");
  return { application: applicationDocumentId, birthright: options.birthright ?? false };
}

/** Unit fixtures with no Strapi runtime: explicit ownership by slug. */
export function unitRoleOwnership(slug: string, options: { birthright?: boolean } = {}) {
  return { application: { slug, applicationStatus: "active" }, birthright: options.birthright ?? false };
}
