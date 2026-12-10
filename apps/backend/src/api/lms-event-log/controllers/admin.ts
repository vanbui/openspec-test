import type { AcademicContext } from "../../../lms/http/academic";
import { serveAdminAudit } from "../../../lms/audit/reads";

export default { listAuditEvents: (ctx: AcademicContext) => serveAdminAudit(strapi, ctx) };
