import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToStaticMarkup } from 'react-dom/server';
import { TamaguiProvider } from 'tamagui';
import { expect, it, vi } from 'vitest';

import { LocaleProvider } from '@simplyfpl/i18n';
import type { FrankWeeklyPayload } from '@simplyfpl/types';
import config from '@simplyfpl/ui/tamagui.config';

import { FrankView } from './frank-view';

const feature = await loadFeature('./src/components/views/frank-paper.feature');
const weekly = vi.hoisted(() => vi.fn());
vi.mock('@/queries/frank', () => ({ useFrankWeekly: weekly }));
vi.mock('@/lib/feature-flags', () => ({ IS_FRANK_ONDEMAND_ENABLED: true }));
vi.mock('./frank-ask-form', () => ({ AskFrankForm: () => <form aria-label="Ask Frank" /> }));

const edition: FrankWeeklyPayload = {
  gameweek: 23,
  generatedAt: '2026-01-20T08:00:00Z',
  captainCandidates: [
    { name: 'Saka', team: 'ARS', reason: 'Strong form.' },
    { name: 'Palmer', team: 'CHE', reason: 'At home.' },
  ],
  transferTargets: [{ name: 'Groß', team: 'BHA', reason: 'Takes corners.' }],
  chipNote: 'Hold the wildcard.',
};

function render(theme: 'touchline' | 'light' = 'touchline') {
  return renderToStaticMarkup(
    <TamaguiProvider config={config} defaultTheme={theme}>
      <LocaleProvider>
        <FrankView />
      </LocaleProvider>
    </TamaguiProvider>
  );
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Read the current edition under the Tuesday cover', ({ Given, When, Then }) => {
    let html = '';
    Given('Frank has two captain picks, one transfer and a chip note', () => {
      weekly.mockReturnValue({ data: edition, isSuccess: true });
    });
    When('I open Frank in Touchline', () => {
      html = render();
    });
    Then('I see the cover, gameweek, advice in feed order, disclaimer and Ask Frank', () => {
      expect(html).toContain('frank-tuesday-640.webp');
      expect(html).toContain('AI gaffer');
      expect(html).toContain('Hold the wildcard.');
      expect(html).toContain('Captain picks · GW23');
      expect(html).toMatch(/Saka.*ARS.*Strong form.*Palmer.*At home/s);
      expect(html).toMatch(/Transfer targets.*Groß.*BHA.*Takes corners.*Always verify.*Ask Frank/s);
      expect(html.match(/Frank is an AI coach/g)).toHaveLength(1);
      expect(html).toContain('frank-captain.webp');
    });
  });
});

it('gives a lone long headline the picture space and omits empty sections', () => {
  const player = { name: 'Alexander-Arnold', team: '', reason: 'Long name.' };
  weekly.mockReturnValue({
    isSuccess: true,
    data: { ...edition, captainCandidates: [player], transferTargets: [], chipNote: null },
  });
  const html = render();
  expect(html).toContain(player.name);
  expect(html).not.toMatch(/frank-captain.webp|Transfer targets|Chip watch/);
});

it('keeps transfers when captains are missing and leaves standard themes alone', () => {
  weekly.mockReturnValue({ isSuccess: true, data: { ...edition, captainCandidates: [] } });
  expect(render()).not.toContain('Captain picks');
  expect(render()).toContain('Takes corners.');
  weekly.mockReturnValue({ isSuccess: true, data: edition });
  const html = render('light');
  expect(html).toContain('Captain picks · GW23');
  expect(html).not.toMatch(/frank-captain.webp|frank-tuesday-640.webp/);
});
