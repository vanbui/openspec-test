import { withSeedAttendance } from "../lms/model/attendance-recorder";
import { withSeedClassMemberships } from "../lms/enrolment/membership";
import type { Core } from "@strapi/strapi";
import { buildLmsUatGuidePdf, storeLmsPdf } from "./seed-lms-uat-class-content";
import { recordConsent } from "../lms/family/consents";
import { LMS_LEARNER_CONSENT_UID } from "../lms/model/family";
import { createPendingEnrolment } from "../lms/enrolment/pending";
import { createFamilyEnrolment } from "../lms/enrolment/family";
import { withTrustedSessionChange } from "../lms/model/timetable";
import { weeklyDates } from "../lms/timetable/writes";
import { centreDay } from "../lms/timetable/centre-time";

/*
 * The v2.0 product-gap UAT world (IDAMBOX_SEED_LMS_UAT=true, through seedLmsUatScenario): one tutoring term with six
 * classes, fictional background learners who cannot sign in, announcements, PDF materials, recordings, writing
 * homework in every seedable state, online tests with attempts over several weeks, and pending enrolments.
 *
 * Every record is found by a stable key before it is created (titles start with "UAT2:", people by their
 * example.test email), so a second boot creates nothing. Dates are relative to the first boot, and records keep the
 * dates they were created with. Everything goes through the Document Service, so the LMS domain rules apply:
 * published marks, AI suggestions, resets, approved or rejected enrolments, exam tokens and dated practice answers
 * are server-owned and are created through the product instead (see the UAT JOURNEYS.md).
 */

export const UAT2_PREFIX = "UAT2:";
export const UAT2_EMAIL_DOMAIN = "example.test";

const USER = "api::idambox-user.idambox-user";
const ROLE = "api::role.role";
const LEVEL = "api::lms-level.lms-level";
const SUBJECT = "api::lms-subject.lms-subject";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const PERIOD = "api::lms-academic-period.lms-academic-period";
const CAMPUS = "api::lms-campus.lms-campus";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const ANNOUNCEMENT = "api::lms-announcement.lms-announcement";
const MATERIAL = "api::lms-material.lms-material";
const RECORDING = "api::lms-class-recording.lms-class-recording";
const CRITERION = "api::lms-criterion.lms-criterion";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
const ANSWER = "api::lms-online-test-answer.lms-online-test-answer";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";
const SESSION = "api::lms-session.lms-session";
const ATTENDANCE = "api::lms-attendance.lms-attendance";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";

type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Query = { findOne: (input: Record<string, unknown>) => Promise<Row | null>; findMany: (input: Record<string, unknown>) => Promise<Row[]> };
type Docs = { create: (input: { data: Record<string, unknown> }) => Promise<Row> };

const DAY = 86_400_000;
const FIRST_NAMES = ["Ava", "Noah", "Mia", "Leo", "Isla", "Oliver", "Zara", "Ethan", "Chloe", "Arjun", "Ruby", "Kai", "Amelia", "Hamish",
  "Sienna", "Mateo", "Grace", "Jasper", "Layla", "Theo", "Matilda", "Felix", "Anika", "Hugo", "Willow", "Omar", "Elsie", "Ravi",
  "Poppy", "Finn", "Hana", "Lachlan"] as const;
const LAST_NAMES = ["Nguyen", "Smith", "Patel", "Wilson", "Chen", "Brown", "Kaur", "Taylor", "Murphy", "Ali", "Kelly", "Tran",
  "Martin", "Singh", "Walker", "Lee", "Harris", "Rossi", "Clarke", "Wong", "Young", "Sharma", "King", "Doyle", "Hughes", "Park",
  "Evans", "Ahmed", "Scott", "Russo", "Baker", "Kim"] as const;

/** Background learner i: a fictional name, unique for i in 0..63. */
export function uat2LearnerName(index: number): { firstName: string; lastName: string; email: string; username: string } {
  const firstName = FIRST_NAMES[index % FIRST_NAMES.length]!;
  const lastName = LAST_NAMES[(index * 7 + Math.floor(index / FIRST_NAMES.length) * 3) % LAST_NAMES.length]!;
  const handle = `uat2.${firstName}.${lastName}`.toLowerCase();
  return { firstName, lastName, email: `${handle}@${UAT2_EMAIL_DOMAIN}`, username: handle };
}

/** "Tuesday 4:30–5:30 pm" or "Saturday 9:00–10:00 am": ISO weekday, 24-hour start and minutes (lms-phase-19 seeds). */
export function uat2Schedule(day: string): { weekday: number; startTime: string; durationMinutes: number } {
  const match = /^(\w+) (\d{1,2}):(\d{2})–(\d{1,2}):(\d{2}) (am|pm)$/.exec(day);
  const weekday = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].indexOf(match?.[1] ?? "") + 1;
  if (!match || weekday < 1) throw new Error("LMS_UAT2_SCHEDULE_INVALID");
  const pm = match[6] === "pm";
  const to24 = (hour: number) => pm && hour < 12 ? hour + 12 : !pm && hour === 12 ? 0 : hour;
  const start = to24(Number(match[2])) * 60 + Number(match[3]), end = to24(Number(match[4])) * 60 + Number(match[5]);
  return { weekday, startTime: `${String(Math.floor(start / 60)).padStart(2, "0")}:${match[3]}`, durationMinutes: end - start };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

export const UAT2_BACKGROUND_TUTORS = Object.freeze([
  { key: "priya", firstName: "Priya", lastName: "Raman" },
  { key: "daniel", firstName: "Daniel", lastName: "Okafor" },
] as const);

type ClassKey = "c1" | "c2" | "c3" | "c4" | "c5" | "c6";
type Signer = "studentOne" | "studentTwo" | "tutor" | "tutorAnalyst" | "pip" | "year11" | "tutorTwo";
const SIGNERS: Record<Signer, string> = {
  studentOne: "lms.student.one@idambox.com", studentTwo: "lms.student.two@idambox.com",
  tutor: "lms.tutor@idambox.com", tutorAnalyst: "lms.tutor.analyst@idambox.com",
  // lms-phase-20-personas: the Year 2 and Year 11 Students and the second Tutor.
  pip: "lms.student.year2@idambox.com", year11: "lms.student.year11@idambox.com", tutorTwo: "lms.tutor.two@idambox.com",
};

