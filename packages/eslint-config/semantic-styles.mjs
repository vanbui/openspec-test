import { extname, posix } from 'node:path';

// Exact definitions only. Application CSS, components and helpers have no exemption.
export const themeDefinitions = Object.freeze({
  'packages/design-tokens/bproton.css': 'Preserved BProton theme values and typography.',
  'packages/design-tokens/semantic.css': 'Shared semantic token and Tailwind theme mappings.',
  'packages/design-tokens/edbright.css': 'EdBright theme values and fallback typography.',
  'packages/design-tokens/theme.mjs': 'Build-time selection of the declared themes.',
});

export const sourceExtensions = Object.freeze(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.css', '.html']);
// Dependency/build outputs are not source. Test/spec files are assertions, not shipped styles.
export const ignoredDirectories = Object.freeze(['node_modules', '.git', '.next', 'dist', 'build', 'coverage', 'test-results', 'playwright-report']);
export function isFeatureFile(file) {
  // The PDF reader's worker and resources are copied from the pinned dependency at build time; they are not feature code.
  if (file.startsWith('apps/lms/public/pdfjs/')) return false;
  return /^apps\/(csrm|lms)\//.test(file) && sourceExtensions.includes(extname(file))
    && !/\.(?:test|spec)\.[^.]+$|\.d\.(?:ts|mts|cts)$/.test(file);
}

// LMS design contract (UIX-17, 11-UI-SPEC "Guard"). These checks apply to apps/lms/src only, so CSRM's result
// cannot change. Each exception names its file and the reason it may break the rule.
export const lmsContractRoot = 'apps/lms/src/';
export const lmsHeadingOwners = Object.freeze({
  'apps/lms/src/components/page/page-header.tsx': 'PageHeader renders the one h1 of every application route.',
  'apps/lms/src/components/shell/public-frame.tsx': 'PublicFrame owns the h1 of public pages that have no PageHeader.',
});
export const lmsStateOwners = Object.freeze({
  'apps/lms/src/features/shell/states.tsx': 'The server-safe StatePanel family members and LiveMessage.',
  'apps/lms/src/features/shell/state-panel.tsx': 'The interactive StatePanel family members.',
  'apps/lms/src/components/form/field.tsx': 'Field announces a submit-time error on its own message.',
  'apps/lms/src/app/(protected)/error.tsx': 'MembershipNotice is the shell banner for a failed enrolment check, not a page state.',
  'apps/lms/src/features/enrolment/enrolment-form.tsx': 'The enrolment confirmation is a success message that takes focus, not a failure state.',
  'apps/lms/src/features/enrolment/family-form.tsx': 'The family enrolment confirmation is a success message that takes focus, not a failure state (UI20-11).',
});
// Primitives (Alert and the form controls) own their roles too.
const lmsPrimitiveRoot = 'apps/lms/src/components/ui/';
// Inherited Phase 5 geometry that has no token. Empty at 2026-11-26: no LMS file uses an arbitrary px utility.
export const lmsPxAllowlist = Object.freeze({});
const lmsWeight = /(?:^|[\s:!])(font-(?:semibold|bold|extrabold|black)|font-\[[^\]]*\])(?=$|[\s!])/g;
const lmsSize = /(?:^|[\s:!])(text-(?:xs|sm|base|lg|xl|[2-9]xl)|text-\[[^\]]*\])(?=$|[\s!])/g;
const lmsPx = /(?:^|[\s:!])(-?[a-z][\w-]*-\[-?[\d.]+px\])(?=$|[\s!])/g;
function lmsUtilities(text) {
  const matches = [];
  for (const [pattern, rule] of [[lmsWeight, 'lms-font-weight'], [lmsSize, 'lms-text-size'], [lmsPx, 'lms-arbitrary-px']]) {
    for (const match of text.matchAll(pattern)) matches.push({ literal: match[1], rule });
  }
  return matches;
}
function lmsDeclaration(property, value) {
  const name = property.toLowerCase();
  if (name !== 'font-size' && name !== 'font-weight') return null;
  const trimmed = value.trim();
  if (name === 'font-weight' && /(?:^|\s)(?:bold|bolder|[6-9]\d\d)(?:\s|$)/.test(trimmed)) return 'lms-font-weight';
  if (/var\(--/.test(trimmed) || /^(?:inherit|initial|unset|revert)$/.test(trimmed)) return null;
  return name === 'font-size' ? 'lms-css-font-size' : 'lms-css-font-weight';
}

const palette = '(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)';
const utility = '(?:bg|text|decoration|border(?:-[xysetblr])?|divide|outline|ring(?:-offset)?|shadow|inset-shadow|inset-ring|accent|caret|fill|stroke|from|via|to)';
const paletteUtility = new RegExp(`(?:^|[\\s:!])(${utility}-(?:${palette}-(?:50|[1-9]00|950)|black|white)(?:/[^\\s]+)?)(?=$|[\\s!])`, 'g');
const hex = /#[\da-f]{3,8}\b/gi;
const colourFunction = /\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\((?!\s*var\(--)[^)]*\)/gi;
const arbitrary = new RegExp(`(?:^|[\\s:!])(${utility})-\\[([^\\]]*)\\]`, 'g');
const fragment = new RegExp(`(?:^|[\\s:!])${utility}-(?:\\$\\{|\\[?[^\\s]*\\$\\{)`, 'g');
const colourProperty = /^(?:color|background(?:-color)?|border(?:-[\w-]+)?|outline(?:-color)?|fill|stroke|caret-color|accent-color|text-decoration-color|box-shadow|text-shadow|--[\w-]+)$/;
const colourNames = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen').split(' '));
function namedColours(text) {
  // Token names and URLs are not colour literals. Fallback values remain visible to inspection.
  return [...text.replace(/--[\w-]+|url\([^)]*\)/g, '').matchAll(/\b[a-z]+\b/gi)]
    .filter(match => colourNames.has(match[0].toLowerCase())).map(match => match[0]);
}

