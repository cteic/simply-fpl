import { useTranslation } from '@simplyfpl/i18n';
import type { FrankCandidate, FrankWeeklyPayload } from '@simplyfpl/types';

import styles from './frank-paper.module.css';

function Story({ player, lead = false }: { player: FrankCandidate; lead?: boolean }) {
  // Keep a long surname on the full line instead of wrapping it around the ball.
  const shouldShowBall = lead && player.name?.length <= 14 && !/\S{8}/u.test(player.name);
  return (
    <article className={lead ? styles.lead : undefined}>
      {shouldShowBall ? (
        <img alt="" src="/touchline/frank-captain.webp" width={660} height={529} decoding="async" />
      ) : null}
      <h4>
        {player.name} {player.team ? <small>{player.team}</small> : null}
      </h4>
      <p>{player.reason}</p>
    </article>
  );
}

function Stories({ players }: { players: FrankCandidate[] }) {
  return players.map((player) => <Story key={`${player.team}-${player.name}`} player={player} />);
}

interface FrankPaperProps {
  data: FrankWeeklyPayload;
  captainTitle: string;
  disclaimer: string;
}

export function FrankPaper({ data, captainTitle, disclaimer }: FrankPaperProps) {
  const { t } = useTranslation();
  const [lead, ...others] = data.captainCandidates;

  return (
    <div className={styles.edition}>
      <article className={styles.paper}>
        <header className={styles.mast}>
          <svg viewBox="0 0 141 61" fill="currentColor" aria-hidden="true">
            <path d="M20 14l57-6-4 6zm-12 9 64-5-2 5zM0 31l70-4v5zm10 6h61l1 5zm12 8h52l4 6z" />
            <g stroke="currentColor" strokeWidth="2.4" transform="rotate(-13 105 30)">
              <circle cx="105" cy="30" r="28" fill="none" />
              <path d="M105 19l11 8-4 12H98l-4-12zm0 0V10l-8-6 8-1 8 1-8 6M94 27l-9-3-7 6 4-13 3 7m13 15-6 8 2 8-10-8h8m20-8 6 8-2 8 10-8h-8m-2-20 9-3 7 6-4-13-3 7" />
            </g>
          </svg>
          <h2>{t('touchline.gaffer')}</h2>
          <b>
            {t('league_table.col_gw')}
            {data.gameweek}
          </b>
        </header>
        {data.chipNote ? (
          <aside>
            <strong>{t('frank.chip_watch_title')}</strong> {data.chipNote}
          </aside>
        ) : null}
        <div className={styles.columns}>
          {lead ? (
            <section className={styles.captains}>
              <h3>{captainTitle}</h3>
              <Story player={lead} lead />
              {others.length > 0 ? (
                <div className={styles.support}>
                  <Stories players={others} />
                </div>
              ) : null}
            </section>
          ) : null}
          {data.transferTargets.length > 0 ? (
            <section className={styles.transfers}>
              <h3>{t('frank.transfer_targets_title')}</h3>
              <Stories players={data.transferTargets} />
            </section>
          ) : null}
        </div>
        <footer>{disclaimer}</footer>
      </article>
    </div>
  );
}
