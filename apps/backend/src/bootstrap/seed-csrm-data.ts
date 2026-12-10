import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Core } from "@strapi/strapi";

import catalogue from "./idambox-csrm-role-function-api-catalogue.json";
import { DEVELOPMENT_FIXTURE_SUBJECTS, developmentFixtureSubject } from "../keycloak/development-fixture-subjects";
import { APPLICATION_SLUGS } from "../platform/application-slugs";

export const CSRM_APPLICATION_SLUG = APPLICATION_SLUGS.CSRM;
export const IAM_APPLICATION_SLUG = APPLICATION_SLUGS.IAM;
const IDENTITY_PROVISIONING_FUNCTION_ID = "function.identity_provisioning.api";
const CSRM_SECURITY_ANALYST_ROLE_NAME = "Security Analyst";
const CONTROL_CATALOGUE_FILES = [
  "aescsf-v2-toolkit-1.1.json",
  "apra-cps-230-2026.json",
  "apra-cps-234-2019.json",
  "asd-ism-controls-2026.06.18.json",
  "cis-controls-v8.1.json",
  "essential-eight-2023-11.json",
  "iso-iec-27001-2022-annex-a.json",
  "nist-csf-2.0.json",
  "owasp-asvs-5.0.0.json",
  "privacy-act-app-ndb-2026-06-04.json",
  "pspf-release-2026.json",
  "soci-cirmp-2026-06-10.json",
] as const;
// D-46: CSRM's titles for controls whose catalogue gives no label. It sits beside the vendored
// catalogues and outside CONTROL_CATALOGUE_FILES, so the publishers' files stay as retrieved.
const CONTROL_TITLE_FILE = "csrm-control-titles.json";
const CONTROL_TITLE_BASES = ["framework", "descriptive"] as const;
const CONTROL_TITLE_MIN_LENGTH = 3;
const CONTROL_TITLE_MAX_LENGTH = 100;
const CONTROL_QUERY_PAGE_SIZE = 1_000;
const CSRM_APPLICATION = {
  name: "IdamBox CSRM",
  slug: CSRM_APPLICATION_SLUG,
  description:
    "Cybersecurity Risk Manager module for automating cybersecurity risk management processes.",
  applicationStatus: "active",
} as const;
const IAM_APPLICATION = {
  name: "IdamBox IAM",
  slug: IAM_APPLICATION_SLUG,
  description: "Identity Source provisioning for the IdamBox platform.",
  applicationStatus: "active",
} as const;

type SeededFunction = {
  documentId: string;
  functionApis?: Array<{
    documentId: string;
    name: string;
    url: string;
  }>;
};

type JsonPrimitive = boolean | null | number | string;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
type JsonObject = { [key: string]: JsonValue };

export type ControlCatalogue = {
  catalogueData: JsonObject;
  controls: Array<JsonObject & { id: string }>;
  framework: JsonObject & { name: string };
  sourceFile: string;
};

export type ControlSeed = {
  controlNumber: string;
  controlReference: string | undefined;
  description: string | undefined;
  framework: string;
  frameworkSource: string | undefined;
  frameworkVersion: string | undefined;
  name: string;
  sourceData: JsonObject;
};

// A stored control, as the create-only seed reads it: its number, to know it exists.
type ExistingControl = { controlNumber?: string | null; documentId: string };

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonBlankString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : undefined;
}

function nestedString(
  object: JsonObject,
  objectKey: string,
  stringKey: string,
): string | undefined {
  const nestedObject = object[objectKey];

  return isJsonObject(nestedObject)
    ? nonBlankString(nestedObject[stringKey])
    : undefined;
}

function lastString(value: JsonValue | undefined): string | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }

  return nonBlankString(value[value.length - 1]);
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    const stringValue = nonBlankString(value);

    if (stringValue) {
      return stringValue;
    }
  }

  return undefined;
}

