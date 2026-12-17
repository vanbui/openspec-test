import { CSV_MAX_BYTES } from "../api/csrm-administration/services/csv-import";
import { ATTACHMENT_LIMITS } from "../csrm/files/attachment-policy";
import { IMPORT_MAX_BYTES as RISK_IMPORT_MAX_BYTES } from "../csrm/spreadsheets/import-file";
import { IMPORT_MAX_BYTES as LMS_IMPORT_MAX_BYTES } from "../lms/admin/imports/templates";
import { AUTHORING_PAYLOAD_LIMIT_BYTES } from "../lms/authoring/service";
import { MAX_DOCX_BYTES } from "../lms/docx/types";
import { VIDEO_UPLOAD_MAX_BYTES } from "../lms/media/vimeo-upload";
import { MAX_OMR_PDF_BYTES } from "../lms/omr/pdf";
import { FRAMING_BYTES } from "../platform/http-body/request-body";
import { SHARED_BODY } from "../platform/http-body/shared-body";
import type { Upload } from "../platform/http-body/uploads";

/*
 * Every limit on a request body beside the shared parser's own (SHARED_BODY; ADR 0015). The middlewares that apply them are registered in
 * config/middlewares.ts, in an order that matters. A path is compared in lower case without a trailing slash, as the
 * router matches it. tests/request-body.unit.test.ts checks each limit from both sides.
 */

const ID = "[^/]+";

/** The public LMS forms: anyone may post them, so they get little room (six children fit well inside it). */
export const PUBLIC_FORMS = {
  bytes: 16 * 1024,
  paths: new Set(["/api/v1/lms/enrolments", "/api/v1/lms/family_enrolments"]),
};

/** Saves of an online test. They need more than the shared JSON limit (B-WR-05). */
export const AUTHORING_SAVES = {
  bytes: AUTHORING_PAYLOAD_LIMIT_BYTES,
  methods: new Set(["POST", "PUT"]),
  path: /^\/lms\/online-tests(?:\/[a-z0-9]{24}(?:\/reset)?)?$/,
};

/** The LMS import preview: one small CSV and one field. */
export const IMPORT_PREVIEW = {
  path: "/api/v1/lms/admin/imports/preview",
  parser: { formLimit: "4kb", formidable: {
    maxFileSize: LMS_IMPORT_MAX_BYTES, maxTotalFileSize: LMS_IMPORT_MAX_BYTES, maxFiles: 1, maxFields: 1, maxFieldsSize: 4096,
  } },
};

/** The admin Media Library's upload routes: one file, several files, and a replacement (`@strapi/upload` routes/admin.js). */
export const MEDIA_LIBRARY_UPLOAD = new RegExp(`^/upload(/files(/${ID}/replace)?)?$`);

/** A video for the Media Library, the one file that may be larger than SHARED_BODY allows. */
export const VIDEO_UPLOAD = {
  bytes: VIDEO_UPLOAD_MAX_BYTES + FRAMING_BYTES,
  parser: { formLimit: SHARED_BODY.formLimit, formidable: { maxFileSize: VIDEO_UPLOAD_MAX_BYTES, maxTotalFileSize: VIDEO_UPLOAD_MAX_BYTES } },
};

/**
 * Every route that reads an uploaded file, with the largest file it documents. A route that starts to take one is added
 * here: multipart-boundary.unit.test.ts compares this list with the code that reads uploaded files.
 */
export const UPLOAD_ROUTES: readonly Upload[] = [
  { path: new RegExp("^/api/v1/(risk_types|controls|information_systems|information_assets)/import(/preview|/error_report)?$"), fileBytes: CSV_MAX_BYTES },
  { path: new RegExp(`^/api/v1/risk_assessments/${ID}/risk_imports/${ID}/(preview|commit|error_report)$`), fileBytes: RISK_IMPORT_MAX_BYTES },
  { path: new RegExp(`^/api/v1/assessment_requests/${ID}/attachments$`), fileBytes: ATTACHMENT_LIMITS.maxBytes },
  { path: new RegExp(`^/api/v1/risks/${ID}/evidence$`), fileBytes: ATTACHMENT_LIMITS.maxBytes },
  { path: new RegExp(`^${IMPORT_PREVIEW.path}$`), fileBytes: LMS_IMPORT_MAX_BYTES },
  { path: /^\/lms\/online-tests\/import$/, fileBytes: MAX_DOCX_BYTES },
  { path: /^\/lms\/offline-exams\/recognize$/, fileBytes: MAX_OMR_PDF_BYTES },
  // VIDEO_UPLOAD and SHARED_BODY keep their lower limits behind this one.
  { path: MEDIA_LIBRARY_UPLOAD, fileBytes: VIDEO_UPLOAD_MAX_BYTES, administrators: true },
];
