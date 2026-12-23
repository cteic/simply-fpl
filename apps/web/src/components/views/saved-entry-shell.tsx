'use client';

import { PageShell, SkeletonLiveRank } from '@simplyfpl/ui';

export const SAVED_ENTRY_SHELL_ATTRIBUTE = 'data-saved-entry-shell';

/**
 * The dashboard's loading state, sent in the server HTML. `globals.css` shows
 * it only while the saved-entry hint is set, so a returning visitor sees it on
 * first paint and the dashboard's own skeleton takes over without a jump.
 */
export function SavedEntryShell() {
  return (
    <div {...{ [SAVED_ENTRY_SHELL_ATTRIBUTE]: '' }} aria-hidden="true">
      <PageShell>
        <SkeletonLiveRank />
      </PageShell>
    </div>
  );
}
