/** Existing family released-result rounding, including numeric database decimal strings. */
export const roundedResultScore = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.round(value) : typeof value === "string" && value !== "" && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null;
