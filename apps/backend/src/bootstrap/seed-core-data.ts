import type { Core } from "@strapi/strapi";

import { APPLICATION_SLUGS } from "../platform/application-slugs";

type ApplicationSeed = {
  name: string;
  slug?: string;
  description: string;
};

const applications: ApplicationSeed[] = [
  {
    name: "IdamBox IAM",
    slug: APPLICATION_SLUGS.IAM,
    description: "Identity and access management module.",
  },
  {
    name: "IdamBox Compliance",
    description: "Compliance management module.",
  },
  {
    name: "IdamBox Automation",
    description: "Automation workflow module.",
  },
  {
    name: "IdamBox Crypto Manager",
    description: "Cryptographic asset management module.",
  },
  {
    name: "IdamBox LMS",
    slug: APPLICATION_SLUGS.LMS,
    description: "Learning management module.",
  },
  {
    name: "IdamBox CSRM",
    slug: APPLICATION_SLUGS.CSRM,
    description:
      "Cybersecurity Risk Manager module for automating cybersecurity risk management processes.",
  },
];

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export async function seedCoreData(strapi: Core.Strapi) {
  if (process.env.IDAMBOX_SEED_CORE !== "true") {
    return;
  }

  const applicationService = strapi.documents("api::application.application");

  for (const appSeed of applications) {
    const slug = appSeed.slug ?? slugify(appSeed.name);

    const existingApplications = await applicationService.findMany({
      filters: {
        slug: {
          $eq: slug,
        },
      },
      limit: 1,
    });

    const application =
      existingApplications[0] ??
      (await applicationService.create({
        data: {
          name: appSeed.name,
          slug,
          description: appSeed.description,
          applicationStatus: "active",
        },
      }));
  }

  strapi.log.info(`IdamBox core sample data seed complete: ${applications.length} Applications (${applications.map((app) => app.name).join(", ")})`);
}
