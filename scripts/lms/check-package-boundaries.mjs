import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { extname, resolve, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import config from '../../packages/eslint-config/index.mjs';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const packageRoot = file => file.split('/').slice(0, 2).join('/');

function tokens(source) {
  // Keep quoted text opaque so comments and example strings cannot create imports.
  const pattern = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[\w$]+|[^\s]/y;
  let offset = 0;
  const scan = (interpolation = false) => {
    const result = [];
    let braces = 0;
    while (offset < source.length) {
      const start = offset;
      const line = source.slice(0, start).split('\n').length;
      if (source[offset] === '`') {
        offset++;
        const nested = [];
        while (offset < source.length && source[offset] !== '`') {
          if (source[offset] === '\\') offset += 2;
          else if (source.slice(offset, offset + 2) === '${') {
            offset += 2;
            nested.push(...scan(true));
          } else offset++;
        }
        offset++;
        result.push({ value: source.slice(start, offset), line }, ...nested);
        continue;
      }
      pattern.lastIndex = offset;
      const [value] = pattern.exec(source);
      offset += value.length;
      if (/^\s|^\/\/|^\/\*/.test(value)) continue;
      if (interpolation && value === '}' && braces === 0) return result;
      if (value === '{') braces++;
      if (value === '}') braces--;
      result.push({ value, line });
    }
    return result;
  };
  return scan();
}

function literal(token) {
  if (!token || !/^["'`]/.test(token.value)) return null;
  // Escape spellings and interpolations are refused rather than partially resolved.
  if (token.value.includes('\\') || token.value.includes('${')) return null;
  return token.value.slice(1, -1);
}

/** Check repository-relative source/config bytes without executing package code. */
export function checkPackageBoundaries(files, applicationNames = []) {
  const diagnostics = [];
  const apps = new Set(applicationNames);
  const report = (file, rule, line = 1) => {
    if (config.rules[rule] !== 'error') throw new Error('Unknown boundary rule');
    diagnostics.push({ file, line, rule });
  };
  const inspect = (file, specifier, line = 1) => {
    const normalized = specifier.replaceAll('\\', '/');
    const target = normalized.startsWith('.')
      ? posix.normalize(posix.join(posix.dirname(file), normalized)) : normalized;
    if (/(^|\/)apps(?:\/|$)/.test(target)
      || [...apps].some(name => target === name || target.startsWith(`${name}/`))
      || /^(?:@csrm|@lms|@backend)\//.test(target)) {
      report(file, 'applicationImports', line);
    } else if (/^(?:@\/|~\/|#|src\/)/.test(target)) {
      report(file, 'consumerAliases', line);
    } else if (/(^|\/)node_modules(?:\/|$)/.test(target)) {
      report(file, 'foreignDependencyTrees', line);
    } else if (/(^|\/)(?:generated|__generated__)(?:\/|$)/.test(target)
      || /(?:^|\/)schema\.d\.(?:ts|mts|cts)$/.test(target)) {
      report(file, 'generatedConsumerSchemas', line);
    } else if (normalized.startsWith('.') && target !== packageRoot(file) && !target.startsWith(`${packageRoot(file)}/`)) {
      report(file, 'applicationImports', line);
    } else if (/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(target) && !target.startsWith('node:')) {
      report(file, 'applicationImports', line);
    }
  };
  const inspectValues = (file, value, relativePaths = false) => {
    if (typeof value === 'string') {
      const target = value.replace(/^(?:file|link|workspace):/, '');
      inspect(file, relativePaths && !/^(?:[./]|[a-z]+:)/i.test(target) ? `./${target}` : target);
    } else if (Array.isArray(value)) value.forEach(item => inspectValues(file, item, relativePaths));
    else if (value && typeof value === 'object') Object.values(value).forEach(item => inspectValues(file, item, relativePaths));
  };

  for (const [file, source] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^packages\/[^/]+\//.test(file) || file.includes('..') || file.includes('\\')) {
      throw new Error('Expected repository-relative package files');
    }
    if (file.endsWith('.json')) {
      const data = JSON.parse(source);
      if (file.endsWith('/package.json')) {
        for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
          for (const [name, version] of Object.entries(data[field] ?? {})) {
            inspect(file, name);
            inspectValues(file, version);
          }
        }
        inspectValues(file, data.imports);
        inspectValues(file, data.exports);
      } else {
        inspectValues(file, data.extends);
        inspectValues(file, data.references, true);
        inspectValues(file, data.compilerOptions?.paths, true);
        if (data.compilerOptions?.baseUrl) inspectValues(file, data.compilerOptions.baseUrl, true);
        inspectValues(file, data.files, true);
        inspectValues(file, data.include, true);
        inspectValues(file, data.compilerOptions?.typeRoots, true);
        inspectValues(file, data.compilerOptions?.types);
      }
      continue;
    }
    if (!config.sourceExtensions.includes(extname(file))) continue;
    const stream = tokens(source);
    for (let index = 0; index < stream.length; index++) {
      const token = stream[index];
      const next = stream[index + 1];
      if ((token.value === 'from' || token.value === 'import') && literal(next) !== null) {
        inspect(file, literal(next), token.line);
      } else if ((token.value === 'from' || token.value === 'import') && /^["'`]/.test(next?.value ?? '')) {
        report(file, 'nonliteralModuleLoads', token.line);
      }
      let argumentIndex;
      if (['import', 'require'].includes(token.value) && next?.value === '(') argumentIndex = index + 2;
      if (token.value === 'require' && next?.value === '.'
        && stream[index + 2]?.value === 'resolve' && stream[index + 3]?.value === '(') argumentIndex = index + 4;
      if (argumentIndex !== undefined) {
        const specifier = literal(stream[argumentIndex]);
        if (specifier === null || ![')', ','].includes(stream[argumentIndex + 1]?.value)) {
          report(file, 'nonliteralModuleLoads', token.line);
        } else inspect(file, specifier, token.line);
      }
    }
  }
  return diagnostics;
}

function run(args) {
  if (args.length !== 0 && (args.length !== 2 || args[0] !== '--package'
    || !/^packages\/[^/.][^/]*$/.test(args[1]))) {
    throw new Error('Usage: node scripts/lms/check-package-boundaries.mjs [--package packages/<name>]');
  }
  const files = {};
  let packageCount = 0;
  let sourceCount = 0;
  const visit = directory => {
    for (const entry of readdirSync(resolve(repository, directory), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('.') || config.ignoredDirectories.includes(entry.name)) continue;
      const file = `${directory}/${entry.name}`;
      if (entry.isSymbolicLink()) throw new Error(`Symbolic link refused: ${file}`);
      if (entry.isDirectory()) visit(file);
      else if (config.sourceExtensions.includes(extname(file)) || entry.name.endsWith('.json')) {
        files[file] = readFileSync(resolve(repository, file), 'utf8');
        sourceCount++;
      }
    }
  };
  const packages = args.length ? [args[1]] : readdirSync(resolve(repository, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.')).map(entry => `packages/${entry.name}`);
  for (const directory of packages) {
    if (lstatSync(resolve(repository, directory)).isSymbolicLink()) throw new Error('Symbolic package refused');
    JSON.parse(readFileSync(resolve(repository, directory, 'package.json'), 'utf8'));
    packageCount++;
    visit(directory);
  }
  if (packageCount === 0 || sourceCount === 0) throw new Error('No package files discovered');
  const applicationNames = readdirSync(resolve(repository, 'apps'), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => JSON.parse(readFileSync(resolve(repository, 'apps', entry.name, 'package.json'), 'utf8')).name);
  const diagnostics = checkPackageBoundaries(files, applicationNames);
  for (const { file, line, rule } of diagnostics) process.stderr.write(`${file}:${line}: ${rule}\n`);
  process.stdout.write(`${JSON.stringify({ packages: packageCount, files: sourceCount, violations: diagnostics.length })}\n`);
  return diagnostics.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = run(process.argv.slice(2));
  } catch (error) {
    // Never include source contents, module specifiers or filesystem error messages.
    process.stderr.write(error.message.startsWith('Usage:') ? `${error.message}\n` : 'Package boundary check failed: invalid input or unreadable package files\n');
    process.exitCode = 1;
  }
}