function parseControlCatalogue(
  sourceFile: string,
  source: string,
): ControlCatalogue {
  let parsed: unknown;

  try {
    parsed = JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";

    throw new Error(
      `Control catalogue ${sourceFile} is not valid JSON.${detail}`,
    );
  }

  if (!isJsonObject(parsed)) {
    throw new Error(`Control catalogue ${sourceFile} must contain an object.`);
  }

  const framework = parsed.framework;
  const controls = parsed.controls;
  const controlCount = parsed.controlCount;

  if (!isJsonObject(framework) || !nonBlankString(framework.name)) {
    throw new Error(
      `Control catalogue ${sourceFile} must define framework.name.`,
    );
  }

  if (!Array.isArray(controls)) {
    throw new Error(`Control catalogue ${sourceFile} must define controls.`);
  }

  if (!Number.isInteger(controlCount) || controlCount !== controls.length) {
    throw new Error(
      `Control catalogue ${sourceFile} declares ${String(controlCount)} controls but contains ${controls.length}.`,
    );
  }

  const validatedControls = controls.map((control, index) => {
    if (!isJsonObject(control) || !nonBlankString(control.id)) {
      throw new Error(
        `Control catalogue ${sourceFile} has an invalid control at index ${index}.`,
      );
    }

    return {
      ...control,
      id: nonBlankString(control.id) as string,
    };
  });
  const controlIds = validatedControls.map((control) => control.id);

  if (new Set(controlIds).size !== controlIds.length) {
    throw new Error(`Control catalogue ${sourceFile} contains duplicate IDs.`);
  }

  const { controls: _controls, ...catalogueData } = parsed;

  return {
    catalogueData,
    controls: validatedControls,
    framework: {
      ...framework,
      name: nonBlankString(framework.name) as string,
    },
    sourceFile,
  };
}

function controlTitleError(sourceFile: string, detail: string): Error {
  return new Error(`Control title file ${sourceFile} ${detail}`);
}

function controlTitleProblem(controlId: string, title: unknown): string | undefined {
  if (typeof title !== "string") {
    return "is not a string";
  }

  if (title !== title.trim()) {
    return "has leading or trailing spaces";
  }

  if (title.length < CONTROL_TITLE_MIN_LENGTH || title.length > CONTROL_TITLE_MAX_LENGTH) {
    return `is not ${CONTROL_TITLE_MIN_LENGTH} to ${CONTROL_TITLE_MAX_LENGTH} characters long`;
  }

  if (/[\u2013\u2014]/.test(title)) {
    return "contains an em dash or an en dash";
  }

  if (/[\r\n]/.test(title)) {
    return "contains a line break";
  }

  if (title.endsWith(".")) {
    return "ends with a full stop";
  }

  if (title.toLowerCase().startsWith(controlId.toLowerCase())) {
    return "starts with its own control id";
  }

  return undefined;
}

/*
 * Reads the CSRM title file (D-46) against the parsed catalogues and returns each titled control's
 * title by control id. It refuses anything that could mislabel a control, naming the file and the
 * control. Coverage (a title for every control its catalogue leaves unlabelled) is proved by the tests,
 * not enforced here. These checks fail fast, though: a catalogue update that removes a titled control, or
 * starts labelling one the file titles, leaves the file stale, and a seeded start then stops with that
 * error until the title file is corrected. control-titles.unit.test.ts reports the same error first.
 */
export function parseControlTitles(
  sourceFile: string,
  source: string,
  catalogues: ControlCatalogue[],
): Map<string, string> {
  return parseControlTitleFile(sourceFile, source, catalogues).titles;
}

/*
 * supersededTitles keeps each title an earlier seed stored for a control (10-23 walkthrough fix 3). It may list only
 * controls the file titles, each with a non-empty list of well-formed titles other than the current one. Since 22-08
 * (ruling 8) the seed is create-only and no longer renames a stored control; the title file is still read and checked
 * whole, so the list stays valid for anyone reading it.
 */
