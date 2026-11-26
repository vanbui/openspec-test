// Mirrors @strapi/admin 5.51 dist/admin/admin/src/utils/getFetchClient.mjs lines 129-136 and 220-223:
// `new FetchError(result.error.message, { data: result })`, then `fetchError.status = response.status`.
export function fetchError(status: number, message?: string) {
  const data = { data: null, error: { status, name: "Error", message: message ?? "" } };
  return Object.assign(new Error(message ?? "Server Error"), { name: "FetchError", status, response: { data } });
}
