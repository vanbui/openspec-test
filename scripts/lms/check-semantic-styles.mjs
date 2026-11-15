import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSemanticStyles, ignoredDirectories, sourceExtensions, themeDefinitions } from '../../packages/eslint-config/semantic-styles.mjs';

const repository = fileURLToPath(new URL('../../', import.meta.url));
try {
  if (process.argv.slice(2).some(arg => arg !== '--stdin') || process.argv.length > 3) throw new Error('Usage: check-semantic-styles.mjs [--stdin]');
  const require = createRequire(resolve(repository, 'apps/csrm/package.json'));
  const ts = require('typescript');
  const fixture = process.argv[2] === '--stdin';
  const files = fixture ? JSON.parse(readFileSync(0, 'utf8')) : {};
  const applications = {};
  const visit = directory => {
    if (lstatSync(resolve(repository, directory)).isSymbolicLink()) throw new Error('Symbolic source directory refused');
    for (const entry of readdirSync(resolve(repository, directory), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      // Never open environment files, dependency trees or generated build outputs.
      if (entry.name.startsWith('.') || ignoredDirectories.includes(entry.name)) continue;
      const file = `${directory}/${entry.name}`;
      if (entry.isSymbolicLink()) throw new Error('Symbolic source file refused');
      if (entry.isDirectory()) visit(file);
      else if (sourceExtensions.includes(extname(file)) && !/\.(?:test|spec)\.[^.]+$|\.d\.(?:ts|mts|cts)$/.test(file)) files[file] = readFileSync(resolve(repository, file), 'utf8');
    }
  };
  if (!fixture) {
    for (const app of ['csrm', 'lms']) {
      const directory = `apps/${app}`;
      applications[app] = existsSync(resolve(repository, directory)) ? 'present' : 'absent';
      if (applications[app] === 'present') visit(directory);
    }
    for (const file of Object.keys(themeDefinitions)) files[file] = readFileSync(resolve(repository, file), 'utf8');
  }
  const result = checkSemanticStyles(files, ts);
  for (const { file, line, literal, rule } of result.diagnostics) process.stderr.write(`${file}:${line}: ${rule}: ${JSON.stringify(literal)}\n`);
  const { diagnostics, ...summary } = result;
  process.stdout.write(`${JSON.stringify({ mode: fixture ? 'fixture' : 'repository', ...summary, roots: fixture ? undefined : applications })}\n`);
  process.exitCode = result.violations ? 1 : 0;
} catch (error) {
  process.stderr.write(error.message === 'No CSRM feature files scanned' ? `${error.message}\n` : 'Semantic style check failed: invalid input, unavailable compiler or unreadable source\n');
  process.exitCode = 1;
}
