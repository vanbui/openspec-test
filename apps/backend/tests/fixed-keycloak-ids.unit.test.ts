import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { DEVELOPMENT_FIXTURE_SUBJECTS } from "../src/keycloak/development-fixture-subjects";

// Compiled to .tmp/tests-dist/tests.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const repoRoot = path.resolve(backendDir, "..", "..");
const readJson = <T>(file: string): T => JSON.parse(readFileSync(path.join(repoRoot, file), "utf8")) as T;

type RealmUser = { id?: string; username: string; email?: string; serviceAccountClientId?: string };
type Persona = { keycloakId: string; username: string; email: string };

/*
 * The fixed Keycloak user ids are one namespace across the workstreams: the local realm import and
 * DEVELOPMENT_FIXTURE_SUBJECTS (CSRM's people from …5e01, LMS's from …5e11) and the demo's personas
 * (docker/showcase/personas.json; a demo-only persona from …5e21). A person keeps one id everywhere, and
 * an id never names two people, so no database or realm that meets two of these sets can merge them.
 */
test("a fixed Keycloak user id names one person across the realm, the fixture subjects and the demo personas", () => {
  const realm = readJson<{ users: RealmUser[] }>("docker/keycloak/import/idambox-realm.json");
  const { personas } = readJson<{ personas: Persona[] }>("docker/showcase/personas.json");
  const entries: Array<{ id: string; person: string }> = [
    ...realm.users
      .filter((user) => !user.serviceAccountClientId && typeof user.id === "string")
      .map((user) => ({ id: user.id as string, person: (user.email ?? user.username).toLowerCase() })),
    ...Object.entries(DEVELOPMENT_FIXTURE_SUBJECTS).map(([email, id]) => ({ id, person: email.toLowerCase() })),
    ...personas.map((persona) => ({ id: persona.keycloakId, person: persona.email.toLowerCase() })),
  ];
  assert.ok(entries.length > 0);

  const peopleById = new Map<string, Set<string>>();
  const idsByPerson = new Map<string, Set<string>>();
  for (const { id, person } of entries) {
    peopleById.set(id, (peopleById.get(id) ?? new Set<string>()).add(person));
    idsByPerson.set(person, (idsByPerson.get(person) ?? new Set<string>()).add(id));
  }
  const shared = [...peopleById].filter(([, people]) => people.size > 1).map(([id, people]) => `${id}: ${[...people].sort().join(", ")}`);
  const split = [...idsByPerson].filter(([, ids]) => ids.size > 1).map(([person, ids]) => `${person}: ${[...ids].sort().join(", ")}`);

  assert.deepEqual(shared, [], "a fixed Keycloak id names more than one person");
  assert.deepEqual(split, [], "a person has more than one fixed Keycloak id");
});
