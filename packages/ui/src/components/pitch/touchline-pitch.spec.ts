import { createElement } from 'react';

import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToStaticMarkup } from 'react-dom/server';
import { TamaguiProvider } from 'tamagui';
import { expect } from 'vitest';

import { loadLocale, LocaleProvider, t } from '@simplyfpl/i18n';
import type { SupportedLocale } from '@simplyfpl/i18n';

import config from '../../../tamagui.config';
import { TouchlinePitch } from './touchline-pitch';

const feature = await loadFeature('./src/components/pitch/touchline-pitch.feature');

function squad(list: boolean, captainName = 'Okafor (C)', locale: SupportedLocale = 'en') {
  return renderToStaticMarkup(
    createElement(
      TamaguiProvider,
      { config, defaultTheme: 'touchline' },
      createElement(LocaleProvider, {
        initialLocale: locale,
        children: createElement(TouchlinePitch, {
          list,
          formation: '3–4–3',
          pitchRows: [
            [{ key: 8, name: 'Vale', position: 'gk', detail: 'TBP', badge: '–' }],
            [{ key: 3, name: 'Venn', position: 'def', detail: 'VEN', badge: '-1', isSub: true }],
            [
              {
                key: 9,
                name: captainName,
                position: 'fwd',
                detail: 'OAK',
                badge: '12',
                isCaptain: true,
              },
            ],
          ],
          bench: [{ key: 1, name: 'Pike', position: 'mid', detail: 'VEN', badge: '0' }],
          ownershipFor: () => ({ ownershipPercent: 33.25, ownershipPartial: true }),
        }),
      })
    )
  );
}

describeFeature(feature, (f) => {
  f.Scenario('Real player data drives the shirts', ({ When, Then, And }) => {
    let html = '';
    When('the pitch shows a captain, an autosub and a substitute', () => {
      html = squad(false);
    });
    Then('each player has a button with their supplied score', () => {
      expect(html.match(/<button[^>]*touchline-player-\d+/g)).toHaveLength(4);
      for (const score of ['12', '-1', '0', '–']) expect(html).toContain(`>${score}<`);
      expect(html).toContain('Okafor, your captain, 12 Pts');
      expect(html).toContain('Venn, S, -1 Pts');
      expect(html).toContain('Pike, Bench, 0 Pts');
      expect(html).toContain('Vale, – Pts');
    });
    And(
      'the presentation uses the captain and autosub markers with no external kit requests',
      () => {
        expect(html).toContain('>C<');
        expect(html).toContain('>S<');
        expect(html).not.toContain('<img');
        expect(html).toContain('3–4–3');
      }
    );
  });
  f.Scenario('A list switch preserves bench and ownership', ({ When, Then, And }) => {
    let html = '';
    When('the same squad is shown in list mode', () => {
      html = squad(true);
    });
    Then('the alternate layout includes the whole squad and sampled ownership', () => {
      expect(html).toContain('touchline-list');
      expect(html.match(/<button[^>]*touchline-player-\d+/g)).toHaveLength(4);
      expect(html.match(/~33.3%/g)).toHaveLength(4);
      expect(html).toContain('Pike, Bench, 0 Pts');
    });
    And('the list keeps the autosub marker and names the captain once', () => {
      expect(html.match(/>S</g)).toHaveLength(1);
      expect(html).toContain('Okafor (C)');
      expect(html).not.toContain('>C<');
      expect(squad(true, 'Okafor')).toContain('>C<');
    });
  });
  f.Scenario('The pitch follows the selected locale', ({ Given, When, Then }) => {
    let html = '';
    Given('the German dictionary is loaded', async () => {
      await loadLocale('de');
    });
    When('the squad is shown in list mode in German', () => {
      html = squad(true, 'Okafor (C)', 'de');
    });
    Then('the bench label and ownership use German', () => {
      const bench = t('pitch.bench_divider', undefined, 'de');
      expect(bench).not.toBe(t('pitch.bench_divider'));
      expect(html).toContain(`Pike, ${bench}, 0 ${t('shared.pts', undefined, 'de')}`);
      expect(html.match(/~33,3%/g)).toHaveLength(4);
    });
  });
});
