import type { Core } from "@strapi/strapi";
import { validateLmsInput } from "../../../lms/http/schemas";
import { createPendingEnrolment, type PendingEnrolmentInput } from "../../../lms/enrolment/pending";
import { createFamilyEnrolment, type FamilyEnrolmentInput } from "../../../lms/enrolment/family";
import { createPublicLimiter, normalizePublicContact, type PublicRequest } from "../../../lms/public/limiter";

type EnrolmentContext = PublicRequest & {
  params?: Record<string, unknown>; query?: unknown; querystring?: string; request?: { body?: unknown };
};

async function createEnrolment(host: Core.Strapi, ctx: EnrolmentContext) {
  const params = ctx.params ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : undefined;
  const input = validateLmsInput("lms/create-enrolment", {
    params, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body,
  });
  const { data } = input.body as { data: PendingEnrolmentInput };
  const normalized: PendingEnrolmentInput = {
    ...data, firstName: data.firstName.trim(), lastName: data.lastName.trim(),
    contactEmail: normalizePublicContact(data.contactEmail), contactPhone: data.contactPhone?.trim(),
    guardianName: data.guardianName?.trim(), guardianEmail: data.guardianEmail === undefined ? undefined : normalizePublicContact(data.guardianEmail),
    guardianPhone: data.guardianPhone?.trim(),
  };
  let limiter: ReturnType<typeof createPublicLimiter>;
  try { limiter = createPublicLimiter(host); }
  catch {
    throw Object.assign(new Error("Public LMS limiter configuration is unavailable; check LMS_PUBLIC_RATE_LIMIT_SECRET and trusted peers."),
      { status: 503, name: "ServiceUnavailableError", expose: true });
  }
  await limiter.claimForm(ctx, normalized.contactEmail);
  await createPendingEnrolment(host, normalized);
  return { accepted: true };
}

/** lms-phase-20-families-consent item 4: the family form; the same limiter and uniform acknowledgment. */
async function createFamily(host: Core.Strapi, ctx: EnrolmentContext) {
  const params = ctx.params ? Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))) : undefined;
  const input = validateLmsInput("lms/create-family-enrolment", { params, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body });
  const { data } = input.body as { data: FamilyEnrolmentInput };
  const normalized: FamilyEnrolmentInput = {
    ...data, guardian: { ...data.guardian, email: normalizePublicContact(data.guardian.email) },
    children: data.children.map(child => ({ ...child, ...(child.email === undefined ? {} : { email: normalizePublicContact(child.email) }) })),
  };
  let limiter: ReturnType<typeof createPublicLimiter>;
  try { limiter = createPublicLimiter(host); }
  catch {
    throw Object.assign(new Error("Public LMS limiter configuration is unavailable; check LMS_PUBLIC_RATE_LIMIT_SECRET and trusted peers."),
      { status: 503, name: "ServiceUnavailableError", expose: true });
  }
  await limiter.claimForm(ctx, normalized.guardian.email);
  await createFamilyEnrolment(host, normalized);
  return { accepted: true };
}

export default {
  createEnrolment: (ctx: EnrolmentContext) => createEnrolment(strapi, ctx),
  createFamilyEnrolment: (ctx: EnrolmentContext) => createFamily(strapi, ctx),
};