function parseSupersededTitles(
  sourceFile: string,
  superseded: JsonValue | undefined,
  titles: JsonObject,
): Map<string, string[]> {
  const result = new Map<string, string[]>();

  if (superseded === undefined) {
    return result;
  }

  if (!isJsonObject(superseded)) {
    throw controlTitleError(sourceFile, "must define supersededTitles as an object.");
  }

  for (const [catalogueFile, catalogueSuperseded] of Object.entries(superseded)) {
    const catalogueTitles = titles[catalogueFile];

    if (!isJsonObject(catalogueTitles)) {
      throw controlTitleError(
        sourceFile,
        `lists superseded titles for ${catalogueFile}, which it does not title.`,
      );
    }

    if (!isJsonObject(catalogueSuperseded)) {
      throw controlTitleError(
        sourceFile,
        `must map ${catalogueFile} control ids to superseded titles.`,
      );
    }

    for (const [controlId, earlierTitles] of Object.entries(catalogueSuperseded)) {
      const currentTitle = catalogueTitles[controlId];

      if (typeof currentTitle !== "string") {
        throw controlTitleError(
          sourceFile,
          `lists superseded titles for ${controlId}, which it does not title in ${catalogueFile}.`,
        );
      }

      if (!Array.isArray(earlierTitles) || earlierTitles.length === 0) {
        throw controlTitleError(
          sourceFile,
          `must list the superseded titles of ${controlId} in ${catalogueFile} as a non-empty list.`,
        );
      }

      for (const earlierTitle of earlierTitles) {
        const problem = controlTitleProblem(controlId, earlierTitle);

        if (problem) {
          throw controlTitleError(
            sourceFile,
            `has a superseded title for ${controlId} in ${catalogueFile} that ${problem}.`,
          );
        }

        if (earlierTitle === currentTitle) {
          throw controlTitleError(
            sourceFile,
            `lists the current title of ${controlId} in ${catalogueFile} as superseded.`,
          );
        }
      }

      result.set(controlId, earlierTitles as string[]);
    }
  }

  return result;
}

function parseControlTitleFile(
  sourceFile: string,
  source: string,
  catalogues: ControlCatalogue[],
): { supersededTitles: Map<string, string[]>; titles: Map<string, string> } {
  let parsed: unknown;

  try {
    parsed = JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";

    throw controlTitleError(sourceFile, `is not valid JSON.${detail}`);
  }

  if (!isJsonObject(parsed)) {
    throw controlTitleError(sourceFile, "must contain an object.");
  }

  const { description, sources, titles } = parsed;

  if (!nonBlankString(description)) {
    throw controlTitleError(sourceFile, "must define description.");
  }

  if (!isJsonObject(sources) || !isJsonObject(titles)) {
    throw controlTitleError(sourceFile, "must define sources and titles as objects.");
  }

  for (const catalogueFile of new Set([...Object.keys(sources), ...Object.keys(titles)])) {
    if (!(catalogueFile in sources) || !(catalogueFile in titles)) {
      throw controlTitleError(
        sourceFile,
        `must list ${catalogueFile} in both sources and titles.`,
      );
    }
  }

  const cataloguesByFile = new Map(
    catalogues.map((catalogue) => [catalogue.sourceFile, catalogue]),
  );
  const result = new Map<string, string>();

  for (const [catalogueFile, catalogueTitles] of Object.entries(titles)) {
    const catalogue = cataloguesByFile.get(catalogueFile);

    if (
      !(CONTROL_CATALOGUE_FILES as readonly string[]).includes(catalogueFile) ||
      !catalogue
    ) {
      throw controlTitleError(
        sourceFile,
        `names ${catalogueFile}, which is not a CSRM control catalogue.`,
      );
    }

    const sourceEntry = sources[catalogueFile];

    if (
      !isJsonObject(sourceEntry) ||
      !(CONTROL_TITLE_BASES as readonly unknown[]).includes(sourceEntry.basis) ||
      !nonBlankString(sourceEntry.note)
    ) {
      throw controlTitleError(
        sourceFile,
        `must give ${catalogueFile} a basis of framework or descriptive and a note.`,
      );
    }

    if (!isJsonObject(catalogueTitles)) {
      throw controlTitleError(
        sourceFile,
        `must map ${catalogueFile} control ids to titles.`,
      );
    }

    const controlsById = new Map(
      catalogue.controls.map((control) => [control.id, control]),
    );

    for (const [controlId, title] of Object.entries(catalogueTitles)) {
      const control = controlsById.get(controlId);

      if (!control) {
        throw controlTitleError(
          sourceFile,
          `titles ${controlId}, which ${catalogueFile} does not contain.`,
        );
      }

      if (catalogueLabel(control)) {
        throw controlTitleError(
          sourceFile,
          `titles ${controlId}, which ${catalogueFile} already labels.`,
        );
      }

      const problem = controlTitleProblem(controlId, title);

      if (problem) {
        throw controlTitleError(
          sourceFile,
          `has a title for ${controlId} in ${catalogueFile} that ${problem}.`,
        );
      }

      result.set(controlId, title as string);
    }
  }

  return {
    supersededTitles: parseSupersededTitles(sourceFile, parsed.supersededTitles, titles),
    titles: result,
  };
}

