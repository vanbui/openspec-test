/**
 * Edits of the HR Identity Source snapshot (docker/midpoint/hr/README.md). A snapshot is published whole, so a
 * scenario changes one person's row and keeps every other line as it was.
 */
export const HR_COLUMNS = ['employeeNumber', 'givenName', 'familyName', 'preferredName', 'email', 'username',
  'department', 'jobTitle', 'status', 'startDate', 'endDate'] as const;
export const HR_HEADER = HR_COLUMNS.join(',');

export type HrPerson = Record<(typeof HR_COLUMNS)[number], string>;

/** One CSV record on one line, with standard quoting. A line break inside a field is refused. */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted) {
      if (character === '"' && line[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"' && field === '') quoted = true;
    else if (character === ',') { fields.push(field); field = ''; }
    else field += character;
  }
  if (quoted) throw new Error('showcase: an HR row has an unterminated quote');
  fields.push(field);
  return fields;
}

export function formatCsvField(value: string): string {
  return /[",\r\n]|^\s|\s$/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function formatPerson(person: HrPerson): string {
  return HR_COLUMNS.map((column) => formatCsvField(person[column])).join(',');
}

function lines(snapshot: string): string[] {
  const all = snapshot.replace(/^﻿/, '').split(/\r?\n/);
  if (all[0] !== HR_HEADER) throw new Error('showcase: the HR snapshot does not start with the reference header');
  return all.filter((line, index) => index === 0 || line !== '');
}

export function findPerson(snapshot: string, employeeNumber: string): HrPerson | undefined {
  for (const line of lines(snapshot).slice(1)) {
    const fields = parseCsvLine(line);
    if (fields.length !== HR_COLUMNS.length) throw new Error('showcase: an HR row does not have eleven fields');
    if (fields[0] === employeeNumber) return Object.fromEntries(HR_COLUMNS.map((column, index) => [column, fields[index]])) as HrPerson;
  }
  return undefined;
}

/** The snapshot with this person's row replaced, or added at the end when they are new. */
export function withPerson(snapshot: string, person: HrPerson): string {
  const all = lines(snapshot);
  const row = formatPerson(person);
  const at = all.findIndex((line, index) => index > 0 && parseCsvLine(line)[0] === person.employeeNumber);
  if (at === -1) all.push(row);
  else all[at] = row;
  return `${all.join('\n')}\n`;
}

/** A fictitious joiner who belongs to one run only (03-CONTEXT D-05). */
export function runPerson(id: string): HrPerson {
  if (!/^[a-z0-9]{6,24}$/.test(id)) throw new Error('showcase: a run id is lower-case letters and digits');
  return {
    employeeNumber: `SHOW-${id}`,
    givenName: 'Noor',
    familyName: 'Haddad',
    preferredName: '',
    email: `showcase.${id}@hr.idambox.test`,
    username: `showcase.${id}`,
    department: 'Customer Platforms',
    jobTitle: 'Product Owner',
    status: 'active',
    startDate: '',
    endDate: '',
  };
}
