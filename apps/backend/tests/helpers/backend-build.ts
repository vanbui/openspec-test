import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

/*
 * One compile per run. `compileStrapi` type-checks and emits the whole backend, and every test file runs in its own
 * process, so without this each of them repeats it. The first file compiles and leaves a stamp; the next ones reuse
 * `dist` while both the compiler's inputs and `dist` itself are what the stamp describes. Anything else compiles.
 */

export type CompiledBackend = { appDir: string; distDir: string };
type Compile = (options: { appDir: string }) => Promise<{ appDir: string; distDir: string | undefined }>;

/** What the backend's tsconfig.json leaves out, plus what no compile or seed reads. */
const SKIPPED_DIRECTORIES = new Set(["node_modules", "build", "dist", ".cache", ".tmp", ".strapi", "public"]);
const SKIPPED_PATHS = new Set([path.join("src", "admin"), path.join("src", "plugins")]);
const INPUT = /\.(?:ts|js|json)$/;

async function filesUnder(root: string, accepts: (relative: string) => boolean, relative = ""): Promise<string[]> {
  const entries = await readdir(path.join(root, relative), { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const child = path.join(relative, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED_DIRECTORIES.has(entry.name) || SKIPPED_PATHS.has(child) ? [] : filesUnder(root, accepts, child);
    }
    return accepts(child) ? [child] : [];
  }));
  return nested.flat().sort();
}

/** The content of every file the compiler or the seed reads. */
async function digestInputs(appDir: string): Promise<string> {
  const files = await filesUnder(appDir, (file) => INPUT.test(file) && !/\.test\./.test(file));
  const contents = await Promise.all(files.map((file) => readFile(path.join(appDir, file))));
  const hash = createHash("sha256");
  files.forEach((file, index) => hash.update(`${file}\0${contents[index].length}\0`).update(contents[index]));
  return hash.digest("hex");
}

/** Every output file with its size and write time, so a build by anything else is noticed. */
async function fingerprintOutputs(distDir: string): Promise<string> {
  const files = await filesUnder(distDir, () => true);
  const stats = await Promise.all(files.map((file) => stat(path.join(distDir, file))));
  const hash = createHash("sha256");
  files.forEach((file, index) => hash.update(`${file}\0${stats[index].size}\0${stats[index].mtimeMs}\0`));
  return hash.digest("hex");
}

const compiledHere = new Map<string, Promise<CompiledBackend & { inputs: string }>>();

async function compile(appDir: string, compileStrapi: Compile): Promise<CompiledBackend & { inputs: string }> {
  const stampFile = path.join(appDir, ".tmp", "compiled-backend.json");
  const distDir = path.join(appDir, "dist");
  const inputs = await digestInputs(appDir);
  const stamp = await readFile(stampFile, "utf8").then((text) => JSON.parse(text) as { inputs?: string; outputs?: string }).catch(() => null);
  if (stamp?.inputs === inputs && stamp.outputs === await fingerprintOutputs(distDir).catch(() => null)) return { appDir, distDir, inputs };

  const compiled = await compileStrapi({ appDir });
  if (compiled.distDir !== distDir) throw new Error(`BACKEND_DIST_ELSEWHERE: ${compiled.distDir}`);
  await mkdir(path.dirname(stampFile), { recursive: true });
  const pending = `${stampFile}.${process.pid}`;
  await writeFile(pending, JSON.stringify({ inputs, outputs: await fingerprintOutputs(distDir) }));
  await rename(pending, stampFile);
  return { appDir, distDir, inputs };
}

/** The compiled backend of `appDir`, compiled at most once for the same source. `inputs` identifies that source. */
export function compileBackendOnce(appDir: string, compileStrapi: Compile): Promise<CompiledBackend & { inputs: string }> {
  const key = path.resolve(appDir);
  let compiled = compiledHere.get(key);
  if (!compiled) {
    compiled = compile(key, compileStrapi);
    compiledHere.set(key, compiled);
    compiled.catch(() => compiledHere.delete(key));
  }
  return compiled;
}
