import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { copyFileSync, mkdirSync, readdirSync, renameSync } from 'node:fs';

/**
 * Each file lands by rename. `next typegen` and `next build` load the config at the same time under
 * Turborepo, and two plain copies of one file make the later one fail with EEXIST.
 */
function copyFile(source, target) {
  const partial = `${target}.${process.pid}.tmp`;
  copyFileSync(source, partial);
  renameSync(partial, target);
}

function copyDirectory(source, target) {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const copy = entry.isDirectory() ? copyDirectory : copyFile;
    copy(join(source, entry.name), join(target, entry.name));
  }
}

/** Copy only installed, pinned browser resources into the deployment's public tree. */
export function preparePdfResources(appRoot) {
  const require = createRequire(join(appRoot, 'package.json'));
  const source = dirname(require.resolve('pdfjs-dist/package.json'));
  const target = join(appRoot, 'public/pdfjs');
  mkdirSync(target, { recursive: true });
  copyFile(join(source, 'build/pdf.worker.min.mjs'), join(target, 'pdf.worker.min.mjs'));
  for (const name of ['cmaps', 'standard_fonts', 'wasm']) copyDirectory(join(source, name), join(target, name));
}
