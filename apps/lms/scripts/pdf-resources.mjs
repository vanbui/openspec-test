import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { cpSync, mkdirSync } from 'node:fs';
/** Copy only installed, pinned browser resources into the deployment's public tree. */
export function preparePdfResources(appRoot) {
  const require = createRequire(join(appRoot, 'package.json'));
  const source = dirname(require.resolve('pdfjs-dist/package.json'));
  const target = join(appRoot, 'public/pdfjs');
  mkdirSync(target, { recursive: true });
  cpSync(join(source, 'build/pdf.worker.min.mjs'), join(target, 'pdf.worker.min.mjs'));
  for (const name of ['cmaps', 'standard_fonts', 'wasm']) cpSync(join(source, name), join(target, name), { recursive: true });
}
