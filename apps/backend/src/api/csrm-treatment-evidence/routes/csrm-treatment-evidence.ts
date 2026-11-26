import { factories } from '@strapi/strapi';

/* Phase 20 (D-01, D-18): evidence files are served only through the treatment operations; no core route is mounted. */
export default factories.createCoreRouter('api::csrm-treatment-evidence.csrm-treatment-evidence' as Parameters<typeof factories.createCoreRouter>[0], { only: [] });
