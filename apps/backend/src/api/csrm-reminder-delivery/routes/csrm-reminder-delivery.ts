import { factories } from '@strapi/strapi';

/* Phase 20 (D-01, D-27): delivery rows are written by the reminder run and its sender only, and no route reads them; no core route is mounted. */
export default factories.createCoreRouter('api::csrm-reminder-delivery.csrm-reminder-delivery' as Parameters<typeof factories.createCoreRouter>[0], { only: [] });
