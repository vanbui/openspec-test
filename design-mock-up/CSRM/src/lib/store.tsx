'use client';

import * as React from 'react';
import { createSeed } from './seed';
import { personas } from './seed-reference';
import type { DB, Persona, PersonaKey, Person } from './types';

/*
  In-memory mock store. State lives in this module and is mirrored to
  localStorage so a refresh keeps the demo where you left it. "Reset demo"
  in the account menu restores the seed.
*/

const BASE_KEY = 'csrm-mockup-v1';
/*
  A tab can keep its own copy of the demo: set sessionStorage 'mock-sandbox'
  to any name and that tab reads and writes its own key, so two tabs can show
  different roles side by side. Without it every tab shares one demo.
*/
function storageKey() {
  try {
    const ns = window.sessionStorage.getItem('mock-sandbox');
    return ns ? `${BASE_KEY}-${ns}` : BASE_KEY;
  } catch {
    return BASE_KEY;
  }
}

type State = { db: DB; persona: PersonaKey; signedIn: boolean };

const fresh = (): State => ({ db: structuredClone(createSeed()), persona: 'requestor', signedIn: false });

let state: State | null = null;
const serverState = fresh();
const listeners = new Set<() => void>();

function load(): State {
  if (state) return state;
  try {
    const raw = window.localStorage.getItem(storageKey());
    state = raw ? (JSON.parse(raw) as State) : fresh();
  } catch {
    state = fresh();
  }
  return state!;
}

function save() {
  try {
    window.localStorage.setItem(storageKey(), JSON.stringify(state));
  } catch {
    /* private window or storage blocked: the demo still works in memory */
  }
}

function set(next: State) {
  state = next;
  save();
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function useStoreState() {
  return React.useSyncExternalStore(subscribe, load, () => serverState);
}

const emptySubscribe = () => () => {};
/** True once the client has taken over (localStorage read), false during SSR and hydration */
export function useHydrated() {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function useDB(): DB {
  return useStoreState().db;
}

export function useSession(): {
  persona: Persona;
  me: Person;
  signedIn: boolean;
  isAnalyst: boolean;
} {
  const s = useStoreState();
  const persona = personas.find((p) => p.key === s.persona) ?? personas[0];
  const me = s.db.people.find((p) => p.id === persona.personId)!;
  return { persona, me, signedIn: s.signedIn, isAnalyst: me.role === 'analyst' };
}

/** Apply a change to a copy of the data. The function may mutate its argument. */
export function mutate(fn: (draft: DB) => void) {
  const cur = load();
  const draft = structuredClone(cur.db);
  fn(draft);
  set({ ...cur, db: draft });
}

export function useMutate() {
  return mutate;
}

export function signIn(key: PersonaKey) {
  set({ ...load(), persona: key, signedIn: true });
}

export function switchPersona(key: PersonaKey) {
  set({ ...load(), persona: key });
}

export function signOut() {
  set({ ...load(), signedIn: false });
}

export function resetDemo() {
  const cur = load();
  set({ ...fresh(), persona: cur.persona, signedIn: cur.signedIn });
  // Unfinished decisions on the Decision desk belong to the old data
  try {
    window.sessionStorage.removeItem('csrm-decision-drafts');
  } catch {}
}

/** Next id for new records */
export function nextSeq(db: DB) {
  db.seq += 1;
  return db.seq;
}
