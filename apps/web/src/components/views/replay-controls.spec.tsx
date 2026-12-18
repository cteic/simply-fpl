import { renderToString } from 'react-dom/server';
import { TamaguiProvider } from 'tamagui';
import { describe, expect, it } from 'vitest';

import { replay } from '@simplyfpl/features';
import config from '@simplyfpl/ui/tamagui.config';

import { ReplayControls } from './replay-controls';

function noop(): void {
  return undefined;
}

function renderControls(status: replay.ReplayClockState['status']): string {
  const state = { ...replay.createReplayClock({ speed: 60 }), status };
  return renderToString(
    <TamaguiProvider config={config} defaultTheme="stadium">
      <ReplayControls
        state={state}
        totalGameweeks={38}
        loadedGameweeks={38}
        onPlay={noop}
        onPause={noop}
        onRestart={noop}
        onSetSpeed={noop}
        onSeek={noop}
      />
    </TamaguiProvider>
  );
}

function buttonInnerHtml(markup: string): string[] {
  return [...markup.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)].map((m) => m[1] ?? '');
}

// FilterButton sets its own text colour per state: surface on buttonPrimary when
// active. A nested Text resets the colour to the body text colour, which is the
// same dark ink as the active fill, so the label vanished on /replay.
describe('replay controls', () => {
  it.each(['playing', 'paused', 'finished'] as const)(
    'renders every %s button label as the button own text',
    (status) => {
      const buttons = buttonInnerHtml(renderControls(status));
      expect(buttons.length).toBeGreaterThanOrEqual(6);
      for (const inner of buttons) {
        expect(inner).not.toMatch(/<span\b/);
      }
    }
  );

  it('labels the speed buttons and the play toggle', () => {
    const labels = buttonInnerHtml(renderControls('playing'));
    expect(labels).toEqual(expect.arrayContaining(['Pause', 'Restart', '1x', '4x', '16x', '60x']));
  });
});
