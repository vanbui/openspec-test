import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The Showcase targets, each a named set of URLs under one domain (03-CONTEXT D-02). Nothing else in the suite
 * names a host. The domains match `STACK_DOMAINS` in docker/showcase/lib.mjs.
 */
export const TARGET_DOMAINS = Object.freeze({ local: 'idambox.localhost', demo: 'demo.bproton.com' });
export type TargetName = keyof typeof TARGET_DOMAINS;

export type Target = {
  name: TargetName;
  csrm: string;
  auth: string;
  mail: string;
  /** The local edge signs with its own internal CA, which a fresh browser does not trust. */
  ignoreHTTPSErrors: boolean;
  /** The Demo environment's console gate in front of Mailpit (05-CONTEXT D-05, D-12); none locally. */
  consoleGate: { username: string; password: string } | null;
};

export const REPOSITORY_ROOT = path.resolve(__dirname, '../../../../..');

export function resolveTarget(environment: Record<string, string | undefined>): Target {
  const name = environment.SHOWCASE_TARGET ?? 'local';
  if (!Object.hasOwn(TARGET_DOMAINS, name)) throw new Error(`showcase: SHOWCASE_TARGET must be one of ${Object.keys(TARGET_DOMAINS).join(', ')}`);
  const domain = TARGET_DOMAINS[name as TargetName];
  return {
    name: name as TargetName,
    csrm: `https://csrm.${domain}`,
    auth: `https://auth.${domain}`,
    mail: `https://mail.${domain}`,
    ignoreHTTPSErrors: name === 'local',
    consoleGate: name === 'demo' && environment.SHOWCASE_CONSOLE_USER && environment.SHOWCASE_CONSOLE_PASSWORD
      ? { username: environment.SHOWCASE_CONSOLE_USER, password: environment.SHOWCASE_CONSOLE_PASSWORD }
      : null,
  };
}

/** Browser context options for a target, for the config and for contexts a scenario opens itself. */
export function contextOptions(target: Target) {
  // The gate's credentials go to the mail origin only, never to CSRM or Keycloak.
  const gate = target.consoleGate ? { httpCredentials: { ...target.consoleGate, origin: target.mail } } : {};
  return { baseURL: target.csrm, ignoreHTTPSErrors: target.ignoreHTTPSErrors, viewport: { width: 1440, height: 900 }, ...gate };
}

/** Names the variable, never its value. */
export function requiredSecret(environment: Record<string, string | undefined>, key: string): string {
  const value = environment[key];
  if (!value) throw new Error(`showcase: ${key} is not set; run the suite through node docker/showcase/showcase.mjs scenarios`);
  return value;
}

export type Persona = { username: string; displayName: string; roles: string[] };

/** The Demo personas bootstrap links (docker/showcase/personas.json). */
export function persona(username: string): Persona {
  const file = path.join(REPOSITORY_ROOT, 'docker/showcase/personas.json');
  const { personas } = JSON.parse(readFileSync(file, 'utf8')) as { personas: Persona[] };
  const found = personas.find((candidate) => candidate.username === username);
  if (!found) throw new Error(`showcase: ${username} is not a Demo persona`);
  return found;
}

/** Lower-case letters and digits, so it fits a username, an email and a record title. */
export function runId(random: (size: number) => Uint8Array = randomBytes): string {
  const suffix = [...random(4)].map((byte) => (byte % 36).toString(36)).join('');
  return `${Date.now().toString(36)}${suffix}`;
}

/** A password for a person created in the run. Upper, lower, digit and symbol, so any usual policy accepts it. */
export function runPassword(random: (size: number) => Uint8Array = randomBytes): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `Sc9!${[...random(20)].map((byte) => alphabet[byte % alphabet.length]).join('')}`;
}
