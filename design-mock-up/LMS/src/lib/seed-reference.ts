import type { Campus, Class, Person, Persona, SubjectLevel, Topic } from './types';

/* Every name, school and address here is invented. */

const DOMAIN = 'lms.example';

function person(
  id: string,
  name: string,
  roles: Person['roles'],
  extra: Partial<Person> = {},
): Person {
  const [first, ...rest] = name.split(' ');
  const last = rest.join(' ');
  return {
    id,
    name,
    firstName: first,
    initials: `${first[0]}${last.replace(/[^A-Za-z]/g, '')[0] ?? ''}`.toUpperCase(),
    email: `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + `@${DOMAIN}`,
    roles,
    title: roles.includes('tutor') ? 'Tutor' : roles.includes('parent') ? 'Parent' : 'Student',
    ...extra,
  };
}

const student = (id: string, name: string, yearLevel: number, school: string, extra: Partial<Person> = {}) =>
  person(id, name, ['student'], { yearLevel, school, campusId: 'cp-parra', title: `Student · Year ${yearLevel}`, ...extra });

export const campuses: Campus[] = [{ id: 'cp-parra', name: 'Parramatta', rooms: ['Room 1', 'Room 2', 'Room 3'] }];

/* The four demo people */
export const people: Person[] = [
  student('s-zara', 'Zara Ahmed', 8, 'Riverside High School', {
    dob: '2013-03-14',
    phone: '0412 555 018',
    gender: 'Female',
  }),
  student('s-leo', 'Leo Ahmed', 5, 'Riverside Public School', { dob: '2016-08-02', gender: 'Male' }),
  person('p-nadia', 'Nadia Ahmed', ['parent'], { phone: '0412 555 017', title: 'Parent' }),
  person('t-sofia', 'Sofia Marin', ['tutor'], { phone: '0400 555 120', title: 'Tutor · English', campusId: 'cp-parra' }),
  student('s-kai', 'Kai Nguyen', 7, 'Northmead High School', { dob: '2014-05-21', gender: 'Male', phone: '0433 555 402' }),
  person('t-marcus', 'Marcus Lee', ['tutor'], { title: 'Tutor · Maths', campusId: 'cp-parra' }),
  person('t-priya', 'Priya Shah', ['tutor'], { title: 'Tutor · Science', campusId: 'cp-parra' }),
];

export const personas: Persona[] = [
  { key: 'student', label: 'Student', personId: 's-zara', summary: 'Zara Ahmed, Year 8: work, results, practice' },
  { key: 'parent', label: 'Parent', personId: 'p-nadia', summary: 'Nadia Ahmed: Zara (Year 8) and Leo (Year 5)' },
  { key: 'tutor', label: 'Tutor', personId: 't-sofia', summary: 'Sofia Marin: marking, rolls, three classes' },
  { key: 'new', label: 'New student', personId: 's-kai', summary: 'Kai Nguyen: signed in, no classes yet' },
];

/* Class rosters */
const y8 = [
  'Oliver Chen', 'Amelia Brown', 'Noah Patel', 'Isla Nguyen', 'Ethan Wilson', 'Mia Rossi', 'Lucas Kim',
  'Chloe Taylor', 'Arjun Singh', "Grace O'Brien", 'Hamish Walker', 'Sienna Lopez', 'Yusuf Demir',
];
const y8b = ['Ruby Clarke', 'Ben Okafor'];
const y5 = [
  'Ava Martin', 'Jack Thompson', 'Lily Huang', 'Henry Scott', 'Zoe Papadopoulos', 'Max Fischer', 'Ella Ramos',
  'Tom Nakamura', 'Aria Hassan', 'Sam Kelly', 'Matilda Evans',
];
const y10 = [
  'Jasmine Wong', 'Daniel Murphy', 'Priyanka Rao', 'Liam Johnson', 'Sophie Anderson', 'Omar Farouk',
  'Emily Davies', 'Ryan Tan', 'Hannah Lee', 'Josh Mitchell', 'Layla Haddad', 'Felix Schmidt',
];

const slug = (n: string) => n.toLowerCase().replace(/[^a-z]+/g, '-');
const schools8 = ['Riverside High School', 'Northmead High School', 'Parkview College', 'Westfield Girls High'];
const schools5 = ['Riverside Public School', 'Hillside Public School', 'St Mary’s Primary'];
const schools10 = ['Parkview College', 'Northmead High School', 'Riverside High School'];

for (const [i, n] of [...y8, ...y8b].entries()) people.push(student(`s-${slug(n)}`, n, 8, schools8[i % schools8.length]));
for (const [i, n] of y5.entries()) people.push(student(`s-${slug(n)}`, n, 5, schools5[i % schools5.length]));
for (const [i, n] of y10.entries()) people.push(student(`s-${slug(n)}`, n, 10, schools10[i % schools10.length]));

const ids = (names: string[]) => names.map((n) => `s-${slug(n)}`);

export const subjectLevels: SubjectLevel[] = [
  { id: 'sl-en8', subject: 'English', level: 'Year 8', name: 'English · Year 8' },
  { id: 'sl-ma8', subject: 'Maths', level: 'Year 8', name: 'Maths · Year 8' },
  { id: 'sl-sc8', subject: 'Science', level: 'Year 8', name: 'Science · Year 8' },
  { id: 'sl-en5', subject: 'English', level: 'Year 5', name: 'English · Year 5' },
  { id: 'sl-ma5', subject: 'Maths', level: 'Year 5', name: 'Maths · Year 5' },
  { id: 'sl-en10', subject: 'English', level: 'Year 10', name: 'English · Year 10' },
];

const t = (subjectLevelId: string, code: string, title: string): Topic => ({
  id: `kp-${code.toLowerCase()}`,
  subjectLevelId,
  code,
  title,
});

export const topics: Topic[] = [
  t('sl-en8', 'EN8-INF', 'Inference'),
  t('sl-en8', 'EN8-VOC', 'Vocabulary in context'),
  t('sl-en8', 'EN8-PER', 'Persuasive devices'),
  t('sl-en8', 'EN8-FIG', 'Figurative language'),
  t('sl-en8', 'EN8-PUN', 'Punctuation'),
  t('sl-en8', 'EN8-STR', 'Text structure'),
  t('sl-ma8', 'MA8-LIN', 'Linear equations'),
  t('sl-ma8', 'MA8-RAT', 'Ratios'),
  t('sl-ma8', 'MA8-RTE', 'Rates'),
  t('sl-ma8', 'MA8-PCT', 'Percentages'),
  t('sl-ma8', 'MA8-INT', 'Integers'),
  t('sl-sc8', 'SC8-CEL', 'Cells'),
  t('sl-sc8', 'SC8-SYS', 'Body systems'),
  t('sl-en5', 'EN5-SPE', 'Spelling'),
  t('sl-en5', 'EN5-GRA', 'Grammar'),
  t('sl-en5', 'EN5-REA', 'Reading for meaning'),
  t('sl-ma5', 'MA5-FRA', 'Fractions'),
  t('sl-ma5', 'MA5-DEC', 'Decimals'),
  t('sl-en10', 'EN10-DEV', 'Poetic devices'),
  t('sl-en10', 'EN10-TON', 'Tone and mood'),
  t('sl-en10', 'EN10-CTX', 'Context'),
];

export const classes: Class[] = [
  {
    id: 'cl-en8',
    name: 'Year 8 English',
    subjectLevelId: 'sl-en8',
    period: 'Term 4 2026',
    start: '2026-10-12',
    end: '2026-12-19',
    schedule: 'Saturdays 9:00–10:30 am',
    description:
      'Reading closely and writing with purpose: persuasive writing, poetry, and narrative, with a reading test mid-term and an end-of-term test.',
    campusId: 'cp-parra',
    online: true,
    joinUrl: 'https://meet.example/y8-english',
    studentIds: ['s-zara', ...ids(y8)],
    tutorIds: ['t-sofia'],
    hue: 160,
  },
  {
    id: 'cl-ma8',
    name: 'Year 8 Maths',
    subjectLevelId: 'sl-ma8',
    period: 'Term 4 2026',
    start: '2026-10-12',
    end: '2026-12-19',
    schedule: 'Wednesdays 4:30–6:00 pm',
    description: 'Linear equations, ratios and rates, then percentages. Bring a calculator every week.',
    campusId: 'cp-parra',
    online: false,
    room: 'Room 2',
    studentIds: ['s-zara', ...ids(y8.slice(0, 9)), ...ids(y8b)],
    tutorIds: ['t-marcus'],
    hue: 220,
  },
  {
    id: 'cl-sc8',
    name: 'Year 8 Science',
    subjectLevelId: 'sl-sc8',
    period: 'Term 3 2026',
    start: '2026-07-20',
    end: '2026-09-26',
    schedule: 'Fridays 4:30–6:00 pm',
    description: 'Cells, body systems and a first proper lab report.',
    campusId: 'cp-parra',
    online: false,
    room: 'Room 1',
    studentIds: ['s-zara', ...ids(y8.slice(3, 11))],
    tutorIds: ['t-priya'],
    hue: 35,
  },
  {
    id: 'cl-en5',
    name: 'Year 5 English',
    subjectLevelId: 'sl-en5',
    period: 'Term 4 2026',
    start: '2026-10-12',
    end: '2026-12-19',
    schedule: 'Saturdays 11:00 am – 12:30 pm',
    description: 'Describing, reading for meaning and writing letters that persuade.',
    campusId: 'cp-parra',
    online: false,
    room: 'Room 3',
    studentIds: ['s-leo', ...ids(y5)],
    tutorIds: ['t-sofia'],
    hue: 290,
  },
  {
    id: 'cl-ma5',
    name: 'Year 5 Maths',
    subjectLevelId: 'sl-ma5',
    period: 'Term 4 2026',
    start: '2026-10-12',
    end: '2026-12-19',
    schedule: 'Tuesdays 4:30–5:30 pm',
    description: 'Fractions and decimals, with lots of hands-on practice.',
    campusId: 'cp-parra',
    online: false,
    room: 'Room 2',
    studentIds: ['s-leo', ...ids(y5.slice(0, 9))],
    tutorIds: ['t-marcus'],
    hue: 15,
  },
  {
    id: 'cl-en10',
    name: 'Year 10 English',
    subjectLevelId: 'sl-en10',
    period: 'Term 4 2026',
    start: '2026-10-12',
    end: '2026-12-19',
    schedule: 'Thursdays 5:00–6:30 pm',
    description: 'Macbeth, then unseen poetry: building analytical essays for Year 11.',
    campusId: 'cp-parra',
    online: true,
    joinUrl: 'https://meet.example/y10-english',
    studentIds: ids(y10),
    tutorIds: ['t-sofia'],
    hue: 340,
  },
];
