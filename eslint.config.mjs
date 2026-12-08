import { boundary, createConfig } from '@cteic/eslint-config';

/**
 * Rules the shared config switches on through typescript-eslint's
 * strict-type-checked and stylistic-type-checked presets that this repo does
 * not satisfy yet. The private config these replaced ran seven rules, so the
 * whole preset lands as debt in one go. Each count is the number of sites on
 * `dev` when the config was adopted. Clear a rule's sites and delete its line.
 */
const notYetSatisfied = {
  // 435 sites, 277 of them in tests. CLAUDE.md bans `as` casts, and this is
  // the rule that would enforce it, so this line is the one to remove first.
  // Replacing a cast means writing a type guard, which changes runtime code.
  '@typescript-eslint/consistent-type-assertions': 'off',
  // 528 sites. Every interpolated number and boolean needs an explicit String().
  '@typescript-eslint/restrict-template-expressions': 'off',
  // 132 sites, 129 in tests: async step definitions with no await inside.
  '@typescript-eslint/require-await': 'off',
  // 108 sites, 99 in tests: `() => {}` noop stubs.
  '@typescript-eslint/no-empty-function': 'off',
  // 90 sites. Mostly `() => setState(x)` in a void callback.
  '@typescript-eslint/no-confusing-void-expression': 'off',
  // 55 sites. The fix deletes defensive checks on data the FPL API types as
  // present but does not always send, so each one needs a decision.
  '@typescript-eslint/no-unnecessary-condition': 'off',
  // 25 sites in packages/ui. Real deprecations worth their own pass.
  '@typescript-eslint/no-deprecated': 'off',
  // 12 sites. `||` to `??` changes behaviour for '' and 0.
  '@typescript-eslint/prefer-nullish-coalescing': 'off',
  // 2 sites: a method reference handed to a third-party API.
  '@typescript-eslint/unbound-method': 'off',
  // 56 sites between them, all but 2 in test doubles that build `any`-shaped
  // fixtures. Typing the fixtures is the fix.
  '@typescript-eslint/no-unsafe-assignment': 'off',
  '@typescript-eslint/no-unsafe-return': 'off',
  '@typescript-eslint/no-unsafe-member-access': 'off',
  '@typescript-eslint/no-unsafe-call': 'off',
  '@typescript-eslint/no-unsafe-argument': 'off',
  // 18 sites, all in tests, from asserting on a stringified mock.
  '@typescript-eslint/no-base-to-string': 'off',
};

const platformImports = [
  'react-native',
  'react-native/*',
  'react-native-*',
  '@react-native/*',
  '@react-native-community/*',
  'expo',
  'expo/*',
  'expo-*',
  '@expo/*',
  '@expo-*/*',
  'next',
  'next/*',
];

const appBoundary = boundary({
  files: ['packages/**'],
  imports: ['@simplyfpl/web', '@simplyfpl/worker', '@simplyfpl/mobile'],
  message: 'Packages never depend on apps. Apps are thin shells that compose packages.',
});

// Flat config replaces rule options for overlapping files, so each package
// rule must include the shared app restrictions.
function packageBoundary({ importPattern, ...options }) {
  const config = boundary(options);
  const [, imports] = config.rules['no-restricted-imports'] ?? [];
  const [, appImports] = appBoundary.rules['no-restricted-imports'];
  const patterns = [...appImports.patterns, ...(imports?.patterns ?? [])];
  if (importPattern) patterns.push(importPattern);
  return {
    ...config,
    rules: {
      ...config.rules,
      'no-restricted-imports': ['error', { patterns }],
    },
  };
}

export default [
  ...createConfig(),
  {
    rules: {
      // The private config warned on console.log; the shared one has no view.
      'no-console': ['warn', { allow: ['warn', 'error'] }],

      // All 185 sites this flagged were index-signature access, 46 of them
      // `process.env['X']`. Next and Expo only inline an env var on dot
      // access, so rewriting those would bake build-time values into code
      // that reads them from the runtime environment instead.
      '@typescript-eslint/dot-notation': ['error', { allowIndexSignaturePropertyAccess: true }],

      // Its autofix rewrites `x as NonNullable<T>` to `x!`, which
      // no-non-null-assertion then rejects. Both come from the shared preset
      // and they cannot both hold, so the CLAUDE.md rule wins.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',

      ...notYetSatisfied,
    },
  },
  {
    files: ['**/*.{spec,test,steps}.{ts,tsx}'],
    rules: {
      // 2 sites each, both in test doubles: `new Function` builds a fake and
      // `delete process.env[key]` restores the environment between cases.
      '@typescript-eslint/no-implied-eval': 'off',
      '@typescript-eslint/no-dynamic-delete': 'off',
    },
  },
  // The package boundaries in CLAUDE.md, enforced rather than described. Every
  // rule below already held on `dev` when this landed, so each one locks in the
  // current shape instead of asking for a refactor. A new violation now fails
  // lint at the point it is written.
  appBoundary,
  packageBoundary({
    files: ['packages/fpl-client/**'],
    imports: [
      'react',
      'react-dom',
      'react/*',
      ...platformImports,
      'tamagui',
      '@simplyfpl/ui',
      '@simplyfpl/features',
      '@simplyfpl/i18n',
    ],
    globals: ['window', 'document', 'localStorage', 'navigator'],
    message:
      'fpl-client is pure domain logic: it depends on @simplyfpl/types only, with no React, no platform SDK and no browser globals. Put React-aware code in packages/features.',
  }),
  packageBoundary({
    files: ['packages/features/**'],
    imports: platformImports,
    message:
      'features is cross-platform and must not import a platform SDK. Keep web-only code in apps/web and native-only code in apps/mobile. Browser globals are deliberately still allowed here: several hooks guard on them, and moving those is a refactor, not a boundary.',
  }),
  packageBoundary({
    files: ['packages/types/**'],
    importPattern: {
      regex: String.raw`^(?!\.{1,2}(?:/|$))`,
      message: 'types holds shared domain types only and may use only relative imports.',
    },
  }),
  packageBoundary({
    files: ['packages/ui/**'],
    imports: ['@simplyfpl/features', '@simplyfpl/fpl-client'],
    message:
      'ui holds cross-platform components built on Tamagui and carries no business logic. Take data in through props.',
  }),
];
