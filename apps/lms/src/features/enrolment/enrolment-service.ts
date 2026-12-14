import 'server-only';
import { createLmsPublicClient, type LmsPublicClientOptions } from '@/lib/api/public-client';
import { responseFailure, type Result } from '@/features/shell/result';
import { PRIVACY_NOTICE_VERSION, enrolmentAcceptedSchema, publicCampusesSchema, publicClassesSchema, type EnrolmentForm, type FamilyForm } from './enrolment-schema';

export type CampusOption = { id: string; name: string };
export type ClassOption = { id: string; name: string; campusId: string };
export type EnrolmentChoices = { campuses: CampusOption[]; classes: ClassOption[]; classesTruncated: boolean };

/** A very long public class list is cut, in server order, rather than failing the page (lms-class-campus). */
export const MAX_PUBLIC_CLASSES = 1000;
export type SubmitOutcome = { status: 'submitted' } | { status: 'rate-limited'; retryAt?: number } | { status: 'invalid' } | { status: 'unavailable' };

const MAX_CAMPUS_PAGES = 5;

/** Labels and ids only; nothing else from the public reads is kept. */
export function createEnrolmentService(options: LmsPublicClientOptions) {
  const client = () => createLmsPublicClient(options);
  return {
    async choices(): Promise<Result<EnrolmentChoices>> {
      try {
        const campuses: CampusOption[] = [];
        for (let page = 1; page <= MAX_CAMPUS_PAGES; page += 1) {
          const { data, response } = await client().GET('/v1/lms/public/campuses', { params: { query: { page, pageSize: 100 } } });
          const failure = responseFailure(response);
          if (failure) return failure;
          const parsed = publicCampusesSchema.safeParse(data);
          if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
          for (const row of parsed.data.data) campuses.push({ id: row.documentId, name: row.name?.trim() || 'Unnamed campus' });
          if (page >= (parsed.data.meta?.pagination.pageCount ?? 1)) break;
        }
        const { data, response } = await client().GET('/v1/lms/public/classes');
        const failure = responseFailure(response);
        if (failure) return failure;
        const parsed = publicClassesSchema.safeParse(data);
        if (!parsed.success) return { status: 'unavailable', reason: 'malformed' };
        const known = new Set(campuses.map(campus => campus.id));
        const classesTruncated = parsed.data.data.length > MAX_PUBLIC_CLASSES;
        const classes = parsed.data.data.slice(0, MAX_PUBLIC_CLASSES)
          .filter(row => row.campus && known.has(row.campus))
          .map(row => ({ id: row.documentId, name: row.className?.trim() || 'Unnamed class', campusId: row.campus! }));
        return { status: 'available', data: { campuses, classes, classesTruncated } };
      } catch (error) {
        return { status: 'unavailable', reason: error instanceof SyntaxError ? 'malformed' : 'network' };
      }
    },
    /** lms-phase-20-families-consent item 4: the family form; the acknowledgment is uniform whatever was stored. */
    async submitFamily(form: FamilyForm): Promise<SubmitOutcome> {
      try {
        const body = { data: { guardian: { firstName: form.guardian.firstName, lastName: form.guardian.lastName, email: form.guardian.email,
          ...(form.guardian.phone ? { phone: form.guardian.phone } : {}), relationship: form.guardian.relationship },
          campus: form.campus, privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
          children: form.children.map(child => ({ firstName: child.firstName, lastName: child.lastName, ...(child.email ? { email: child.email } : {}),
            dateOfBirth: child.dateOfBirth, yearLevel: child.yearLevel, ...(child.daySchool ? { daySchool: child.daySchool } : {}), consents: child.consents })) } };
        const { data, response } = await client().POST('/v1/lms/family_enrolments', { body });
        if (response.status === 400) return { status: 'invalid' };
        const failure = responseFailure(response);
        if (failure?.status === 'rate-limited') return failure.retryAt === undefined ? { status: 'rate-limited' } : { status: 'rate-limited', retryAt: failure.retryAt };
        if (failure) return { status: 'unavailable' };
        return enrolmentAcceptedSchema.safeParse(data).success ? { status: 'submitted' } : { status: 'unavailable' };
      } catch {
        return { status: 'unavailable' };
      }
    },
    async submit(form: EnrolmentForm): Promise<SubmitOutcome> {
      try {
        const { data, response } = await client().POST('/v1/lms/enrolments', { body: { data: withoutEmpty(form) } });
        if (response.status === 400) return { status: 'invalid' };
        const failure = responseFailure(response);
        if (failure?.status === 'rate-limited') return failure.retryAt === undefined ? { status: 'rate-limited' } : { status: 'rate-limited', retryAt: failure.retryAt };
        if (failure) return { status: 'unavailable' };
        return enrolmentAcceptedSchema.safeParse(data).success ? { status: 'submitted' } : { status: 'unavailable' };
      } catch {
        return { status: 'unavailable' };
      }
    },
  };
}

function withoutEmpty(form: EnrolmentForm): EnrolmentForm {
  return Object.fromEntries(Object.entries(form).filter(([, value]) => value !== undefined && value !== '')) as EnrolmentForm;
}