/** Six classes over four year levels; Tutor One teaches three, Tutor Analyst two, and c2 has both and both Students. */
export const UAT2_CLASSES = Object.freeze([
  { key: "c1", className: "UAT2: English Grade 2 – Young Writers", subject: "English", grade: 2, day: "Saturday 9:00–10:00 am", campus: "UAT-NORTH",
    tutors: ["tutor", "tutorTwo"], students: ["pip"], learners: range(0, 7), year: "Y2" },
  { key: "c2", className: "UAT2: Maths Grade 5 – Problem Solving", subject: "Maths", grade: 5, day: "Tuesday 4:30–5:30 pm", campus: "UAT-NORTH",
    tutors: ["tutor", "tutorAnalyst"], students: ["studentOne", "studentTwo"], learners: range(8, 29), year: "Y5", zoom: "https://meet.example.test/uat2-maths-g5" },
  { key: "c3", className: "UAT2: English Grade 4 – Narrative and Persuasive Writing", subject: "English", grade: 4, day: "Wednesday 4:30–5:30 pm",
    campus: "UAT-NORTH", tutors: ["tutor", "tutorTwo"], students: ["studentOne"], learners: range(30, 45), year: "Y4" },
  { key: "c4", className: "UAT2: GA Grade 7 – Selective Entry Preparation", subject: "GA", grade: 7, day: "Thursday 5:00–6:30 pm", campus: "UAT-SOUTH",
    tutors: ["tutorAnalyst"], students: ["studentTwo", "year11"], learners: range(46, 63), year: "Y7", zoom: "https://meet.example.test/uat2-ga-g7" },
  { key: "c5", className: "UAT2: Maths Grade 6 – Fractions and Ratios", subject: "Maths", grade: 6, day: "Monday 4:30–5:30 pm", campus: "UAT-SOUTH",
    tutors: ["priya"], students: [], learners: range(20, 31), year: "Y6" },
  { key: "c6", className: "UAT2: GA Grade 3 – Thinking Skills", subject: "GA", grade: 3, day: "Friday 4:00–5:00 pm", campus: "UAT-SOUTH",
    tutors: ["daniel"], students: [], learners: range(36, 45), year: "Y3" },
] as const);

const LONG_ESSAY = [
  "The door at the end of our garden had been painted green so many times that the paint had cracked into tiny islands. Grandpa said",
  "nobody had opened it since before I was born, and the key had been lost when he was a boy. Every afternoon after school I walked",
  "past it on my way to feed the chickens, and every afternoon I wondered what was on the other side.",
  "",
  "One windy Saturday in spring, a branch fell from the old gum tree and knocked against the door so hard that it shook. When I ran",
  "outside, I saw something shining in the gap underneath. It was a small brass key, green with age, tied to a faded red ribbon. My",
  "heart thumped. I looked back at the house, but everyone was busy, so I knelt down and pushed the key into the lock.",
  "",
  "It would not turn. I tried again, pressing my shoulder against the wood, and this time something inside clicked. The door creaked",
  "open slowly, like it was waking up from a very long sleep. Behind it there was not another garden, as I had always imagined, but a",
  "narrow path covered in soft moss, leading down towards the creek. Ferns brushed my legs and the air smelled of rain and earth.",
  "",
  "At the end of the path I found a tiny wooden bench and a tin box with a lid that squeaked. Inside were letters, dozens of them,",
  "written in careful, loopy handwriting. They were from my grandmother to my grandpa, written when they were both twelve years old",
  "and lived on opposite sides of the creek. In one letter she described the green door and said it was their secret meeting place.",
  "",
  "I sat on the bench and read until the light turned orange. Some letters were funny, like the one about the goat that ate her",
  "school hat. Some were sad, like the one written in the drought year when the creek dried up and her family nearly moved away.",
  "The last letter said, 'If you ever lose the key, I will leave it where the wind can find it.'",
  "",
  "When I finally came home, Grandpa was waiting on the back step. He looked at the ribbon in my hand and his eyes went shiny. He did",
  "not say anything for a long time. Then he smiled and asked if I would show him the way, because his knees were not as good as",
  "they used to be. The next morning we walked down the mossy path together, slowly, and he read me the letters out loud.",
  "",
  "Now the green door stays unlocked. On Sundays Grandpa and I take a thermos of hot chocolate down to the bench, and sometimes we",
  "write letters of our own and put them in the tin box. I have learnt that some doors are not closed to keep people out. Some are",
  "closed to keep a story safe until the right person comes along to open it again.",
].join("\n");

const SHORT_TEXTS = [
  "My favourite animal is a wombat because it is round and strong. Wombats dig big holes and sleep in the day. I saw one at the zoo.",
  "I think we should have more time for lunch because we need to eat and play. If we play more we can learn better in class.",
  "On our excursion we went to the museum. First we saw dinosaur bones. Next we made a clay pot. Last we had lunch on the grass.",
  "To share 3 pizzas between 4 people I cut each pizza into 4 slices. That makes 12 slices, so each person gets 3 slices, which is 3/4.",
  "I used to think homework was a waste of time, but then I noticed my spelling got better when I practised every night.",
];
const textFor = (index: number, base: number) => `${SHORT_TEXTS[base % SHORT_TEXTS.length]!} ${index % 3 === 0 ? "I checked my work twice and fixed my full stops." : "That is why I think this."}`;

