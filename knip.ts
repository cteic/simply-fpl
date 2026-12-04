import type { KnipConfig } from 'knip';

/**
 * Dead-code analysis for the monorepo. Each workspace is analysed with the
 * entry points its framework actually uses, because most of this repo's code
 * is reached by a framework or a CI step rather than by an import.
 *
 * Every `ignore*` entry below is a false positive with a reason beside it. An
 * exclusion with a reason is cheaper to maintain than a deletion that reverts.
 *
 * `includeEntryExports` stays off, which is the decision about barrel files.
 * Every packages/* workspace is `private: true` and consumed only by the two
 * apps here, so a barrel is arguably internal convenience rather than a
 * published API. It is treated as public API anyway:
 *
 *   - packages/types is a shared vocabulary and packages/ui is a component
 *     palette. An export no app reads today is the next feature's input, and
 *     pruning them trades a real cost (churn, re-adding) for no runtime gain.
 *   - turning the flag on reports 378 more findings (201 exports, 177 types:
 *     fpl-client 99, ui 110, features 131, types 18, i18n 15). That is a
 *     sweep of its own, not a rider on this one.
 *
 * Non-barrel exports are pruned, which is where dead code actually hides: a
 * symbol exported from a module that no barrel re-exports has no reader by
 * construction.
 */
const config: KnipConfig = {
  workspaces: {
    '.': {
      entry: [
        // scripts/* run from package.json scripts and, in several cases, only
        // from a workflow step that names the file by path.
        'scripts/**/*.mjs',
        // Root Playwright suite: playwright.config.ts points testDir at ./tests/e2e.
        'tests/e2e/**/*.spec.ts',
      ],
      project: ['scripts/**/*.mjs', 'tests/**/*.ts'],
      // `pnpm exec wrangler` in scripts/rollout/cli.mjs runs with cwd=apps/web,
      // so the binary comes from that workspace's devDependencies, not the root's.
      ignoreBinaries: ['wrangler'],
    },

    'apps/web': {
      entry: [
        // Read by the `opennextjs-cloudflare` CLI, never imported.
        'open-next.config.ts',
        // next.config.js hands withTamagui the string './tamagui.config.ts'.
        'tamagui.config.ts',
        // playwright-bdd loads these from the .feature files, not by import.
        'e2e/steps/**/*.ts',
        'scripts/*.mjs',
      ],
      // public/ is served verbatim (sw.js, icons); it is not module graph.
      ignore: ['public/**'],
      // All three are named as strings in next.config.js `transpilePackages`.
      // react-native-web is what Tamagui aliases `react-native` to on web, and
      // @tamagui/web is patched (see patches/), so both are load-bearing.
      ignoreDependencies: ['@tamagui/core', '@tamagui/web', 'react-native-web'],
    },

    'apps/worker': {},

    'apps/mobile': {
      entry: ['scripts/*.mjs'],
      // metro.config.js pins resolver.nodeModulesPaths to apps/mobile and the
      // repo root, so a dependency of @simplyfpl/ui is only resolvable on
      // native if this app declares it too. @tamagui/animations-react-native
      // is imported by packages/ui/tamagui.config.ts for exactly that reason.
      // @babel/core is the peer that babel-preset-expo and Metro transform with.
      ignoreDependencies: ['@babel/core', '@tamagui/animations-react-native'],
      // EAS builds run on Expo's infrastructure with the eas-cli it provides.
      ignoreBinaries: ['eas'],
    },

    'packages/ui': {
      // Metro resolves foo.native.tsx ahead of foo.tsx when bundling for
      // native. knip has no platform-extension resolution, so without this
      // every .native file reads as unreachable and the react-native deps they
      // import read as unused. As entry points they are analysed for real.
      entry: ['src/**/*.native.{ts,tsx}'],
    },

    'packages/*': {},
  },
};

export default config;
