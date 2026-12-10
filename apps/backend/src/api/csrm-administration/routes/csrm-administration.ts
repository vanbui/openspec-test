import type { Core } from "@strapi/strapi";

import { CSRM_ADMINISTRATION_OPERATIONS } from "../operations";
import { CSRM_INFORMATION_SYSTEM_OPERATIONS } from "../../csrm-information-system/operations";
import { CSRM_INFORMATION_ASSET_OPERATIONS } from "../../csrm-information-asset/operations";

/* Phase 22 (22-04; D-02, D-06): a reference read, granted through the human Security Analyst or the Admin role. */
const readPolicies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdministrationReadScope: true } },
];

/* Phase 22 (22-04; D-02, D-06): a reference write (create, import, import preview, template, error report, update), the Admin role's only. */
const managePolicies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdminScope: true } },
];

/* 19-14 (D-13): an export also names the list read it discloses (underlyingRead), beside the Administration read scope. */
const exportPolicies = (operation: string, underlyingRead: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation, requireAdministrationReadScope: true, underlyingRead } },
];

const pickerPolicies = (pickerOperation: string, administrationListOperation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation: pickerOperation, administrationListOperation } },
];

/*
 * Phase 19 (19-14; D-03 group 3, D-31, D-32, D-33): each collection's import template, error report and reference-list
 * export, listed before the collection's `/:id` routes. Phase 22 (22-04; D-02): the export is a reference read (the human
 * Security Analyst or the Admin); the template and the error report are the Admin's, through the manage Function.
 */
type FileRouteNames = {
  segment: string;
  template: keyof typeof CSRM_ADMINISTRATION_OPERATIONS;
  errorReport: keyof typeof CSRM_ADMINISTRATION_OPERATIONS;
  exportList: keyof typeof CSRM_ADMINISTRATION_OPERATIONS;
  listRead: keyof typeof CSRM_ADMINISTRATION_OPERATIONS;
};

