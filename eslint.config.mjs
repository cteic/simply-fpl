import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { bannedRules, boundary, createConfig } from '@cteic/eslint-config';

const APP_IMPORTS = ['@simplyfpl/web', '@simplyfpl/worker', '@simplyfpl/mobile'];
const APPS_MESSAGE = 'Packages never depend on apps. Apps are thin shells that compose packages.';

// `expo/*` only matches subpaths of `expo`. Separately named packages such as
// `expo-secure-store` and `react-native-safe-area-context` need their own
// family patterns.
const PLATFORM_IMPORTS = [
  'react-native',
  'react-native/*',
  'react-native-*',
  '@react-native/*',
  '@react-native-*/*',
  'expo',
  'expo/*',
  'expo-*',
  '@expo/*',
  'next',
  'next/*',
];

const UI_COMPONENTS = 'packages/ui/src/components';
const NATIVE_FILE = /\.native\.tsx?$/;

// A native build takes `x.native.tsx` over `x.tsx`, so a web file with a native
// sibling never reaches a device.
const webOnlyComponents = readdirSync(join(import.meta.dirname, UI_COMPONENTS), {
  recursive: true,
  encoding: 'utf8',
})
  .filter((file) => NATIVE_FILE.test(file))
  .flatMap((file) => {
    const base = file.replace(NATIVE_FILE, '');
    return [`${UI_COMPONENTS}/${base}.ts`, `${UI_COMPONENTS}/${base}.tsx`];
  });

const NATIVE_GRADIENT_MESSAGE =
  'React Native draws CSS background images, and one crashed the Android emulator. Put it in a web file with a .native sibling.';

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
  // current shape instead of asking for a refactor.
  //
  // ORDER AND REPETITION BOTH MATTER. boundary() compiles to
  // `no-restricted-imports`, and flat config OVERRIDES a same-named rule rather
  // than merging it, so for a file matched by two boundaries only the last one
  // applies. The broad `packages/**` rule therefore comes first, and every
  // package-specific rule after it repeats APP_IMPORTS, because it replaces the
  // broad rule for its own files rather than adding to it. Drop the repetition
  // and the apps ban silently stops applying to that package.
  boundary({
    files: ['packages/**'],
    imports: APP_IMPORTS,
    message: APPS_MESSAGE,
  }),
  // types has no dependencies at all, so rather than list what it may not
  // import, it rejects every specifier that is not relative. That also covers
  // the apps, so this rule needs no APP_IMPORTS.
  {
    files: ['packages/types/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: String.raw`^(?!\.{1,2}(?:/|$))`,
              message:
                'types holds shared domain types only, with no logic and no dependencies. Import other type files by relative path.',
            },
          ],
        },
      ],
    },
  },
  boundary({
    files: ['packages/fpl-client/**'],
    imports: [
      ...APP_IMPORTS,
      'react',
      'react-dom',
      'react/*',
      ...PLATFORM_IMPORTS,
      'tamagui',
      '@simplyfpl/ui',
      '@simplyfpl/features',
      '@simplyfpl/i18n',
    ],
    globals: ['window', 'document', 'localStorage', 'navigator'],
    message:
      'fpl-client is pure domain logic: it depends on @simplyfpl/types only, with no React, no platform SDK and no browser globals. Put React-aware code in packages/features. ' +
      APPS_MESSAGE,
  }),
  boundary({
    files: ['packages/features/**'],
    imports: [...APP_IMPORTS, ...PLATFORM_IMPORTS, 'react-dom', 'react-dom/*'],
    message:
      'features is cross-platform and must not import a platform SDK. Keep web-only code in apps/web and native-only code in apps/mobile. Browser globals are deliberately still allowed here: several hooks guard on them, and moving those is a refactor, not a boundary. ' +
      APPS_MESSAGE,
  }),
  boundary({
    files: ['packages/ui/**'],
    imports: [...APP_IMPORTS, '@simplyfpl/features', '@simplyfpl/fpl-client'],
    message:
      'ui holds cross-platform components built on Tamagui and carries no business logic. Take data in through props. ' +
      APPS_MESSAGE,
  }),
  // This replaces the shared `no-restricted-syntax` for these files, so it
  // repeats the shared bans.
  {
    files: [`${UI_COMPONENTS}/**/*.{ts,tsx}`],
    ignores: webOnlyComponents,
    rules: {
      'no-restricted-syntax': [
        ...bannedRules['no-restricted-syntax'],
        {
          selector:
            ":matches(Property[key.name='backgroundImage'], Property[key.value='backgroundImage'], JSXAttribute[name.name='backgroundImage'])",
          message: NATIVE_GRADIENT_MESSAGE,
        },
      ],
    },
  },
];
