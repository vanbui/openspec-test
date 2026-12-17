/** A development runtime names itself twice, so one setting left over in a deployment never turns it into one. */
export function isDevelopmentRuntime(env: { NODE_ENV?: string; CSRM_ENVIRONMENT?: string } = process.env): boolean {
  return env.NODE_ENV === "development" && env.CSRM_ENVIRONMENT === "development";
}