/** Deterministic 0..1 values, so every rebuild gets the same scores. */
function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** A valid multi-page PDF; `padTo` adds an inert comment block so the file reaches a realistic large size. */
export function buildUat2Pdf(title: string, pages: number, padTo = 0): Buffer {
  const escape = (text: string) => text.replace(/[\\()]/g, (char) => `\\${char}`);
  const objects: string[] = ["<< /Type /Catalog /Pages 2 0 R >>", ""];
  const kids: string[] = [];
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  for (let page = 1; page <= pages; page += 1) {
    const lines = [`${title}`, `Page ${page} of ${pages}`, "", ...range(1, 18).map((line) => `${page}.${line}  Practice item: work out the answer and show your steps.`)];
    const content = ["BT", "/F1 12 Tf", "16 TL", "60 780 Td", ...lines.flatMap((line) => [`(${escape(line)}) Tj`, "T*"]), "ET"].join("\n");
    const contentNumber = objects.length + 2;
    kids.push(`${objects.length + 1} 0 R`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNumber} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages} >>`;
  let pdf = "%PDF-1.4\n";
  if (padTo > 0) {
    const line = `%${"UAT2 padding ".repeat(6)}\n`;
    pdf += line.repeat(Math.max(0, Math.floor(padTo / line.length)));
  }
  const offsets: number[] = [];
  objects.forEach((body, index) => { offsets.push(Buffer.byteLength(pdf, "latin1")); pdf += `${index + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

/** The term containing `now` on the Australian four-term calendar. */
export function uat2TermFor(now: Date): { year: number; sequence: number } {
  const month = now.getMonth();
  return { year: now.getFullYear(), sequence: month < 3 ? 1 : month < 6 ? 2 : month < 9 ? 3 : 4 };
}

type Counts = Record<string, number>;

/**
 * Seed the UAT2 term. Runs only inside seedLmsUatScenario (both seed flags), after the development people, classes
 * and UAT campuses exist. Background people are skipped while Keycloak provisioning is on, so no account is created
 * outside development.
 */
export async function seedLmsUat2Term(strapi: Core.Strapi, env: NodeJS.ProcessEnv = process.env, now = new Date()): Promise<Counts> {
  const counts: Counts = {};
  const bump = (name: string) => { counts[name] = (counts[name] ?? 0) + 1; };
  if (env.IDAMBOX_KEYCLOAK_PROVISIONING === "true") {
    strapi.log.warn("lms.uat2_fixture: Keycloak provisioning is on, so the UAT2 background learners and term were not seeded.");
    return counts;
  }
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as Query;
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as Docs;
  const findOrCreate = async (uid: string, where: Record<string, unknown>, data: () => Record<string, unknown> | Promise<Record<string, unknown>>, label: string) => {
    const found = await query(uid).findOne({ where });
    if (found) return found;
    bump(label);
    return docs(uid).create({ data: await data() });
  };
  const at = (days: number, hour = 16) => { const date = new Date(now.getTime() + days * DAY); date.setHours(hour, 0, 0, 0); return date.toISOString(); };

  // People: the four sign-in people must exist (seedLmsDevelopmentData), background people are created by email.
  const signer = new Map<string, Row>();
  for (const [key, email] of Object.entries(SIGNERS)) {
    const row = await query(USER).findOne({ where: { email } });
    if (!row) throw new Error("LMS_UAT2_PREREQUISITE_MISSING");
    signer.set(key, row);
  }
  const tutorRole = await query(ROLE).findOne({ where: { name: "Tutor", application: { slug: "lms" } } });
  if (!tutorRole) throw new Error("LMS_UAT2_PREREQUISITE_MISSING");
  const person = (email: string, firstName: string, lastName: string, username: string, roles: string[] = []) =>
    findOrCreate(USER, { email }, () => ({ email, username, firstName, lastName, displayName: `${firstName} ${lastName}`,
      accountStatus: "active", protected: false, ...(roles.length ? { roles } : {}) }), "people");
  for (const tutor of UAT2_BACKGROUND_TUTORS) {
    const handle = `uat2.${tutor.firstName}.${tutor.lastName}`.toLowerCase();
    signer.set(tutor.key, await person(`${handle}@${UAT2_EMAIL_DOMAIN}`, tutor.firstName, tutor.lastName, handle, [tutorRole.documentId]));
  }
  const learners: Row[] = [];
  for (const index of range(0, 63)) {
    const name = uat2LearnerName(index);
    learners.push(await person(name.email, name.firstName, name.lastName, name.username));
  }
  // lms-phase-20-ai-consent item 2: the UAT world's fictional learners have recorded AI consent, written once, so the
  // Tutor AI journeys keep working; a later withdrawal is never overwritten.
  for (const learner of learners) {
    if (await query(LMS_LEARNER_CONSENT_UID).findOne({ where: { student: { documentId: learner.documentId }, kind: "AI_MARKING" } })) continue;
    await recordConsent(strapi, { student: learner.documentId, kind: "AI_MARKING", status: "GIVEN", via: "CENTRE", actorDocumentId: null, actorRole: "Seed" });
    bump("consents");
  }

  // Term, campuses and classes.
  const term = uat2TermFor(now);
  const termStart = at(-49, 0), termEnd = at(25, 0);
  const period = await findOrCreate(PERIOD, { year: term.year, periodType: "TERM", sequence: term.sequence },
    () => ({ year: term.year, periodType: "TERM", sequence: term.sequence, name: `${term.year} Term ${term.sequence}`, startDate: termStart, endDate: termEnd }), "periods");
  const campuses = new Map<string, Row>();
  for (const code of ["UAT-NORTH", "UAT-SOUTH"]) {
    const campus = await query(CAMPUS).findOne({ where: { code } });
    if (!campus) throw new Error("LMS_UAT2_PREREQUISITE_MISSING");
    campuses.set(code, campus);
  }
  const classes = new Map<ClassKey, Row & { spec: (typeof UAT2_CLASSES)[number]; subjectLevel: Row; students: Row[] }>();
  for (const spec of UAT2_CLASSES) {
    const [subject, level] = await Promise.all([query(SUBJECT).findOne({ where: { name: spec.subject } }), query(LEVEL).findOne({ where: { value: spec.grade } })]);
    const pair = subject && level ? await query(SUBJECT_LEVEL).findOne({ where: { subject: { id: subject.id }, level: { id: level.id } } }) : null;
    if (!pair) throw new Error("LMS_UAT2_PREREQUISITE_MISSING");
    const students = [...spec.students.map((key) => signer.get(key)!), ...spec.learners.map((index) => learners[index]!)];
    const row = await withSeedClassMemberships(strapi, () => findOrCreate(CLASS, { className: spec.className }, () => ({
      className: spec.className, description: `${spec.subject} for Grade ${spec.grade}, ${spec.day}. Bring your workbook and a pencil.`,
      classDayTime: spec.day, startDate: termStart, endDate: termEnd, subjectLevel: pair.documentId, academicPeriod: period.documentId,
      campus: campuses.get(spec.campus)!.documentId, ...("zoom" in spec ? { zoomLink: spec.zoom } : {}),
      students: students.map((student) => student.documentId), tutors: spec.tutors.map((key) => signer.get(key)!.documentId),
    }), "classes"));
    classes.set(spec.key, Object.assign(row, { spec, subjectLevel: pair, students }));
  }

  // Learner profiles for background learners (guardian details are fictional).
  for (const spec of UAT2_CLASSES) {
    for (const index of spec.learners) {
      const learner = learners[index]!;
      const name = uat2LearnerName(index);
      await findOrCreate(PROFILE, { idamboxUser: { id: learner.id } }, () => ({
        idamboxUser: learner.documentId, daySchool: index % 2 ? "Banksia Grove Primary (fictional)" : "Wattle Creek School (fictional)",
        daySchoolLevel: spec.year, guardianName: `${FIRST_NAMES[(index + 5) % FIRST_NAMES.length]} ${name.lastName}`,
        guardianEmail: `uat2.guardian.${index}@${UAT2_EMAIL_DOMAIN}`, guardianPhone: `0400 000 ${String(100 + index).padStart(3, "0")}`,
        enrolmentSource: "MANUAL", campus: campuses.get(spec.campus)!.documentId,
      }), "profiles");
    }
  }

  // Modules: two lesson blocks and an assessment block per class.
  const modules = new Map<string, Row>();
  for (const [key, lmsClass] of classes) {
    for (const [suffix, title, type, order, start, end] of [
      ["early", "UAT2: Weeks 1–5", "LESSON", 10, -49, -15], ["late", "UAT2: Weeks 6–10", "LESSON", 20, -14, 25], ["test", "UAT2: Term assessments", "TEST", 30, -49, 25],
    ] as const) {
      modules.set(`${key}.${suffix}`, await findOrCreate(MODULE, { title, lmsClass: { id: lmsClass.id } }, () => ({
        title, moduleType: type, orderIndex: order, startDate: at(start, 0), endDate: at(end, 0), lmsClass: lmsClass.documentId,
        ...(type === "TEST" ? { assessmentType: "TERM" } : {}),
      }), "modules"));
    }
  }

  // Announcements: current, short, linked, long, expired, upcoming and Tutor-only.
  const announce = (title: string, body: string, targets: ClassKey[], startDays: number | null, endDays: number | null, audience = "ALL") =>
    findOrCreate(ANNOUNCEMENT, { title }, () => ({ title, body, targetAudience: audience, classes: targets.map((key) => classes.get(key)!.documentId),
      ...(startDays === null ? {} : { startDate: at(startDays, 8) }), ...(endDays === null ? {} : { endDate: at(endDays, 23) }) }), "announcements");
  await announce("UAT2: Welcome to Term " + term.sequence + " Maths", "Welcome back! This term we cover place value, fractions, decimals and measurement. Quizzes are every second week.", ["c2", "c5"], -49, 25);
  await announce("UAT2: Bring a calculator next Tuesday", "We are using calculators for the measurement investigation.", ["c2"], -2, 6, "STUDENTS");
  await announce("UAT2: Writing competition – entries close Friday",
    "Enter the young writers' competition with your best narrative. Details and the entry form: https://example.test/uat2-writing-competition", ["c1", "c3"], -5, 10);
  await announce("UAT2: Term reading program and homework expectations", [
    "Dear students and families,",
    "This term every student in our English classes will follow a reading program alongside their writing homework. Each week, please read for at least twenty minutes on five days. Choose books that you enjoy; graphic novels, non-fiction and audiobooks all count.",
    "Writing homework is set every second week. It opens on the Wednesday of the lesson and is due by the following Tuesday at 6 pm. Save a draft as you go; your tutor can only see work you submit.",
    "When you submit, check the criteria shown on the homework page. Your tutor marks against those criteria and publishes your mark and feedback, usually within a week. You will see the mark on the homework page once it is published.",
    "If you are unwell or away, tell your tutor at the start of the next lesson. Late homework is still marked, but please talk to us first.",
    "Finally, thank you for a wonderful start to the term. We have loved reading your stories about doors, dragons and lost kites.",
  ].join("\n\n"), ["c3", "c1"], -40, 25);
  await announce("UAT2: Week 2 class moved to Thursday", "Our Week 2 lesson moves to Thursday this week only.", ["c2", "c3"], -42, -36);
  await announce("UAT2: Selective entry exam tips", "Sleep well, read every question twice, and skip a hard question rather than getting stuck.", ["c4"], -3, 20);
  await announce("UAT2: Reading logs start next week", "From next week please bring your reading log every Saturday.", ["c1"], -1, 14);
  await announce("UAT2: End of term celebration", "We will celebrate the end of term in the last lesson. Families welcome.", ["c1", "c2", "c3", "c4"], 10, 25);
  await announce("UAT2: Tutor meeting – marking moderation", "Tutors: moderation meeting on Monday at 6 pm. Bring two marked narratives.", ["c1", "c2", "c3", "c4"], -4, 7, "TUTORS");

  // Materials: one PDF per class, plus a large workbook. Recordings: one per class, never resolved by a provider.
  for (const [key, lmsClass] of classes) {
    const title = `UAT2: ${lmsClass.spec.subject} Grade ${lmsClass.spec.grade} – Week 1 notes`;
    const module = modules.get(`${key}.early`)!;
    if (!await query(MATERIAL).findOne({ where: { title, module: { id: module.id } } })) {
      const file = await storeLmsPdf(strapi, key === "c3" ? buildLmsUatGuidePdf() : buildUat2Pdf(title.slice(6), 3), `${key}-week-1-notes.pdf`);
      if (file) { await docs(MATERIAL).create({ data: { title, description: "Notes from the first lesson, to read before Week 2.", module: module.documentId, pdf: file.id } }); bump("materials"); }
    }
    const recording = `UAT2: ${lmsClass.spec.subject} Grade ${lmsClass.spec.grade} – Week 6 lesson recording`;
    await findOrCreate(RECORDING, { title: recording, module: { id: modules.get(`${key}.late`)!.id } }, () => ({
      title: recording, description: "The recording of the Week 6 lesson.", module: modules.get(`${key}.late`)!.documentId,
      // Not a provider id: playback reports "unavailable" without any provider call (no Vimeo in UAT).
      uploadStatus: key === "c6" ? "FAILED" : "READY", videoProviderId: key === "c6" ? undefined : `uat2-no-provider-${key}`, uploadDate: at(-12, 18), videoDuration: 3300,
    }), "recordings");
  }
  const workbook = "UAT2: Maths Grade 5 – Term workbook (large)";
  const late = modules.get("c2.late")!;
  if (!await query(MATERIAL).findOne({ where: { title: workbook, module: { id: late.id } } })) {
    const file = await storeLmsPdf(strapi, buildUat2Pdf("Maths Grade 5 term workbook", 80, 12_000_000), "maths-grade-5-term-workbook.pdf");
    if (file) { await docs(MATERIAL).create({ data: { title: workbook, description: "All ten weeks of practice, 80 pages (about 12 MB).", module: late.documentId, pdf: file.id } }); bump("materials"); }
  }

  // Criteria and writing homework.
  const criterion = (name: string, description: string, tiers: [number, string][]) => findOrCreate(CRITERION, { name }, () => ({
    name, description, tiers: tiers.map(([points, text]) => ({ points, description: text })) }), "criteria");
  const ideas = await criterion("UAT2: Ideas", "Ideas are clear, interesting and suit the purpose.", [[0, "Not yet clear"], [2, "Some clear ideas"], [4, "Well-developed ideas"]]);
  const structure = await criterion("UAT2: Structure", "A beginning, middle and end, with paragraphs.", [[0, "No clear structure"], [2, "Some structure"], [3, "Clear structure throughout"]]);
  const language = await criterion("UAT2: Language", "Word choice, sentence variety and persuasive or descriptive devices.", [[0, "Simple"], [2, "Some variety"], [4, "Rich and precise"]]);
  const spelling = await criterion("UAT2: Spelling and punctuation", "Spelling, capital letters, full stops and commas.", [[0, "Many errors"], [1, "Some errors"], [2, "Mostly correct"]]);
  const homework = async (key: string, classKey: ClassKey, block: "early" | "late", title: string, type: string, prompt: string, dueDays: number, criteria: Row[]) => {
    const module = modules.get(`${classKey}.${block}`)!;
    const row = await findOrCreate(HOMEWORK, { title, module: { id: module.id } }, () => ({ title, writingType: type, promptText: prompt,
      startDate: at(dueDays - 7, 9), endDate: at(dueDays + 21, 23), dueDate: at(dueDays, 18), module: module.documentId, criteria: criteria.map((entry) => entry.documentId) }), "homework");
    return Object.assign(row, { key, criteria, classKey });
  };
  const h1 = await homework("h1", "c3", "early", "UAT2: Narrative – The door at the end of the garden", "narrative",
    "Write a story that begins when a character opens a door that has been locked for years. Plan the problem, the events and the ending.", -10, [ideas, language]);
  const h2 = await homework("h2", "c3", "late", "UAT2: Persuasive letter – More time for lunch", "persuasive",
    "Write a letter to the principal that persuades them to make lunch time ten minutes longer. Give three reasons with evidence.", 4, [ideas, structure, language, spelling]);
  const h3 = await homework("h3", "c3", "late", "UAT2: Recount – Our excursion to the museum", "recount",
    "Recount our class excursion to the museum in the order things happened. Include who, what, when, where and how you felt.", -3, [ideas, structure]);
  const h4 = await homework("h4", "c2", "late", "UAT2: Explain your strategy – Sharing pizzas", "explanation",
    "Three pizzas are shared equally between four friends. Explain, in words and numbers, how much each friend gets and how you know.", 9, [ideas, language]);
  const h5 = await homework("h5", "c4", "early", "UAT2: Reflective writing – A time I changed my mind", "reflective",
    "Write about a time you changed your mind about something important. Explain what changed it and what you learnt.", -6, [ideas, structure, language]);
  const h6 = await homework("h6", "c1", "late", "UAT2: My favourite animal", "information",
    "Write three or four sentences about your favourite animal. What does it look like, where does it live and why do you like it?", 2, [ideas]);

  const rubricFor = (criteria: Row[], quality: number) => criteria.map((entry) => {
    const tiers = (entry.tiers as { points: number }[] | undefined) ?? [];
    const top = Math.max(0, ...tiers.map((tier) => tier.points));
    return { criterionId: entry.documentId, points: Math.round(top * quality) };
  });
  const submit = async (work: Row & { criteria: Row[] }, student: Row, state: "DRAFT" | "SUBMITTED" | "MARKED", text: string, submittedDays: number, quality = 0.7) =>
    findOrCreate(SUBMISSION, { student: { id: student.id }, writingHomework: { id: work.id } }, async () => {
      // A criterion created in this boot has no populated tiers; read them for the rubric.
      const criteria = await Promise.all(work.criteria.map((entry) => query(CRITERION).findOne({ where: { id: entry.id }, populate: { tiers: true } })));
      const rubric = rubricFor(criteria.filter((entry): entry is Row => !!entry), quality);
      return { student: student.documentId, writingHomework: work.documentId, published: false, submissionText: text,
        submissionStatus: state === "DRAFT" ? "DRAFT" : "SUBMITTED", ...(state === "DRAFT" ? {} : { submittedAt: at(submittedDays, 17) }),
        ...(state === "MARKED" ? { tutorFeedback: "A clear and well-ordered piece. Next step: vary how your sentences begin.",
          tutorCorrection: text, tutorRubric: JSON.stringify(rubric), finalScore: rubric.reduce((sum, entry) => sum + entry.points, 0), markedAt: at(submittedDays + 2, 20) } : {}) };
    }, "submissions");
  const one = signer.get("studentOne")!, two = signer.get("studentTwo")!;
  await submit(h1, one, "SUBMITTED", LONG_ESSAY.split("\n\n").slice(0, 3).join("\n\n"), -11);
  await submit(h2, one, "DRAFT", "Dear Principal,\n\nI am writing to ask for ten more minutes at lunch time. First,", 0);
  await submit(h4, two, "SUBMITTED", SHORT_TEXTS[3]!, -1);
  await submit(h5, two, "MARKED", "I used to think I was bad at maths. Then my tutor showed me that mistakes help me learn, and I changed my mind.", -7, 0.75);
  const background = async (work: Row & { criteria: Row[]; classKey: ClassKey }, take: number, base: number, submittedDays: number, extras: { drafts?: number; marked?: number; long?: boolean } = {}) => {
    const members = classes.get(work.classKey)!.spec.learners.slice(0, take);
    for (const [position, index] of members.entries()) {
      const state = position < (extras.marked ?? 0) ? "MARKED" : position >= take - (extras.drafts ?? 0) ? "DRAFT" : "SUBMITTED";
      const text = extras.long && position === (extras.marked ?? 0) ? LONG_ESSAY : textFor(index, base + position);
      await submit(work, learners[index]!, state, text, submittedDays - (position % 3), 0.4 + noise(index + base) * 0.6);
    }
  };
  await background(h1, 16, 0, -11, { marked: 2, long: true });
  await background(h2, 8, 1, -1, { drafts: 3 });
  await background(h3, 10, 2, -4);
  await background(h4, 18, 3, -1);
  await background(h5, 12, 4, -7, { marked: 3 });
  await background(h6, 6, 0, -1);

  // Online tests with questions tied to the class subject-level's knowledge points.
  const QUESTION_BANK: Record<string, [string, string[], number][]> = {
    Maths: [["What is 3/4 of 20?", ["15", "12", "16", "5"], 0], ["Which number is 4 thousands, 2 tens and 7 ones?", ["4027", "4270", "427", "4207"], 0],
      ["0.6 + 0.25 = ?", ["0.85", "0.31", "8.5", "0.625"], 0], ["How many millilitres are in 2.5 litres?", ["2500", "250", "25", "25000"], 0],
      ["Which fraction is equal to 2/3?", ["4/6", "3/4", "2/6", "6/4"], 0], ["7 × 8 = ?", ["56", "54", "48", "64"], 0]],
    English: [["Which word is an adjective? 'The tiny kitten slept.'", ["tiny", "kitten", "slept", "the"], 0], ["Choose the correct spelling.", ["because", "becuase", "becos", "beacause"], 0],
      ["Which sentence uses a comma correctly?", ["First, we packed our bags.", "First we, packed our bags.", "First we packed, our bags.", "First we packed our, bags."], 0],
      ["What does 'enormous' mean?", ["very big", "very small", "very fast", "very old"], 0], ["Which word is a verb?", ["jumped", "green", "slowly", "table"], 0], ["Their, there or they're: '___ going home.'", ["They're", "Their", "There", "Theyre"], 0]],
    GA: [["Which number comes next? 3, 6, 12, 24, ...", ["48", "36", "30", "42"], 0], ["Book is to library as painting is to ...", ["gallery", "artist", "frame", "colour"], 0],
      ["If all bloops are razzies and all razzies are lazzies, all bloops are ...", ["lazzies", "not razzies", "bigger", "none"], 0], ["Which word does not belong?", ["carrot", "apple", "pear", "banana"], 0],
      ["A clock shows 3:15. What angle is between the hands?", ["7.5°", "0°", "15°", "90°"], 0], ["Find the odd one out: 2, 3, 5, 9, 11", ["9", "2", "5", "11"], 0]],
  };
  type TestSpec = { key: string; classKey: ClassKey | null; block?: "early" | "late" | "test"; title: string; startDays: number; endDays: number; duration?: number; entrance?: boolean; offset: number };
  const TESTS: TestSpec[] = [
    { key: "t1", classKey: "c2", block: "early", title: "UAT2: Week 2 quiz – Place value", startDays: -42, endDays: -35, offset: 1 },
    { key: "t2", classKey: "c2", block: "early", title: "UAT2: Week 4 quiz – Fractions", startDays: -28, endDays: -21, offset: 0 },
    { key: "t3", classKey: "c2", block: "late", title: "UAT2: Week 6 quiz – Decimals", startDays: -14, endDays: -7, offset: 2 },
    { key: "t4", classKey: "c2", block: "late", title: "UAT2: Week 8 quiz – Measurement", startDays: -2, endDays: 5, offset: 3 },
    { key: "t5", classKey: "c2", block: "late", title: "UAT2: Timed check – Multiplication facts", startDays: -1, endDays: 6, duration: 120, offset: 5 },
    { key: "t6", classKey: "c2", block: "test", title: "UAT2: End of term test", startDays: 14, endDays: 18, duration: 2400, offset: 0 },
    { key: "t7", classKey: "c3", block: "early", title: "UAT2: Week 3 quiz – Grammar", startDays: -35, endDays: -28, offset: 0 },
    { key: "t8", classKey: "c3", block: "late", title: "UAT2: Week 7 quiz – Vocabulary", startDays: -10, endDays: -3, offset: 2 },
    { key: "t9", classKey: "c3", block: "late", title: "UAT2: Reading comprehension check", startDays: -1, endDays: 7, offset: 1 },
    { key: "t10", classKey: "c4", block: "early", title: "UAT2: Verbal reasoning practice 1", startDays: -30, endDays: -20, offset: 0 },
    { key: "t11", classKey: "c4", block: "late", title: "UAT2: Numerical reasoning – Timed", startDays: -1, endDays: 8, duration: 600, offset: 1 },
    { key: "t12", classKey: null, title: "UAT2: Maths Grade 5 placement test", startDays: -7, endDays: 60, entrance: true, offset: 2 },
  ];
  const c2Pair = classes.get("c2")!.subjectLevel;
  const tests = new Map<string, { row: Row; questions: { row: Row; correct: number; options: string[]; kp: Row | null }[] }>();
  for (const spec of TESTS) {
    const lmsClass = spec.classKey ? classes.get(spec.classKey)! : null;
    const subject = lmsClass?.spec.subject ?? "Maths";
    const pair = lmsClass?.subjectLevel ?? c2Pair;
    const where = spec.entrance ? { title: spec.title, testType: "ENTRANCE" } : { title: spec.title, module: { id: modules.get(`${spec.classKey}.${spec.block}`)!.id } };
    const row = await findOrCreate(TEST, where, () => ({ title: spec.title, testType: spec.entrance ? "ENTRANCE" : "MODULE", deliveryMode: "ONLINE",
      startDate: at(spec.startDays, 8), endDate: at(spec.endDays, 22), dueDate: at(spec.endDays, 18), answerKeyConfirmedAt: at(spec.startDays - 1, 9),
      ...(spec.duration ? { durationSeconds: spec.duration } : {}),
      ...(spec.entrance ? { subjectLevel: pair.documentId } : { module: modules.get(`${spec.classKey}.${spec.block}`)!.documentId }) }), "tests");
    const points = await query(KNOWLEDGE_POINT).findMany({ where: { subjectLevel: { id: pair.id } }, orderBy: { code: "asc" }, limit: 12 });
    const questions = [];
    for (const order of range(1, 5)) {
      const [body, options, correct] = QUESTION_BANK[subject]![(order - 1 + spec.offset) % QUESTION_BANK[subject]!.length]!;
      // Rotate the right answer so it is not always the first option.
      const shift = (order + spec.offset) % options.length;
      const rotated = options.map((_, index) => options[(index + options.length - shift) % options.length]!);
      const correctIndex = (correct + shift) % options.length;
      const kp = points.length ? points[(order - 1 + spec.offset * 2) % points.length]! : null;
      const question = await findOrCreate(QUESTION, { onlineTest: { id: row.id }, order }, () => ({ onlineTest: row.documentId, order, body, points: 1, answerMode: "SINGLE",
        explanation: `The answer is ${options[correct]}.`, difficulty: 1 + (order % 3), options: rotated.map((text, index) => ({ text, isCorrect: index === correctIndex })),
        ...(kp ? { knowledgePoints: [kp.documentId] } : {}) }), "questions");
      questions.push({ row: question, correct: correctIndex, options: rotated, kp });
    }
    tests.set(spec.key, { row, questions });
  }

  // Attempts: submitted results over several weeks, one weak topic for Student One (fractions), one in progress.
  const attempt = async (testKey: string, student: Row, correctCount: number, submittedDays: number | null, salt: number) => {
    const test = tests.get(testKey)!;
    const existing = await query(ATTEMPT).findOne({ where: { student: { id: student.id }, onlineTest: { id: test.row.id } } });
    if (existing) return;
    const right = new Set(range(0, 4).sort((a, b) => noise(salt * 31 + a) - noise(salt * 31 + b)).slice(0, correctCount));
    const submitted = submittedDays !== null;
    const row = await docs(ATTEMPT).create({ data: { student: student.documentId, onlineTest: test.row.documentId, attemptSource: "ONLINE",
      attemptStatus: submitted ? "SUBMITTED" : "IN_PROGRESS", startedAt: at(submitted ? submittedDays : 0, submitted ? 16 : new Date(now).getHours()),
      elapsedSeconds: submitted ? 300 + Math.round(noise(salt) * 600) : 95, lastResumedAt: at(0, new Date(now).getHours()),
      ...(submitted ? { submittedAt: at(submittedDays, 17), score: Math.round((correctCount / 5) * 10000) / 100 } : {}) } });
    bump("attempts");
    for (const [position, question] of test.questions.entries()) {
      if (!submitted && position > 1) break;
      const chosen = right.has(position) ? question.correct : (question.correct + 1) % question.options.length;
      await docs(ANSWER).create({ data: { attempt: row.documentId, question: question.row.documentId,
        selectedOptionIndices: [chosen], selectedOptionTexts: [question.options[chosen]],
        ...(submitted ? { correctOptionIndices: [question.correct], correctOptionTexts: [question.options[question.correct]],
          isCorrect: chosen === question.correct, pointsAwarded: chosen === question.correct ? 1 : 0 } : {}),
        ...(question.kp ? { knowledgePoints: [question.kp.documentId] } : {}) } });
      bump("answers");
    }
  };
  for (const [testKey, days, oneRight, twoRight] of [["t1", -40, 4, 3], ["t2", -26, 1, 4], ["t3", -12, 3, 4]] as const) {
    await attempt(testKey, one, oneRight, days, 1);
    await attempt(testKey, two, twoRight, days + 1, 2);
  }
  await attempt("t7", one, 5, -33, 3);
  await attempt("t8", one, 3, -8, 4);
  await attempt("t10", two, 3, -25, 5);
  await attempt("t11", two, 0, null, 6);
  for (const [testKey, classKey, days, take] of [["t1", "c2", -40, 22], ["t2", "c2", -26, 22], ["t3", "c2", -12, 22], ["t4", "c2", 0, 8], ["t7", "c3", -33, 16], ["t10", "c4", -25, 18]] as const) {
    for (const [position, index] of classes.get(classKey)!.spec.learners.slice(0, take).entries()) {
      const correct = Math.min(5, Math.max(0, Math.round(1 + noise(index * 7 + position + testKey.length) * 4.4)));
      await attempt(testKey, learners[index]!, correct, days + (position % 3) - 1, index * 13 + position);
    }
  }

  // Pending enrolments from fictional families: two siblings, and a young child with only a guardian email.
  const north = campuses.get("UAT-NORTH")!.documentId;
  for (const lead of [
    { firstName: "Isabella", lastName: "Fernando", contactEmail: "uat2.fernando.family@example.test", guardianName: "Nadia Fernando", guardianEmail: "uat2.fernando.family@example.test", guardianPhone: "0400 000 901" },
    { firstName: "Lucas", lastName: "Fernando", contactEmail: "uat2.fernando.family+lucas@example.test", guardianName: "Nadia Fernando", guardianEmail: "uat2.fernando.family@example.test", guardianPhone: "0400 000 901" },
    { firstName: "Mila", lastName: "Hartono", contactEmail: "uat2.hartono.parent@example.test", guardianName: "Budi Hartono", guardianEmail: "uat2.hartono.parent@example.test", guardianPhone: "0400 000 902" },
  ]) {
    if (await query(ENROLMENT).findOne({ where: { contactEmail: lead.contactEmail } })) continue;
    await createPendingEnrolment(strapi, { ...lead, campus: north });
    bump("enrolments");
  }
  // lms-phase-20-families-consent item 14: one pending two-child family for the admin approval journey (the family
  // duplicate rule makes a repeat boot add nothing). The younger child has no email of their own.
  if (!await query(ENROLMENT).findOne({ where: { contactEmail: "uat2.family.ngata@example.test" } })) {
    await createFamilyEnrolment(strapi, { guardian: { firstName: "Hana", lastName: "Ngata", email: "uat2.family.ngata@example.test", relationship: "PARENT" },
      campus: north, privacyNoticeVersion: "2026-11-28", children: [
        { firstName: "Tama", lastName: "Ngata", email: "uat2.tama.ngata@example.test", dateOfBirth: "2016-04-12", yearLevel: "Y4", consents: { AI_MARKING: true, MEDIA: true, COMMUNICATION: true } },
        { firstName: "Kiri", lastName: "Ngata", dateOfBirth: "2019-09-30", yearLevel: "Y1", consents: { AI_MARKING: false, MEDIA: true, COMMUNICATION: true } },
      ] }, now);
    bump("enrolments");
  }

  // lms-phase-19-timetable-attendance "Seeds": a term of sessions per class from its usual day; in c2 one future session
  // cancelled, one moved and a make-up booked; Student One's past c2 and c3 sessions with recorded attendance.
  for (const [key, lmsClass] of classes) {
    if (await query(SESSION).findOne({ where: { lmsClass: { id: lmsClass.id } } })) continue;
    const online = "zoom" in lmsClass.spec ? { onlineLink: lmsClass.spec.zoom } : {};
    for (const date of weeklyDates(centreDay(new Date(termStart)), centreDay(new Date(termEnd)), uat2Schedule(lmsClass.spec.day))) {
      await docs(SESSION).create({ data: { lmsClass: lmsClass.documentId, startsAt: date.startsAt, endsAt: date.endsAt,
        campus: campuses.get(lmsClass.spec.campus)!.documentId, room: key === "c4" ? "Library" : "2", ...online } });
      bump("sessions");
    }
    const sessions = await query(SESSION).findMany({ where: { lmsClass: { id: lmsClass.id } }, orderBy: [{ startsAt: "asc" }] });
    const future = sessions.filter(row => Date.parse(String(row.startsAt)) > now.getTime());
    if (key === "c2" && future.length >= 3) {
      const [cancel, move] = future;
      await withTrustedSessionChange(strapi, cancel.documentId, () => (strapi.documents(SESSION as never) as unknown as { update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row> })
        .update({ documentId: cancel.documentId, data: { status: "CANCELLED", changeNote: "Staff training day" } }));
      const shift = (value: unknown, days: number) => new Date(Date.parse(String(value)) + days * DAY).toISOString();
      await withTrustedSessionChange(strapi, move.documentId, () => (strapi.documents(SESSION as never) as unknown as { update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row> })
        .update({ documentId: move.documentId, data: { startsAt: shift(move.startsAt, 1), endsAt: shift(move.endsAt, 1), originalStartsAt: move.startsAt, changeNote: "Moved for the school swimming carnival" } }));
      await withTrustedSessionChange(strapi, cancel.documentId, () => docs(SESSION).create({ data: { lmsClass: lmsClass.documentId, kind: "MAKE_UP", makeUpFor: cancel.documentId, startsAt: shift(cancel.startsAt, 2),
        endsAt: shift(cancel.endsAt, 2), campus: campuses.get(lmsClass.spec.campus)!.documentId, room: "2", changeNote: "Make-up for the training day" } }));
      bump("sessionChanges");
    }
    const one = signer.get("studentOne")!, tutor = signer.get("tutor")!;
    if (key !== "c2" && key !== "c3") continue;
    const past = sessions.filter(row => Date.parse(String(row.endsAt)) < now.getTime() && row.status === "SCHEDULED");
    for (const [index, session] of past.entries()) {
      const status = index === 1 ? "ABSENT" : index === 3 ? "LATE" : "PRESENT";
      await withSeedAttendance(strapi, () => docs(ATTENDANCE).create({ data: { session: session.documentId, student: one.documentId, status, ...(status === "ABSENT" ? { absenceReason: "SICK" } : {}),
        recordedBy: tutor.documentId, recordedAt: session.endsAt } }));
      bump("attendance");
    }
  }

  const summary = Object.entries(counts).map(([name, count]) => `${count} ${name}`).join(", ");
  strapi.log.info(summary ? `lms.uat2_fixture: UAT2 term ${term.year} Term ${term.sequence} seeded: ${summary}.` : "lms.uat2_fixture: the UAT2 term already exists; nothing to create.");
  return counts;
}
