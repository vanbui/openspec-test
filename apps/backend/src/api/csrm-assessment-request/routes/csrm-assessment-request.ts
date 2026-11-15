import type { Core } from "@strapi/strapi";
import { factories } from "@strapi/strapi";
import { CSRM_ASSESSMENT_REQUEST_OPERATIONS, exportAnalystReviewRequests, listAnalystReviewRequests } from '../operations';

/*
 * CSRM's request service calls this core router, so its actions authenticate like every other CSRM
 * route. Strapi copies core-router config onto each mounted route, where content-API authentication
 * reads `auth.strategies`; the core-router typings only declare `scope`, hence the cast.
 */
const keycloakAuth = { strategies: ['idambox-keycloak'] } as unknown as { scope: string[] };

const coreRouter = factories.createCoreRouter('api::csrm-assessment-request.csrm-assessment-request', {
  config: {
    find: {
      auth: keycloakAuth,
      policies: [
        'global::csrm-app-enabled',
        {
          name: 'global::csrm-authorization',
          config: {
            operation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.find,
            requireRequestCollectionScope: true,
          },
        },
      ],
    },
    findOne: {
      auth: keycloakAuth,
      policies: [
        'global::csrm-app-enabled',
        {
          name: 'global::csrm-authorization',
          config: {
            operation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.findOne,
            requireRequestOwnership: true,
          },
        },
      ],
    },
    create: {
      auth: keycloakAuth,
      policies: [
        'global::csrm-app-enabled',
        {
          name: 'global::csrm-authorization',
          config: { operation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.create },
        },
      ],
    },
    update: {
      auth: keycloakAuth,
      policies: [
        'global::csrm-app-enabled',
        {
          name: 'global::csrm-authorization',
          config: {
            operation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.update,
            requireRequestOwnership: true,
          },
        },
      ],
    },
    delete: {
      auth: keycloakAuth,
      policies: [
        'global::csrm-app-enabled',
        {
          name: 'global::csrm-authorization',
          config: {
            operation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.delete,
            requireRequestOwnership: true,
          },
        },
      ],
    },
  },
});

const reviewQueueRoute = {
  method: "GET",
  path: "/v1/assessment_requests",
  handler: "api::csrm-assessment-request.csrm-assessment-request.find",
  config: {
    auth: { strategies: ["idambox-keycloak"] },
    policies: [
      "global::csrm-app-enabled",
      {
        name: "global::csrm-authorization",
        config: {
          operation: listAnalystReviewRequests,
          requireAnalystRequestCollectionScope: true,
        },
      },
    ],
  },
};

/*
 * Phase 19 (D-04, D-13): the review queue's export, beside its list and before every /v1/assessment_requests/:requestId
 * route, so the export never reaches a request route. The list's policy configuration, plus the queue read it discloses.
 */
const reviewQueueExportRoute = {
  method: "GET",
  path: "/v1/assessment_requests/export",
  handler: "api::csrm-assessment-request.csrm-assessment-request.exportReviewRequests",
  config: {
    auth: { strategies: ["idambox-keycloak"] },
    policies: [
      "global::csrm-app-enabled",
      {
        name: "global::csrm-authorization",
        config: {
          operation: exportAnalystReviewRequests,
          requireAnalystRequestCollectionScope: true,
          underlyingRead: listAnalystReviewRequests,
        },
      },
    ],
  },
};

const revertToDraftRoute = {
  method: "POST",
  path: "/v1/assessment_requests/:requestId/revert_to_draft",
  handler: "api::csrm-assessment-request.csrm-assessment-request.revertToDraft",
  config: {
    auth: { strategies: ["idambox-keycloak"] },
    policies: [
      "global::csrm-app-enabled",
      {
        name: "global::csrm-authorization",
        config: {
          operation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.revertToDraft,
          requireRequestOwnership: true,
        },
      },
    ],
  },
};

const routes = {
  type: "content-api",
  get routes() {
    const coreRoutes = coreRouter.routes;
    return [
      reviewQueueRoute,
      reviewQueueExportRoute,
      revertToDraftRoute,
      ...(typeof coreRoutes === "function" ? coreRoutes() : coreRoutes),
    ];
  },
};

export default routes as Core.RouterConfig;
