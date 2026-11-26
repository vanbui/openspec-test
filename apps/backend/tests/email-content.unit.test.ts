import assert from "node:assert/strict";
import test from "node:test";

import { buildReminderEmail, formatEmailDate, reminderLink, type ReminderEmailInput } from "../src/csrm/email/email-content";

/*
 * 20-02 Task 3 (D-28; X-66; 20-UI-SPEC §14; ISO/IEC 27001:2022 A.5.14): the minimal reminder email. Plain text, the
 * record by its number only, a calendar date, one link on its own line and the footer; never a title, statement,
 * rating, person's name or Requestor text. Lines wrap at 78 characters; the link is never wrapped.
 */

const LINK = "https://csrm.example.test/app/my-risks/k3c9d2m7p1q8r4s6t0v5w2x9";
const FOOTER = [
  "You’re receiving this because of your part on this record in CSRM. Reminders",
  "stop when the work is done or its date changes.",
  "",
  "This message doesn’t include risk details, because email leaves CSRM’s access",
  "control. Please don’t reply to it.",
  "IdamBox Cyber Risk Manager (CSRM)",
].join("\n");
const FOOTER_WORDS = "You’re receiving this because of your part on this record in CSRM. Reminders stop when the work is done or its date changes. This message doesn’t include risk details, because email leaves CSRM’s access control. Please don’t reply to it. IdamBox Cyber Risk Manager (CSRM)";

function body(line1: string[], recordLine: string, link = LINK): string {
  return [line1.join("\n"), recordLine, `Open it in CSRM (you’ll be asked to sign in):\n${link}`, FOOTER].join("\n\n");
}

test("dates read as X-3's calendar date, in en-AU, with no zone", () => {
  assert.equal(formatEmailDate("2027-03-12"), "12 Mar 2027");
  assert.equal(formatEmailDate("2027-03-05"), "5 Mar 2027");
  assert.equal(formatEmailDate("2026-09-27"), "27 Sept 2026");
  assert.throws(() => formatEmailDate("2027-3-12"), RangeError);
});

test("the link joins the web origin and an encoded path", () => {
  assert.equal(reminderLink("https://csrm.example.test", "/app/my-risks/abc123"), "https://csrm.example.test/app/my-risks/abc123");
  assert.equal(reminderLink("http://localhost:3000", "/app/review/a b"), "http://localhost:3000/app/review/a%20b");
  assert.equal(reminderLink("https://csrm.example.test", "/app/x/%2F?q#f"), "https://csrm.example.test/app/x/%252F%3Fq%23f");
  assert.throws(() => reminderLink("https://csrm.example.test/", "/app"), RangeError);
  assert.throws(() => reminderLink("https://csrm.example.test", "app"), RangeError);
  assert.throws(() => reminderLink("javascript:alert(1)", "/app"), RangeError);
});

test("treatment-due-soon: §14's subject, line 1, record line and the footer verbatim", () => {
  const email = buildReminderEmail({ kind: "treatment-due-soon", recordNumber: "RSK-2026-001", date: "2027-03-12", link: LINK });
  assert.equal(email.subject, "CSRM: treatment due 12 Mar 2027 - RSK-2026-001");
  assert.equal(email.text.split("\n")[0], "A treatment you own in CSRM is due on 12 Mar 2027.");
  assert.equal(email.text, body(["A treatment you own in CSRM is due on 12 Mar 2027."], "Risk: RSK-2026-001"));
  assert.ok(email.text.endsWith(FOOTER));
  assert.ok(email.text.split(/\s+/).join(" ").endsWith(FOOTER_WORDS));
});

test("snapshots: every periodic kind", () => {
  const cases: Array<[ReminderEmailInput, string, string]> = [
    [
      { kind: "treatment-overdue", recordNumber: "RSK-2026-001", date: "2027-03-12", link: LINK },
      "CSRM: treatment overdue - RSK-2026-001",
      body(["A treatment you own in CSRM was due on 12 Mar 2027 and isn’t complete."], "Risk: RSK-2026-001"),
    ],
    [
      { kind: "treatment-overdue-escalated", recordNumber: "RSK-2026-001", date: "2027-03-12", relation: "risk-owner", link: LINK },
      "CSRM: overdue treatment on a risk - RSK-2026-001",
      body(["A treatment on a risk you own was due on 12 Mar 2027 and isn’t complete."], "Risk: RSK-2026-001"),
    ],
    [
      { kind: "treatment-overdue-escalated", recordNumber: "RSK-2026-001", date: "2027-03-12", relation: "security-analyst", link: LINK },
      "CSRM: overdue treatment on a risk - RSK-2026-001",
      body(["A treatment on a risk you look after as Security Analyst was due on", "12 Mar 2027 and isn’t complete."], "Risk: RSK-2026-001"),
    ],
    [
      { kind: "decision-waiting", recordNumber: "RA-2026-014", date: "2027-03-12", days: 15, link: LINK },
      "CSRM: decision waiting - RA-2026-014",
      body(["A decision in CSRM has waited for you for 15 days."], "Risk assessment: RA-2026-014"),
    ],
    [
      { kind: "decision-review-due", recordNumber: "RSK-2026-002", date: "2027-03-12", stage: "lead", link: LINK },
      "CSRM: acceptance review due 12 Mar 2027 - RSK-2026-002",
      body(["An accepted risk is due for your review on 12 Mar 2027."], "Risk: RSK-2026-002"),
    ],
    [
      { kind: "decision-review-due", recordNumber: "RSK-2026-002", date: "2027-03-12", stage: "due", link: LINK },
      "CSRM: acceptance review due 12 Mar 2027 - RSK-2026-002",
      body(["An accepted risk is due for your review on 12 Mar 2027."], "Risk: RSK-2026-002"),
    ],
    [
      { kind: "decision-review-due", recordNumber: "RSK-2026-002", date: "2027-03-12", stage: "overdue", link: LINK },
      "CSRM: acceptance review due 12 Mar 2027 - RSK-2026-002",
      body(["An accepted risk was due for your review on 12 Mar 2027."], "Risk: RSK-2026-002"),
    ],
    [
      { kind: "assessment-review-due", recordNumber: "RA-2026-014", date: "2027-03-12", link: LINK },
      "CSRM: risk assessment review due 12 Mar 2027 - RA-2026-014",
      body(["A risk assessment assigned to you is due for review on 12 Mar 2027."], "Risk assessment: RA-2026-014"),
    ],
  ];
  for (const [input, subject, text] of cases) {
    const email = buildReminderEmail(input);
    assert.equal(email.subject, subject, input.kind);
    assert.equal(email.text, text, `${input.kind} ${input.relation ?? input.stage ?? ""}`);
  }
});

