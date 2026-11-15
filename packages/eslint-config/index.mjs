// Consumed by the repository's dependency-free package lint command.
export default Object.freeze({
  name: '@idambox/package-boundaries',
  sourceExtensions: Object.freeze(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']),
  ignoredDirectories: Object.freeze(['node_modules', '.git', '.next', 'dist', 'coverage']),
  rules: Object.freeze({
    applicationImports: 'error',
    consumerAliases: 'error',
    generatedConsumerSchemas: 'error',
    foreignDependencyTrees: 'error',
    nonliteralModuleLoads: 'error',
  }),
});
