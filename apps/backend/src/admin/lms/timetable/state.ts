/* Pure helpers for the LMS timetable admin pages (lms-phase-19-timetable-attendance item 8, decision 2 option A). */
export const GENERATE = "admin::lms.sessions.generate";
export const CHANGE = "admin::lms.sessions.change";
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const isDocumentId = (value: string) => /^[a-z0-9]{24}$/.test(value.trim());
export type PlanDate = { day: string; startsAt: string; endsAt: string; existing: boolean };
export type Plan = { classId: string; className: string; dates: PlanDate[]; created: number };
const centre = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
/** Centre time, never the admin's device time. */
export const centreText = (at: string) => centre.format(new Date(at));
/** A `datetime-local` value read as centre wall-clock time, sent as an instant. */
export function centreInstant(local: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!match) return null;
  const naive = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]));
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const offset = (at: number) => {
    const p = Object.fromEntries(parts.formatToParts(new Date(at)).filter(x => x.type !== "literal").map(x => [x.type, Number(x.value)]));
    return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(at / 60000) * 60000) / 60000;
  };
  let guess = naive - offset(naive) * 60000;
  guess = naive - offset(guess) * 60000;
  return new Date(guess).toISOString();
}
export function failureText(error: unknown): string {
  const response = (error as { response?: { data?: { error?: { message?: unknown } } } })?.response;
  const message = response?.data?.error?.message;
  return typeof message === "string" && message.trim() ? message : "The request did not complete. Check your connection and try again.";
}
