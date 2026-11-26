import { isUtcDate, utcDateToInstant } from "../insights/utc-date";
import { PERIODIC_REMINDER_KINDS, type PeriodicReminderKind } from "../reminders/reminder-rules";

/*
 * The minimal reminder email (Phase 20 D-28; X-66; 20-UI-SPEC §14; ISO/IEC 27001:2022 A.5.14, data minimisation).
 *
 * Plain text in the product's voice, worded by the server at send time: the subject `CSRM: {what} - {record
 * number}`; what is due and when; the record by its number only; one link that opens it after sign-in, on its own
 * line; and the footer. Email leaves CSRM's access control, so the input type is closed: it has no field for a
 * title, statement, rating, person's name or Requestor text, and the builder copies only the fields it uses, so an
 * extra property never reaches the output. Lines wrap at 78 characters; the link is never wrapped, and a calendar
 * date is never split across lines. The sender passes `{ to, subject, text, html: "" }` to the shared mailer.
 */

export type ReminderEmailInput = Readonly<{
  kind: PeriodicReminderKind;
  /** The record's number (for example `RSK-2026-001`), never its title. */
  recordNumber: string;
  /** The `YYYY-MM-DD` date the reminder is about. */
  date: string;
  /** Whole days a decision has waited (`decision-waiting`). */
  days?: number;
  /** The decision review's stage (`decision-review-due`). */
  stage?: "lead" | "due" | "overdue";
  /** The recipient's relation to the risk (`treatment-overdue-escalated`). */
  relation?: "risk-owner" | "security-analyst";
  /** The absolute link to the record (reminderLink). */
  link: string;
}>;

export type ReminderEmail = Readonly<{ subject: string; text: string }>;

const LINE_WIDTH = 78;
const RECORD_NUMBER = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const MAX_LINK_LENGTH = 2048;
/** Joins a calendar date's words while wrapping, so a date never breaks across lines. */
const KEEP = "\u0000";

const OPEN_LINE = "Open it in CSRM (you’ll be asked to sign in):";
const FOOTER: readonly (readonly string[])[] = Object.freeze([
  Object.freeze(["You’re receiving this because of your part on this record in CSRM. Reminders stop when the work is done or its date changes."]),
  Object.freeze([
    "This message doesn’t include risk details, because email leaves CSRM’s access control. Please don’t reply to it.",
    "IdamBox Cyber Risk Manager (CSRM)",
  ]),
]);

const dateFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A calendar date as X-3 shows it (`12 Mar 2027`), with no zone. */
export function formatEmailDate(date: string): string {
  if (!isUtcDate(date)) throw new RangeError("date must be a YYYY-MM-DD UTC calendar date.");
  return dateFormat.format(utcDateToInstant(date));
}

/** The link to a path in the web, from CSRM_WEB_PUBLIC_ORIGIN: each path segment is percent-encoded. */
export function reminderLink(webOrigin: string, path: string): string {
  let origin: URL;
  try {
    origin = new URL(webOrigin);
  } catch {
    throw new RangeError("webOrigin must be an http or https origin.");
  }
  if ((origin.protocol !== "https:" && origin.protocol !== "http:") || origin.origin !== webOrigin) {
    throw new RangeError("webOrigin must be an http or https origin.");
  }
  if (typeof path !== "string" || !path.startsWith("/")) throw new RangeError("path must start with '/'.");
  return `${webOrigin}${path.split("/").map((segment) => encodeURIComponent(segment)).join("/")}`;
}

function requireLink(link: unknown): string {
  if (typeof link !== "string" || link.length > MAX_LINK_LENGTH || /[\s\x00-\x1f\x7f]/.test(link)) throw new TypeError("link must be one absolute URL.");
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    throw new TypeError("link must be one absolute URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new TypeError("link must be an http or https URL.");
  return link;
}

function wrap(line: string): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of line.split(" ")) {
    if (current === "") current = word;
    else if ([...current].length + 1 + [...word].length <= LINE_WIDTH) current = `${current} ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== "") lines.push(current);
  return lines.map((wrapped) => wrapped.split(KEEP).join(" "));
}

function paragraph(lines: readonly string[]): string {
  return lines.flatMap((line) => wrap(line)).join("\n");
}

/** Line 1, the subject's "what" and the record line, from the copied facts only. */
function wording(kind: PeriodicReminderKind, number: string, date: string, facts: Readonly<{ days?: number; stage?: string; relation?: string }>) {
  const shown = formatEmailDate(date);
  const kept = shown.split(" ").join(KEEP);
  switch (kind) {
    case "treatment-due-soon":
      return { subject: `CSRM: treatment due ${shown} - ${number}`, line1: `A treatment you own in CSRM is due on ${kept}.`, record: `Risk: ${number}` };
    case "treatment-overdue":
      return { subject: `CSRM: treatment overdue - ${number}`, line1: `A treatment you own in CSRM was due on ${kept} and isn’t complete.`, record: `Risk: ${number}` };
    case "treatment-overdue-escalated": {
      if (facts.relation !== "risk-owner" && facts.relation !== "security-analyst") throw new TypeError("relation is required for treatment-overdue-escalated.");
      const part = facts.relation === "risk-owner" ? "own" : "look after as Security Analyst";
      return { subject: `CSRM: overdue treatment on a risk - ${number}`, line1: `A treatment on a risk you ${part} was due on ${kept} and isn’t complete.`, record: `Risk: ${number}` };
    }
    case "decision-waiting": {
      if (!Number.isSafeInteger(facts.days) || (facts.days as number) < 1) throw new TypeError("days is required for decision-waiting.");
      return { subject: `CSRM: decision waiting - ${number}`, line1: `A decision in CSRM has waited for you for ${facts.days} days.`, record: `Risk assessment: ${number}` };
    }
    case "decision-review-due": {
      if (facts.stage !== "lead" && facts.stage !== "due" && facts.stage !== "overdue") throw new TypeError("stage is required for decision-review-due.");
      const tense = facts.stage === "overdue" ? "was" : "is";
      return { subject: `CSRM: acceptance review due ${shown} - ${number}`, line1: `An accepted risk ${tense} due for your review on ${kept}.`, record: `Risk: ${number}` };
    }
    case "assessment-review-due":
      return { subject: `CSRM: risk assessment review due ${shown} - ${number}`, line1: `A risk assessment assigned to you is due for review on ${kept}.`, record: `Risk assessment: ${number}` };
    default:
      throw new TypeError("kind must be a periodic reminder kind.");
  }
}

/** The subject and plain-text body of one reminder email, from ReminderEmailInput's fields alone. */
export function buildReminderEmail(input: ReminderEmailInput): ReminderEmail {
  const kind = input.kind;
  const recordNumber = input.recordNumber;
  const date = input.date;
  const days = input.days;
  const stage = input.stage;
  const relation = input.relation;
  const link = input.link;
  if (!(PERIODIC_REMINDER_KINDS as readonly string[]).includes(kind)) throw new TypeError("kind must be a periodic reminder kind.");
  if (typeof recordNumber !== "string" || !RECORD_NUMBER.test(recordNumber)) throw new TypeError("recordNumber must be a record number.");
  const safeLink = requireLink(link);
  const words = wording(kind, recordNumber, date, { days, stage, relation });
  const text = [
    paragraph([words.line1]),
    paragraph([words.record]),
    [OPEN_LINE, safeLink].join("\n"),
    ...FOOTER.map((lines) => paragraph(lines)),
  ].join("\n\n");
  return Object.freeze({ subject: words.subject, text });
}
