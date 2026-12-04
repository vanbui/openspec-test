import path from "node:path";
import { constants, promises as fs } from "node:fs";
import { execFileSync } from "node:child_process";
import type { Mailer } from "../../src/platform/mailer/service";
import { assertFixtureGate } from "./gates";

/** An explicit per-call local delivery seam. No global transport is replaced. */
export function localExamMailer(receive: (link: string) => Promise<void>): Mailer {
  assertFixtureGate();
  return { async send(message) {
    assertFixtureGate();
    const link = message.text?.match(/http:\/\/localhost\/exam\/[A-Za-z0-9_-]{43}(?=\s|$)/)?.[0];
    if (!link) throw new Error("FIXTURE_LINK_INVALID");
    await receive(link);
    return { ok: true, provider: "stub" };
  } };
}

/** Reject symlink/reparse traversal, even when its eventual destination is inside the checkout. */
export async function containedPath(root: string, input: string): Promise<string> {
  assertFixtureGate();
  const base = await fs.realpath(root), target = path.resolve(base, input), relative = path.relative(base, target);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative)) throw new Error("FIXTURE_PATH_REFUSED");
  let cursor = base;
  for (const part of relative.split(path.sep)) {
    cursor = path.join(cursor, part);
    const stat = await fs.lstat(cursor).catch(error => { if (error.code === "ENOENT") return null; throw error; });
    if (stat?.isSymbolicLink()) throw new Error("FIXTURE_PATH_REFUSED");
  }
  return target;
}

/** Raw links are optional. On Windows refuse until equivalent private ACL creation is supported. */
export async function privateLinkOutput(root: string, filename: string): Promise<{ read: () => Promise<string | null>; write: (link: string) => Promise<void> }> {
  assertFixtureGate();
  if (process.platform === "win32") throw new Error("FIXTURE_PRIVATE_OUTPUT_UNSUPPORTED");
  const target = await containedPath(root, filename);
  try { execFileSync("git", ["check-ignore", "--quiet", "--", path.relative(root, target)], { cwd: root, stdio: "ignore" }); }
  catch { throw new Error("FIXTURE_OUTPUT_NOT_IGNORED"); }
  const parent = await fs.stat(path.dirname(target));
  if ((parent.mode & 0o077) !== 0 || parent.uid !== process.getuid?.()) throw new Error("FIXTURE_OUTPUT_NOT_PRIVATE");
  const open = async (flags: number) => {
    await containedPath(root, filename);
    const handle = await fs.open(target, flags | constants.O_NOFOLLOW, 0o600);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) {
      await handle.close(); throw new Error("FIXTURE_OUTPUT_NOT_PRIVATE");
    }
    return handle;
  };
  return {
    async read() {
      assertFixtureGate();
      let handle;
      try { handle = await open(constants.O_RDONLY); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; }
      try {
        if ((await handle.stat()).size > 200) throw new Error("FIXTURE_LINK_INVALID");
        const link = await handle.readFile("utf8");
        if (!/^http:\/\/localhost\/exam\/[A-Za-z0-9_-]{43}$/.test(link)) throw new Error("FIXTURE_LINK_INVALID");
        return link;
      } finally { await handle.close(); }
    },
    async write(link) {
      assertFixtureGate();
      if (!/^http:\/\/localhost\/exam\/[A-Za-z0-9_-]{43}$/.test(link)) throw new Error("FIXTURE_LINK_INVALID");
      const handle = await open(constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL);
      try { await handle.writeFile(link); await handle.sync(); } finally { await handle.close(); }
    },
  };
}

/** Suppress framework and driver diagnostics that may embed credentials or request text. */
export async function quietFixtureOperation<T>(operation: () => Promise<T>): Promise<T> {
  assertFixtureGate();
  const stdout = process.stdout.write, stderr = process.stderr.write;
  const discard = ((_chunk: unknown, encoding?: unknown, callback?: unknown) => {
    const done = typeof encoding === "function" ? encoding : callback;
    if (typeof done === "function") done();
    return true;
  }) as typeof process.stdout.write;
  process.stdout.write = discard; process.stderr.write = discard;
  try { return await operation(); }
  finally { process.stdout.write = stdout; process.stderr.write = stderr; }
}