const fileRoutes = ({ segment, template, errorReport, exportList, listRead }: FileRouteNames) => [
  {
    method: "GET" as const, path: `/v1/${segment}/export`, handler: `api::csrm-administration.csrm-administration.${exportList}`,
    config: {
      auth: { strategies: ["idambox-keycloak"] },
      policies: exportPolicies(CSRM_ADMINISTRATION_OPERATIONS[exportList], CSRM_ADMINISTRATION_OPERATIONS[listRead]),
    },
  },
  {
    method: "GET" as const, path: `/v1/${segment}/import/template`, handler: `api::csrm-administration.csrm-administration.${template}`,
    config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS[template]) },
  },
  {
    method: "POST" as const, path: `/v1/${segment}/import/error_report`, handler: `api::csrm-administration.csrm-administration.${errorReport}`,
    config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS[errorReport]) },
  },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    ...fileRoutes({ segment: "risk_types", template: "downloadRiskTypesImportTemplate", errorReport: "downloadRiskTypesImportErrorReport", exportList: "exportRiskTypes", listRead: "listRiskTypes" }),
    ...fileRoutes({ segment: "controls", template: "downloadControlsImportTemplate", errorReport: "downloadControlsImportErrorReport", exportList: "exportControls", listRead: "listControls" }),
    ...fileRoutes({ segment: "information_systems", template: "downloadInformationSystemsImportTemplate", errorReport: "downloadInformationSystemsImportErrorReport", exportList: "exportInformationSystems", listRead: "listInformationSystems" }),
    ...fileRoutes({ segment: "information_assets", template: "downloadInformationAssetsImportTemplate", errorReport: "downloadInformationAssetsImportErrorReport", exportList: "exportInformationAssets", listRead: "listInformationAssets" }),
    {
      method: "POST", path: "/v1/risk_types", handler: "api::csrm-administration.csrm-administration.createRiskType",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.createRiskType) },
    },
    {
      method: "GET", path: "/v1/risk_types/:riskTypeId", handler: "api::csrm-administration.csrm-administration.getRiskType",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: readPolicies(CSRM_ADMINISTRATION_OPERATIONS.getRiskType) },
    },
    {
      method: "PATCH", path: "/v1/risk_types/:riskTypeId", handler: "api::csrm-administration.csrm-administration.updateRiskType",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.updateRiskType) },
    },
    {
      method: "POST", path: "/v1/risk_types/import/preview", handler: "api::csrm-administration.csrm-administration.previewRiskTypesImport",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.previewRiskTypesImport) },
    },
    {
      method: "POST", path: "/v1/risk_types/import", handler: "api::csrm-administration.csrm-administration.importRiskTypes",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.importRiskTypes) },
    },
    {
      method: "POST", path: "/v1/controls", handler: "api::csrm-administration.csrm-administration.createControl",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.createControl) },
    },
    {
      method: "GET", path: "/v1/controls/:controlId", handler: "api::csrm-administration.csrm-administration.getControl",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: readPolicies(CSRM_ADMINISTRATION_OPERATIONS.getControl) },
    },
    {
      method: "PATCH", path: "/v1/controls/:controlId", handler: "api::csrm-administration.csrm-administration.updateControl",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.updateControl) },
    },
    {
      method: "POST", path: "/v1/controls/import/preview", handler: "api::csrm-administration.csrm-administration.previewControlsImport",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.previewControlsImport) },
    },
    {
      method: "POST", path: "/v1/controls/import", handler: "api::csrm-administration.csrm-administration.importControls",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.importControls) },
    },
    {
      method: "GET", path: "/v1/information_systems", handler: "api::csrm-administration.csrm-administration.listInformationSystems",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: pickerPolicies(CSRM_INFORMATION_SYSTEM_OPERATIONS.selector, CSRM_ADMINISTRATION_OPERATIONS.listInformationSystems) },
    },
    {
      method: "POST", path: "/v1/information_systems", handler: "api::csrm-administration.csrm-administration.createInformationSystem",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.createInformationSystem) },
    },
    {
      method: "GET", path: "/v1/information_systems/:informationSystemId", handler: "api::csrm-administration.csrm-administration.getInformationSystem",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: readPolicies(CSRM_ADMINISTRATION_OPERATIONS.getInformationSystem) },
    },
    {
      method: "PATCH", path: "/v1/information_systems/:informationSystemId", handler: "api::csrm-administration.csrm-administration.updateInformationSystem",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.updateInformationSystem) },
    },
    {
      method: "POST", path: "/v1/information_systems/import/preview", handler: "api::csrm-administration.csrm-administration.previewInformationSystemsImport",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.previewInformationSystemsImport) },
    },
    {
      method: "POST", path: "/v1/information_systems/import", handler: "api::csrm-administration.csrm-administration.importInformationSystems",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.importInformationSystems) },
    },
    {
      method: "GET", path: "/v1/information_assets", handler: "api::csrm-administration.csrm-administration.listInformationAssets",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: pickerPolicies(CSRM_INFORMATION_ASSET_OPERATIONS.selector, CSRM_ADMINISTRATION_OPERATIONS.listInformationAssets) },
    },
    {
      method: "POST", path: "/v1/information_assets", handler: "api::csrm-administration.csrm-administration.createInformationAsset",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.createInformationAsset) },
    },
    {
      method: "GET", path: "/v1/information_assets/:informationAssetId", handler: "api::csrm-administration.csrm-administration.getInformationAsset",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: readPolicies(CSRM_ADMINISTRATION_OPERATIONS.getInformationAsset) },
    },
    {
      method: "PATCH", path: "/v1/information_assets/:informationAssetId", handler: "api::csrm-administration.csrm-administration.updateInformationAsset",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.updateInformationAsset) },
    },
    {
      method: "POST", path: "/v1/information_assets/import/preview", handler: "api::csrm-administration.csrm-administration.previewInformationAssetsImport",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.previewInformationAssetsImport) },
    },
    {
      method: "POST", path: "/v1/information_assets/import", handler: "api::csrm-administration.csrm-administration.importInformationAssets",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: managePolicies(CSRM_ADMINISTRATION_OPERATIONS.importInformationAssets) },
    },
  ],
};

export default config;