/*
 * Reads the twelve vendored catalogues and the CSRM title file from src/bootstrap/controls under the
 * app root, refusing duplicate control ids across catalogues.
 */
export async function readControlLibrary(
  appRoot: string,
): Promise<{
  catalogues: ControlCatalogue[];
  supersededTitles: Map<string, string[]>;
  titles: Map<string, string>;
}> {
  const catalogueDirectory = path.resolve(
    appRoot,
    "src",
    "bootstrap",
    "controls",
  );
  const catalogues = await Promise.all(
    CONTROL_CATALOGUE_FILES.map(async (sourceFile) => {
      const source = await readFile(
        path.join(catalogueDirectory, sourceFile),
        "utf8",
      );

      return parseControlCatalogue(sourceFile, source);
    }),
  );
  const controlIds = catalogues.flatMap((catalogue) =>
    catalogue.controls.map((control) => control.id),
  );

  if (new Set(controlIds).size !== controlIds.length) {
    throw new Error("CSRM control catalogues contain duplicate control IDs.");
  }

  const titleSource = await readFile(
    path.join(catalogueDirectory, CONTROL_TITLE_FILE),
    "utf8",
  );

  return {
    catalogues,
    ...parseControlTitleFile(CONTROL_TITLE_FILE, titleSource, catalogues),
  };
}

function catalogueLabel(control: JsonObject): string | undefined {
  return firstString(
    control.title,
    control.objective,
    control.strategy,
    nestedString(control, "section", "name"),
    nestedString(control, "category", "title"),
    lastString(control.groupPath),
  );
}

// The catalogue's own label comes first; a CSRM title applies only where the catalogue has none.
function controlName(
  control: JsonObject & { id: string },
  titles: Map<string, string>,
): string {
  const label = catalogueLabel(control) ?? titles.get(control.id);

  return label ? `${control.id} — ${label}` : control.id;
}

function controlReference(control: JsonObject): string | undefined {
  const clause =
    typeof control.clause === "number"
      ? `Clause ${control.clause}`
      : nonBlankString(control.clause);
  const sectionNumber = nonBlankString(control.sectionNumber);

  return (
    firstString(
      control.sourceClause,
      clause,
      control.oscalId,
      control.objectiveId,
      nestedString(control, "parentControl", "id"),
      nestedString(control, "category", "id"),
      nestedString(control, "section", "id"),
      sectionNumber ? `Section ${sectionNumber}` : undefined,
    )
  );
}

// The description the seed derives from a catalogue entry, for a fresh seed and for recognising one it wrote.
function controlDescription(control: JsonObject): string | undefined {
  return firstString(control.statement, control.legalText, control.title);
}

