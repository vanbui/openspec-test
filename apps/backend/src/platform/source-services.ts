/** Which IdamBox Users are the service accounts of registered identity sources, never people. */
type SourceReader = { documents(uid: string): { findMany(params: unknown): Promise<unknown[]> } };
type BoundSource = { serviceUser?: { documentId: string } | null };
const SOURCE = "api::identity-source.identity-source";

/** Persisted binding defines service status even when the source or its grants are invalid. */
export async function isRegisteredSourceServiceUser(strapi: SourceReader, documentId: string): Promise<boolean> {
  const sources = await strapi.documents(SOURCE).findMany({ filters: { serviceUser: { documentId: { $eq: documentId } } }, limit: 1 });
  return sources.length > 0;
}

export async function registeredSourceServiceUserDocumentIds(strapi: SourceReader): Promise<string[]> {
  const ids = new Set<string>();
  // Explicit pages avoid a default result limit silently admitting services to people selectors.
  const limit = 500;
  for (let start = 0; ; start += limit) {
    const sources = await strapi.documents(SOURCE).findMany({ fields: ["documentId"], populate: { serviceUser: { fields: ["documentId"] } }, sort: "documentId:asc", start, limit }) as BoundSource[];
    for (const source of sources) if (source.serviceUser?.documentId) ids.add(source.serviceUser.documentId);
    if (sources.length < limit) return [...ids];
  }
}
