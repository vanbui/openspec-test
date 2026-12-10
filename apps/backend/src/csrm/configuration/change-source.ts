import { AsyncLocalStorage } from "node:async_hooks";

import type { ChangeOperator, ChangeSystemSource } from "./change-entry";

/*
 * Phase 22 (22-11; D-08, D-26; the pilot's ruling P22-E1 item 7): who made a change the change log records outside
 * CSRM's own operations.
 *
 * - `runWithChangeSource(source, fn)` names the system source of every write `fn` makes (the bootstrap runs its seed
 *   block inside `runWithChangeSource("seed", …)`); `currentChangeSource()` reads it, or null outside any scope.
 * - `adminPanelOperator(strapi)` is the Strapi administration user of the current request, when the request carries an
 *   admin-panel session (`state.auth.strategy.name` `admin` or `admin-token` with `state.user`, as Strapi's admin
 *   strategies set it), else null. CSRM's own identity never sets `state.user` (it sets `state.idamboxUser`), so a CSRM
 *   request never reads as the panel. The role-change and reference-change recorders read the session here alike.
 *
 * The scope is held under a process-wide symbol, as grant-cache.ts holds its cache, so every loaded copy of this module
 * (the served build and a test's direct import of a seed) reads the same scope.
 */

const SOURCE_SLOT = Symbol.for("idambox.csrm.changeSource");
const ADMIN_STRATEGIES: ReadonlySet<string> = new Set(["admin", "admin-token"]);

type SourceHost = { [SOURCE_SLOT]?: AsyncLocalStorage<ChangeSystemSource> };

function sourceStorage(): AsyncLocalStorage<ChangeSystemSource> {
  const host = globalThis as SourceHost;
  host[SOURCE_SLOT] ??= new AsyncLocalStorage<ChangeSystemSource>();
  return host[SOURCE_SLOT];
}

/** Runs `fn` with every write inside it attributed to the system source `source`. */
export function runWithChangeSource<T>(source: ChangeSystemSource, fn: () => T): T {
  return sourceStorage().run(source, fn);
}

/** The system source the current write runs under, or null outside any `runWithChangeSource` scope. */
export function currentChangeSource(): ChangeSystemSource | null {
  return sourceStorage().getStore() ?? null;
}

type RequestState = {
  auth?: { strategy?: { name?: unknown } | null } | null;
  user?: { id?: unknown; firstname?: unknown; lastname?: unknown; username?: unknown; email?: unknown } | null;
};
type RequestContextHost = { requestContext?: { get?: () => { state?: RequestState } | undefined } };

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * The administration user making the current request in the Strapi admin panel (or with an admin token), as the change
 * log names an identity-platform operator: `{ id, name, email }`, the name the trimmed first and last name, else the
 * username, else the email. Null for any other request, and outside a request.
 */
export function adminPanelOperator(strapi: unknown): ChangeOperator | null {
  const state = (strapi as RequestContextHost | null)?.requestContext?.get?.()?.state;
  const strategy = state?.auth?.strategy?.name;
  const user = state?.user;
  if (typeof strategy !== "string" || !ADMIN_STRATEGIES.has(strategy) || user === null || typeof user !== "object") return null;
  const id = typeof user.id === "number" || typeof user.id === "string" ? user.id : null;
  if (id === null) return null;
  const email = text(user.email);
  const name = [text(user.firstname), text(user.lastname)].filter((part) => part !== "").join(" ") || text(user.username) || email;
  if (name === "") return null;
  return { id, name, email: email === "" ? null : email };
}