// The framework facts the seed derives from a catalogue's framework block, likewise.
function catalogueFrameworkVersion(framework: JsonObject): string | undefined {
  return firstString(framework.version, framework.release);
}

function catalogueFrameworkSource(framework: JsonObject): string | undefined {
  return firstString(framework.source);
}

export function createControlSeeds(
  catalogues: ControlCatalogue[],
  titles: Map<string, string>,
): ControlSeed[] {
  return catalogues.flatMap((catalogue) => {
    const frameworkVersion = catalogueFrameworkVersion(catalogue.framework);
    const frameworkSource = catalogueFrameworkSource(catalogue.framework);

    return catalogue.controls.map((control) => ({
      controlNumber: control.id,
      controlReference: controlReference(control),
      description: controlDescription(control),
      framework: catalogue.framework.name,
      frameworkSource,
      frameworkVersion,
      name: controlName(control, titles),
      sourceData: {
        catalogue: catalogue.catalogueData,
        control,
        sourceFile: catalogue.sourceFile,
      },
    }));
  });
}

async function findExistingControls(
  strapi: Core.Strapi,
): Promise<Map<string, ExistingControl>> {
  const controlService = strapi.documents("api::csrm-control.csrm-control");
  const existingControls = new Map<string, ExistingControl>();
  let start = 0;

  while (true) {
    const controls = (await controlService.findMany({
      fields: ["controlNumber"],
      limit: CONTROL_QUERY_PAGE_SIZE,
      sort: ["controlNumber:asc"],
      start,
    })) as ExistingControl[];

    for (const control of controls) {
      if (control.controlNumber) {
        existingControls.set(control.controlNumber, control);
      }
    }

    if (controls.length < CONTROL_QUERY_PAGE_SIZE) {
      return existingControls;
    }

    start += controls.length;
  }
}

/*
 * Phase 22 (22-08; D-04, D-06; ruling 8): the control seed is create-only. It creates each vendored control the store
 * does not hold and leaves every stored control exactly as stored, so an Admin's edit survives every start and a later
 * vendored correction reaches an existing control through the Admin's import. It writes no change row (record 2).
 */
async function seedCsrmControls(
  strapi: Core.Strapi,
  controlSeeds: ControlSeed[],
) {
  const controlService = strapi.documents("api::csrm-control.csrm-control");
  const existingControls = await findExistingControls(strapi);
  let created = 0;

  for (const controlSeed of controlSeeds) {
    if (existingControls.has(controlSeed.controlNumber)) continue;
    await controlService.create({ data: controlSeed });
    created += 1;
  }

  strapi.log.info(
    `IdamBox CSRM control seed complete: ${controlSeeds.length} controls (${created} created, ${controlSeeds.length - created} existing)`,
  );
}

const CSRM_USERS = {
  jane: {
    email: "jane.doe@idambox.com",
    username: "jane.doe",
    firstName: "Jane",
    lastName: "Doe",
    displayName: "Jane Doe",
    accountStatus: "active",
  },
  bob: {
    email: "bob.doe@idambox.com",
    username: "bob.doe",
    firstName: "Bob",
    lastName: "Doe",
    displayName: "Bob Doe",
    accountStatus: "active",
  },
} as const;