function forbidden(text) {
  const matches = [];
  for (const pattern of [paletteUtility, hex, colourFunction, fragment]) {
    for (const match of text.matchAll(pattern)) matches.push(match[1] && pattern === paletteUtility ? match[1] : match[0].trim());
  }
  for (const match of text.matchAll(arbitrary)) {
    const [, name, raw] = match;
    const value = raw.replace(/^color:/, '');
    matches.push(...namedColours(value));
    // Arbitrary layout/typography and semantic references are allowed, including typed values.
    if (/^(?:length|number|percentage|url|image|position|size):/.test(value)
      || /^(?:var\(--|--|(?:calc|min|max|clamp)\(|url\(|(?:repeating-)?(?:linear|radial|conic)-gradient\()/.test(value)
      || /^(?:inherit|initial|unset|revert|transparent|currentColor)$/i.test(value)
      || /^(?:-?[\d.]+(?:px|rem|em|%|vh|vw|dvh|ch)?|none)$/.test(value)) continue;
    // text/border/ring also carry sizes, but untyped colour names and values never do.
    matches.push(`${name}-[${value}]`);
  }
  for (const match of text.matchAll(/\[([\w-]+):([^\]]+)\]/g)) {
    if (colourProperty.test(match[1])) {
      matches.push(...namedColours(match[2]));
      if (match[2].includes('${dynamic}')) matches.push(match[0]);
    }
  }
  return [...new Set(matches)];
}

/** Inspect source bytes without evaluating application code. The caller supplies installed TypeScript. */
export function checkSemanticStyles(files, ts) {
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('Expected a source file map');
  const diagnostics = [];
  const counts = { csrm: 0, lms: 0 };
  const exemptions = [];
  for (const [file, source] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    if (posix.normalize(file) !== file || file.startsWith('/') || file.includes('\\') || file.startsWith('../') || typeof source !== 'string') {
      throw new Error('Expected repository-relative source bytes');
    }
    if (Object.hasOwn(themeDefinitions, file)) {
      exemptions.push({ file, reason: themeDefinitions[file] });
      continue;
    }
    if (!isFeatureFile(file)) continue;
    counts[file.split('/')[1]]++;
    const seen = new Set();
    const report = (offset, literal, rule = 'semantic-styles') => {
      const line = source.slice(0, offset).split('\n').length;
      const key = `${line}:${literal}`;
      if (!seen.has(key)) diagnostics.push({ file, line, literal, rule });
      seen.add(key);
    };
    const contract = file.startsWith(lmsContractRoot);
    const inspect = (text, offset, end = offset + text.length + 2) => {
      for (const literal of forbidden(text)) {
        const actual = source.indexOf(literal, offset);
        report(actual >= offset && actual < end ? actual : offset, literal);
      }
      if (!contract) return;
      for (const { literal, rule } of lmsUtilities(text)) {
        if (rule === 'lms-arbitrary-px' && Object.hasOwn(lmsPxAllowlist, `${file}:${literal}`)) continue;
        const actual = source.indexOf(literal, offset);
        report(actual >= offset && actual < end ? actual : offset, literal, rule);
      }
    };
    if (file.endsWith('.css') || file.endsWith('.html')) {
      // Preserve offsets while hiding comments. CSS declarations and HTML class/style values are inspected.
      const clean = source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, value => value.replace(/[^\n]/g, ' '));
      for (const match of clean.matchAll(/@apply\s+([^;{}]+)/g)) inspect(match[1], match.index);
      if (file.endsWith('.html')) {
        for (const match of clean.matchAll(/(class|style)\s*=\s*["']([^"']*)["']/g)) {
          inspect(match[2], match.index);
          if (match[1] === 'style') for (const literal of namedColours(match[2])) report(match.index, literal);
        }
      }
      for (const match of clean.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
        const offset = match.index + match[0].length - match[2].length;
        inspect(match[2], offset);
        if (colourProperty.test(match[1])) {
          for (const literal of namedColours(match[2])) report(offset + match[2].indexOf(literal), literal);
        }
        const rule = contract && file.endsWith('.css') ? lmsDeclaration(match[1], match[2]) : null;
        if (rule) report(offset, `${match[1]}: ${match[2].trim()}`, rule);
      }
      continue;
    }
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true,
      /\.[cm]?[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    for (const diagnostic of tree.parseDiagnostics) report(diagnostic.start ?? 0, 'Unparseable source', 'parse-error');
    const bindings = new Map();
    const collect = node => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        const values = bindings.get(node.name.text) ?? [];
        values.push(node.initializer);
        bindings.set(node.name.text, values);
      }
      ts.forEachChild(node, collect);
    };
    collect(tree);
    const resolveArray = (node, seen = new Set()) => {
      if (!node || seen.has(node) || seen.size > 40) return null;
      if (ts.isArrayLiteralExpression(node)) return node;
      if (ts.isIdentifier(node) && bindings.get(node.text)?.length === 1) {
        return resolveArray(bindings.get(node.text)[0], new Set(seen).add(node));
      }
      if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return resolveArray(node.expression, new Set(seen).add(node));
      return null;
    };
    // A bounded constant fold covers aliases, concatenation, templates and array joins. Unknown
    // interpolation in a colour utility fails closed; arbitrary code is never executed.
    const values = (node, visited = new Set()) => {
      if (!node || visited.has(node) || visited.size > 40) return ['${dynamic}'];
      const next = new Set(visited).add(node);
      if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return [node.text];
      if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return values(node.expression, next);
      if (ts.isIdentifier(node)) {
        const declarations = bindings.get(node.text);
        return declarations?.length === 1 ? values(declarations[0], next) : ['${dynamic}'];
      }
      const combine = (a, b) => {
        if (a.length * b.length > 64) throw new Error('Style expression exceeds analysis bound');
        return a.flatMap(left => b.map(right => left + right));
      };
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) return combine(values(node.left, next), values(node.right, next));
      if (ts.isConditionalExpression(node)) {
        const result = [...values(node.whenTrue, next), ...values(node.whenFalse, next)];
        if (result.length > 64) throw new Error('Style expression exceeds analysis bound');
        return result;
      }
      if (ts.isTemplateExpression(node)) {
        let result = [node.head.text];
        for (const span of node.templateSpans) result = combine(result, values(span.expression, next)).map(value => value + span.literal.text);
        return result;
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        if (node.expression.name.text === 'concat') return node.arguments.reduce((result, argument) => combine(result, values(argument, next)), values(node.expression.expression, next));
        const array = node.expression.name.text === 'join' ? resolveArray(node.expression.expression) : null;
        if (array) {
          const separators = node.arguments.length === 0 ? [','] : values(node.arguments[0], next);
          return separators.flatMap(separator => array.elements.reduce((result, element, index) => combine(result, values(element, next)).map(value => value + (index < array.elements.length - 1 ? separator : '')), ['']));
        }
      }
      return ['${dynamic}'];
    };
    const visit = node => {
      if (contract && (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) {
        if (node.tagName.getText(tree) === 'h1' && !Object.hasOwn(lmsHeadingOwners, file)) report(node.getStart(tree), '<h1>', 'lms-h1-owner');
        for (const attribute of node.attributes.properties) {
          if (!ts.isJsxAttribute(attribute) || attribute.name.getText(tree) !== 'role' || !attribute.initializer) continue;
          const roles = ts.isStringLiteral(attribute.initializer) ? [attribute.initializer.text]
            : ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression ? values(attribute.initializer.expression) : [];
          if (roles.some(role => role === 'alert' || role === 'status') && !Object.hasOwn(lmsStateOwners, file) && !file.startsWith(lmsPrimitiveRoot)) {
            report(attribute.getStart(tree), `role="${roles.find(role => role === 'alert' || role === 'status')}"`, 'lms-state-owner');
          }
        }
      }
      if ((ts.isPropertyAssignment(node) || ts.isJsxAttribute(node)) && node.initializer) {
        const name = (node.name.text ?? '').replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
        if (colourProperty.test(name)) for (const value of values(node.initializer)) {
          for (const literal of namedColours(value)) report(node.initializer.getStart(tree), literal);
        }
      }
      if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)
        || (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken)
        || (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ['join', 'concat'].includes(node.expression.name.text))) {
        // Inspect the outer assembled expression once; branches are still traversed for literals.
        for (const value of values(node)) inspect(value, node.getStart(tree), node.end);
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  if (counts.csrm === 0) throw new Error('No CSRM feature files scanned');
  return { scanned: counts.csrm + counts.lms, applications: counts, violations: diagnostics.length, diagnostics, exemptions };
}