test("the escalation reads by relation, which it requires", () => {
  const base = { kind: "treatment-overdue-escalated", recordNumber: "RSK-2026-001", date: "2027-03-12", link: LINK } as const;
  assert.match(buildReminderEmail({ ...base, relation: "risk-owner" }).text, /a risk you own was due/);
  assert.match(buildReminderEmail({ ...base, relation: "security-analyst" }).text, /you look after as Security Analyst/);
  assert.throws(() => buildReminderEmail(base), TypeError);
});

test("each kind's required facts are required, and the record is a number only", () => {
  assert.throws(() => buildReminderEmail({ kind: "decision-waiting", recordNumber: "RA-2026-014", date: "2027-03-12", link: LINK }), TypeError);
  assert.throws(() => buildReminderEmail({ kind: "decision-waiting", recordNumber: "RA-2026-014", date: "2027-03-12", days: 0, link: LINK }), TypeError);
  assert.throws(() => buildReminderEmail({ kind: "decision-review-due", recordNumber: "RSK-2026-002", date: "2027-03-12", link: LINK }), TypeError);
  assert.throws(() => buildReminderEmail({ kind: "treatment-due-soon", recordNumber: "Payroll outage", date: "2027-03-12", link: LINK }), TypeError);
  assert.throws(() => buildReminderEmail({ kind: "treatment-due-soon", recordNumber: "RSK-2026-001", date: "2027-3-12", link: LINK }), RangeError);
  assert.throws(() => buildReminderEmail({ kind: "treatment-due-soon", recordNumber: "RSK-2026-001", date: "2027-03-12", link: "not a link" }), TypeError);
  assert.throws(() => buildReminderEmail({ kind: "treatment-due-soon", recordNumber: "RSK-2026-001", date: "2027-03-12", link: `${LINK}\nBcc: x@example.test` }), TypeError);
  assert.throws(() => buildReminderEmail({ kind: "nope", recordNumber: "RSK-2026-001", date: "2027-03-12", link: LINK } as unknown as ReminderEmailInput), TypeError);
});

test("minimisation: extra properties never reach the output (T-20-03)", () => {
  const secrets = {
    title: "Payroll database exposed to the internet",
    riskStatement: "Attackers could exfiltrate salary records",
    residualRating: "Critical",
    displayName: "Morgan Lee",
    description: "Requestor text about the vendor contract",
  };
  const kinds: ReminderEmailInput[] = [
    { kind: "treatment-due-soon", recordNumber: "RSK-2026-001", date: "2027-03-12", link: LINK },
    { kind: "treatment-overdue-escalated", recordNumber: "RSK-2026-001", date: "2027-03-12", relation: "security-analyst", link: LINK },
    { kind: "decision-waiting", recordNumber: "RA-2026-014", date: "2027-03-12", days: 9, link: LINK },
    { kind: "decision-review-due", recordNumber: "RSK-2026-002", date: "2027-03-12", stage: "overdue", link: LINK },
  ];
  for (const input of kinds) {
    const email = buildReminderEmail({ ...input, ...secrets } as unknown as ReminderEmailInput);
    const output = `${email.subject}\n${email.text}`;
    for (const value of Object.values(secrets)) assert.ok(!output.includes(value), `${input.kind}: ${value}`);
    assert.deepEqual(Object.keys(email).sort(), ["subject", "text"]);
  }
});

test("every non-link line is at most 78 characters, and a 120-character link stays on one line", () => {
  const link = `https://csrm.example.test/app/my-risks/${"a".repeat(120 - "https://csrm.example.test/app/my-risks/".length)}`;
  assert.equal(link.length, 120);
  const inputs: ReminderEmailInput[] = [
    { kind: "treatment-overdue-escalated", recordNumber: "RSK-2026-001", date: "2027-09-28", relation: "security-analyst", link },
    { kind: "assessment-review-due", recordNumber: "RA-2026-014", date: "2027-12-31", link },
    { kind: "decision-waiting", recordNumber: "RA-2026-014", date: "2027-12-31", days: 365, link },
  ];
  for (const input of inputs) {
    const lines = buildReminderEmail(input).text.split("\n");
    assert.ok(lines.includes(link), input.kind);
    for (const line of lines) if (line !== link) assert.ok([...line].length <= 78, `${input.kind}: ${line}`);
  }
});