/** Initializes approved capabilities without controls, human users or workflow fixtures. */
export async function seedCapabilityCatalogue(
  strapi: Core.Strapi,
): Promise<Map<string, { documentId: string }>> {
  const applicationService = strapi.documents("api::application.application");
  const functionService = strapi.documents("api::function.function");
  const functionApiService = strapi.documents("api::function-api.function-api");
  const roleService = strapi.documents("api::role.role");
  const seededApplications = new Map<string, { documentId: string }>();
  for (const applicationSeed of [CSRM_APPLICATION, IAM_APPLICATION]) {
    const existingApplications = await applicationService.findMany({
      filters: {
        slug: {
          $eq: applicationSeed.slug,
        },
      },
      limit: 1,
    });

    const application =
      existingApplications[0] ??
      (await applicationService.create({
        data: applicationSeed,
      }));

    if (existingApplications.length > 0) {
      await applicationService.update({
        documentId: application.documentId,
        data: applicationSeed,
      });
    }
    seededApplications.set(applicationSeed.slug, application);
  }

  const seededFunctions = new Map<string, SeededFunction>();
  // Every FunctionAPI row a catalogued Function holds after this seed (BE2-08).
  const linkedFunctionApiDocumentIds = new Set<string>();

  const functionPartitions = [
    { slug: CSRM_APPLICATION_SLUG, functions: catalogue.functions.filter((entry) => entry.id !== IDENTITY_PROVISIONING_FUNCTION_ID) },
    { slug: IAM_APPLICATION_SLUG, functions: catalogue.functions.filter((entry) => entry.id === IDENTITY_PROVISIONING_FUNCTION_ID) },
  ];
  for (const partition of functionPartitions) {
    const application = seededApplications.get(partition.slug);
    if (!application) throw new Error("CATALOGUE_APPLICATION_NOT_SEEDED");
    for (const functionSeed of partition.functions) {
      const existingFunctions = await functionService.findMany({
        filters: {
          name: {
            $eq: functionSeed.name,
          },
          application: {
            documentId: {
              $eq: application.documentId,
            },
          },
          // An API-only Function stores no menuPath. `$eq: undefined` is cast to an
          // empty string that never matches the stored NULL, which re-created every
          // API-only Function on each seed, so it is matched as NULL instead.
          menuPath:
            functionSeed.menuPath === undefined
              ? { $null: true }
              : { $eq: functionSeed.menuPath },
        },
        populate: {
          functionApis: true,
        },
        limit: 1,
      });

      const platformFunction =
        existingFunctions[0] ??
        (await functionService.create({
          data: {
            name: functionSeed.name,
            description: functionSeed.description,
            menuPath: functionSeed.menuPath,
            application: application.documentId,
          },
        }));

      if (existingFunctions.length > 0) {
        await functionService.update({
          documentId: platformFunction.documentId,
          data: {
            description: functionSeed.description,
            menuPath: functionSeed.menuPath,
            application: application.documentId,
          },
        });
      }

      const existingFunctionApis =
        (platformFunction as SeededFunction).functionApis ?? [];
      const functionApiDocumentIds: string[] = [];

      for (const functionApiSeed of catalogue.functionApis.filter(
        (apiSeed) => apiSeed.functionId === functionSeed.id,
      )) {
        const existingFunctionApi = existingFunctionApis.find(
          (functionApi) =>
            functionApi.name === functionApiSeed.name &&
            functionApi.url === functionApiSeed.url,
        );

        const functionApi =
          existingFunctionApi ??
          (await functionApiService.create({
            data: {
              name: functionApiSeed.name,
              description: functionApiSeed.description,
              url: functionApiSeed.url,
            },
          }));

        if (existingFunctionApi) {
          await functionApiService.update({
            documentId: functionApi.documentId,
            data: {
              description: functionApiSeed.description,
              url: functionApiSeed.url,
            },
          });
        }

        functionApiDocumentIds.push(functionApi.documentId);
        linkedFunctionApiDocumentIds.add(functionApi.documentId);
      }

      await functionService.update({
        documentId: platformFunction.documentId,
        data: {
          functionApis: functionApiDocumentIds,
        },
      });

      seededFunctions.set(functionSeed.id, {
        documentId: platformFunction.documentId,
      });
    }
  }

  /*
   * BE2-08 (Phase 19 code review): a catalogued URL's FunctionAPI row that no Function holds any more is removed. Each
   * Function's list is reset to the catalogue above, so on a database seeded before Phase 19 the rows of the two moved
   * URLs (`GET:/api/v1/risks/export?format={format}` and `POST:/api/v1/reports/{reportKey}/export`) are left behind by
   * their old Functions while their new Functions get fresh rows; no row carrying a catalogued URL may stay orphaned.
   * Only rows with a catalogued URL that no Function references are touched, never another application's.
   */
  const cataloguedUrls = [...new Set(catalogue.functionApis.map((entry) => entry.url))];
  const cataloguedRows = await functionApiService.findMany({
    filters: { url: { $in: cataloguedUrls } },
    fields: ["documentId"],
    limit: Math.max(1_000, cataloguedUrls.length * 4),
  });
  for (const row of cataloguedRows) {
    if (linkedFunctionApiDocumentIds.has(row.documentId)) continue;
    const holders = await functionService.findMany({
      filters: { functionApis: { documentId: { $eq: row.documentId } } },
      fields: ["documentId"],
      limit: 1,
    });
    if (holders.length === 0) await functionApiService.delete({ documentId: row.documentId });
  }

  const seededRoles = new Map<string, { documentId: string }>();

  for (const roleSeed of catalogue.roles) {
    const functionDocumentIds = roleSeed.functionIds.map((functionId) => {
      const seededFunction = seededFunctions.get(functionId);

      if (!seededFunction) {
        throw new Error(
          `Function ${functionId} referenced by role ${roleSeed.name} was not found in the CSRM catalogue.`,
        );
      }

      return seededFunction.documentId;
    });

    // Records 1 and 2: the catalogue names each Role's owner and birthright. An older catalogue without them falls
    // back to the seed's own Function partition, and to no birthright.
    const ownership = roleSeed as { application?: string; birthright?: boolean };
    const ownerSlug = ownership.application
      ?? (roleSeed.functionIds.includes(IDENTITY_PROVISIONING_FUNCTION_ID) ? IAM_APPLICATION_SLUG : CSRM_APPLICATION_SLUG);
    const owner = seededApplications.get(ownerSlug);
    if (!owner) throw new Error("CATALOGUE_APPLICATION_NOT_SEEDED");
    const birthright = ownership.birthright ?? false;

    const existingRoles = await roleService.findMany({
      filters: {
        name: {
          $eq: roleSeed.name,
        },
      },
      populate: { application: true },
      limit: 1,
    } as never) as Array<{ documentId: string; birthright?: boolean | null; application?: { documentId: string } | null }>;

    const role =
      existingRoles[0] ??
      (await roleService.create({
        data: {
          name: roleSeed.name,
          description: roleSeed.description,
          functions: functionDocumentIds,
          application: owner.documentId,
          birthright,
        } as never,
      }));

    if (existingRoles.length > 0) {
      // The ownership migration owns every existing Role before seeds run; the seed never reassigns one.
      if (existingRoles[0].application?.documentId !== owner.documentId) throw new Error("CATALOGUE_ROLE_APPLICATION_CONFLICT");
      await roleService.update({
        documentId: role.documentId,
        data: {
          description: roleSeed.description,
          functions: functionDocumentIds,
        },
      });
      if (existingRoles[0].birthright !== birthright) {
        try {
          await roleService.update({ documentId: role.documentId, data: { birthright } as never });
        } catch {
          throw new Error("CATALOGUE_ROLE_BIRTHRIGHT_CONFLICT");
        }
      }
    }

    seededRoles.set(roleSeed.id, role);
  }

  return seededRoles;
}

