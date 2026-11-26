export type ExamEnvironment = Readonly<Record<string, string | undefined>>;
export type ExamConfig = Readonly<{ ttlHours: number; publicUrl: string | null }>;

/** Invalid lifetime settings stop registration without echoing configuration values. */
export function readExamConfig(environment: ExamEnvironment = process.env): ExamConfig {
  const raw = environment.LMS_EXAM_LINK_TTL_HOURS;
  if (raw !== undefined && (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) > 168)) {
    throw new Error("LMS_EXAM_LINK_TTL_HOURS must be an integer from 1 to 168.");
  }
  let publicUrl: string | null = null;
  const origin = environment.LMS_PUBLIC_URL;
  if (origin) {
    try {
      const url = new URL(origin);
      if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password
        && url.pathname === "/" && !url.search && !url.hash && origin === url.origin) publicUrl = url.origin;
    } catch { /* A send fails closed when the public origin is unavailable. */ }
  }
  return Object.freeze({ ttlHours: raw === undefined ? 48 : Number(raw), publicUrl });
}

export function redeemedWindowExpiresAt(originalExpiresAt: Date, now: Date, durationSeconds?: number | null): Date {
  const window = durationSeconds == null ? 3 * 60 * 60 * 1000 : (durationSeconds + 600) * 1000;
  if (!Number.isFinite(window) || window <= 0 || !Number.isFinite(originalExpiresAt.getTime()) || !Number.isFinite(now.getTime())) {
    throw new Error("LMS_EXAM_WINDOW_INVALID");
  }
  return new Date(Math.min(originalExpiresAt.getTime() + window, now.getTime() + window));
}

export const EXAM_PUBLIC_URL_WARNING = "LMS_PUBLIC_URL is not a valid public origin (an absolute http or https origin with no path, query, fragment or trailing slash); exam-link sends are unavailable until it is corrected.";

/** Names the setting only, never its value (exam-link record). */
export function examPublicUrlWarning(environment: ExamEnvironment = process.env): string | null {
  const origin = environment.LMS_PUBLIC_URL;
  if (!origin) return null;
  return readExamConfig({ LMS_PUBLIC_URL: origin }).publicUrl === null ? EXAM_PUBLIC_URL_WARNING : null;
}
