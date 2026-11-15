import { expect, test } from '@playwright/test';
import { findPerson, formatCsvField, HR_HEADER, parseCsvLine, runPerson, withPerson } from './hr-snapshot';
import { demoCommands, shellQuote } from './operator';
import { contextOptions, requiredSecret, resolveTarget, runId, runPassword } from './targets';

const snapshot = `${HR_HEADER}\r\n000103,Chloé,Østergaard,,c@hr.idambox.test,chloe,"Legal, Risk and Compliance",Analyst,active,,\r\n`
  + '000107,Grace,O\'Neill,"Grace ""Gigi"" O\'Neill",g@hr.idambox.test,grace,People,Partner,active,2020-09-14,\r\n';

test('a target is a named URL set, local by default', () => {
  expect(resolveTarget({})).toEqual({ name: 'local', csrm: 'https://csrm.idambox.localhost', auth: 'https://auth.idambox.localhost',
    mail: 'https://mail.idambox.localhost', ignoreHTTPSErrors: true, consoleGate: null });
  expect(resolveTarget({ SHOWCASE_TARGET: 'demo' })).toMatchObject({ csrm: 'https://csrm.demo.bproton.com', ignoreHTTPSErrors: false });
  expect(() => resolveTarget({ SHOWCASE_TARGET: 'production' })).toThrow(/local, demo/);
});

test('a missing secret names its variable and not a value', () => {
  expect(() => requiredSecret({}, 'SHOWCASE_PERSONA_PASSWORD')).toThrow(/SHOWCASE_PERSONA_PASSWORD is not set/);
  expect(requiredSecret({ SHOWCASE_PERSONA_PASSWORD: 'x' }, 'SHOWCASE_PERSONA_PASSWORD')).toBe('x');
});

test('run ids and passwords are fresh and well formed', () => {
  expect(runId()).toMatch(/^[a-z0-9]{6,24}$/);
  expect(runId()).not.toBe(runId());
  expect(runPassword()).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*!).{24}$/);
});

test('CSV fields round-trip through quoting', () => {
  expect(parseCsvLine('a,"b, c","d ""e""",')).toEqual(['a', 'b, c', 'd "e"', '']);
  expect(formatCsvField('Legal, Risk')).toBe('"Legal, Risk"');
  expect(formatCsvField('Grace "Gigi"')).toBe('"Grace ""Gigi"""');
  expect(formatCsvField('plain')).toBe('plain');
  expect(() => parseCsvLine('"open')).toThrow(/unterminated/);
});

test('a joiner is added at the end and every other line is kept', () => {
  const person = runPerson('abc123');
  const next = withPerson(snapshot, person);
  const lines = next.split('\n');
  expect(lines[1]).toBe('000103,Chloé,Østergaard,,c@hr.idambox.test,chloe,"Legal, Risk and Compliance",Analyst,active,,');
  expect(lines[2]).toBe('000107,Grace,O\'Neill,"Grace ""Gigi"" O\'Neill",g@hr.idambox.test,grace,People,Partner,active,2020-09-14,');
  expect(lines[3]).toBe('SHOW-abc123,Noor,Haddad,,showcase.abc123@hr.idambox.test,showcase.abc123,Customer Platforms,Product Owner,active,,');
  expect(lines).toHaveLength(5);
  expect(next.endsWith('\n')).toBe(true);
  expect(findPerson(next, 'SHOW-abc123')).toEqual(person);
});

test('a mover or leaver replaces their own row in place', () => {
  const joined = withPerson(snapshot, runPerson('abc123'));
  const moved = withPerson(joined, { ...runPerson('abc123'), department: 'Risk, Audit', status: 'terminated' });
  expect(moved.split('\n')).toHaveLength(5);
  expect(findPerson(moved, 'SHOW-abc123')).toMatchObject({ department: 'Risk, Audit', status: 'terminated' });
  expect(findPerson(moved, '000107')?.preferredName).toBe('Grace "Gigi" O\'Neill');
});

test('a snapshot without the reference header or with a short row is refused', () => {
  expect(() => withPerson('id,name\n1,a\n', runPerson('abc123'))).toThrow(/reference header/);
  expect(() => findPerson(`${HR_HEADER}\n1,a\n`, '1')).toThrow(/eleven fields/);
  expect(() => runPerson('Not Valid')).toThrow(/run id/);
});

test('the console gate reaches the Demo environment\'s Mailpit only', () => {
  expect(contextOptions(resolveTarget({ SHOWCASE_CONSOLE_USER: 'presenter', SHOWCASE_CONSOLE_PASSWORD: 'p' }))).not.toHaveProperty('httpCredentials');
  const demo = resolveTarget({ SHOWCASE_TARGET: 'demo', SHOWCASE_CONSOLE_USER: 'presenter', SHOWCASE_CONSOLE_PASSWORD: 'p' });
  expect(contextOptions(demo).httpCredentials).toEqual({ username: 'presenter', password: 'p', origin: 'https://mail.demo.bproton.com' });
  expect(resolveTarget({ SHOWCASE_TARGET: 'demo' }).consoleGate).toBeNull();
});

test('the Demo operator checks the stack first and quotes what it is given', () => {
  expect(shellQuote("O'Neill")).toBe(String.raw`'O'\''Neill'`);
  for (const action of ['read', 'publish', 'sync', 'find'] as const) {
    const [strict, guard] = demoCommands(action, 'x');
    expect(strict).toBe('set -eu');
    expect(guard).toContain('io.idambox.stack');
    expect(guard).toContain('= demo ]');
  }
  const find = demoCommands('find', "a'b").at(-1)!;
  expect(find).toMatch(/^docker exec midpoint sh -c '.*' 'a'\\''b'$/);
  expect(find).not.toContain('MIDPOINT_SCIM_TOKEN=');
  const publish = demoCommands('publish', snapshot).join('\n');
  expect(publish).toContain(Buffer.from(snapshot, 'utf8').toString('base64'));
  expect(publish).toContain('bash docker/midpoint/hr-publish.sh');
  expect(publish).not.toContain('Østergaard');
});