export async function seedCsrmData(strapi: Core.Strapi) {
  if (process.env.IDAMBOX_SEED_CSRM !== "true") {
    return;
  }

  const controlLibrary = await readControlLibrary(strapi.dirs.app.root);
  const controlSeeds = createControlSeeds(
    controlLibrary.catalogues,
    controlLibrary.titles,
  );
  const userService = strapi.documents("api::idambox-user.idambox-user");
  const informationSystemService = strapi.documents("api::csrm-information-system.csrm-information-system");
  const informationAssetService = strapi.documents("api::csrm-information-asset.csrm-information-asset");

  await seedCsrmControls(strapi, controlSeeds);

  const seededRoles = await seedCapabilityCatalogue(strapi);

  const securityAnalystRole = seededRoles.get("role.security_analyst");

  if (!securityAnalystRole) {
    throw new Error(
      `${CSRM_SECURITY_ANALYST_ROLE_NAME} role was not found in the CSRM catalogue.`,
    );
  }

  const existingJaneUsers = await userService.findMany({
    populate: { identitySource: { fields: ["documentId"] } },
    // A source may move both email and username; the imported fixture subject
    // still identifies that same person without writing any source-owned data.
    filters: { $or: [
      { email: { $eq: CSRM_USERS.jane.email } }, { username: { $eq: CSRM_USERS.jane.username } },
      { externalSubject: { $eq: DEVELOPMENT_FIXTURE_SUBJECTS[CSRM_USERS.jane.email] } },
    ] },
    limit: 2,
  });
  if (existingJaneUsers.length > 1) throw new Error("CSRM_FIXTURE_IDENTITY_CONFLICT");

  if (existingJaneUsers.length === 0) {
    await userService.create({
      data: {
        ...CSRM_USERS.jane,
        ...developmentFixtureSubject(CSRM_USERS.jane.email),
        protected: false,
        grantsGeneration: 0,
        roles: [],
      },
    });
  } else if (!existingJaneUsers[0].identitySource) {
    await userService.update({
      documentId: existingJaneUsers[0].documentId,
      data: {
        ...CSRM_USERS.jane,
        ...developmentFixtureSubject(CSRM_USERS.jane.email),
        roles: [],
      },
    });
  }

  const existingBobUsers = await userService.findMany({
    populate: { identitySource: { fields: ["documentId"] } },
    filters: { $or: [
      { email: { $eq: CSRM_USERS.bob.email } }, { username: { $eq: CSRM_USERS.bob.username } },
      { externalSubject: { $eq: DEVELOPMENT_FIXTURE_SUBJECTS[CSRM_USERS.bob.email] } },
    ] },
    limit: 2,
  });
  if (existingBobUsers.length > 1) throw new Error("CSRM_FIXTURE_IDENTITY_CONFLICT");

  if (existingBobUsers.length === 0) {
    await userService.create({
      data: {
        ...CSRM_USERS.bob,
        ...developmentFixtureSubject(CSRM_USERS.bob.email),
        protected: false,
        grantsGeneration: 0,
        roles: [securityAnalystRole.documentId],
      },
    });
  } else if (!existingBobUsers[0].identitySource) {
    await userService.update({
      documentId: existingBobUsers[0].documentId,
      data: {
        roles: [securityAnalystRole.documentId],
        ...CSRM_USERS.bob,
        ...developmentFixtureSubject(CSRM_USERS.bob.email),
      },
    });
  }

  const existingSystems = await informationSystemService.findMany({
    filters: { name: { $eq: "Customer portal" } },
    limit: 1,
  });
  if (existingSystems.length === 0) {
    await informationSystemService.create({
      data: {
        name: "Customer portal",
        description: "Development fixture for authorised Requestor workflow verification.",
        environment: "Production",
        lifecycleState: "Existing",
      },
    });
  }

  const existingAssets = await informationAssetService.findMany({
    filters: { name: { $eq: "Customer records" } },
    limit: 1,
  });
  if (existingAssets.length === 0) {
    await informationAssetService.create({
      data: {
        name: "Customer records",
        description: "Development fixture for authorised Requestor workflow verification.",
        dataClassification: "Restricted",
        containsPersonalData: true,
      },
    });
  }

  strapi.log.info(
    `IdamBox CSRM sample data seed complete: ${CSRM_USERS.jane.displayName} (Requestor), ${CSRM_USERS.bob.displayName} (${CSRM_SECURITY_ANALYST_ROLE_NAME}), the Customer portal information system and the Customer records information asset`,
  );
}
