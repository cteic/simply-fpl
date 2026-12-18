export { computeRivalsBoard } from './compute-rivals-board';
export type { ComputeRivalsBoardArgs, RivalRow } from './compute-rivals-board';
export { computeDifferentials } from './compute-differentials';
export type { Differentials } from './compute-differentials';
export { fetchRivalPicks, partitionResults, useRivalPicks } from './use-rival-picks';
export type { RivalPicksClient } from './use-rival-picks';
export { selectDifferentialsTarget } from './differentials-target';
export type { DifferentialsTarget, DifferentialsTargetInput } from './differentials-target';
export {
  DEFAULT_WINDOW_ABOVE,
  DEFAULT_WINDOW_BELOW,
  SMALL_LEAGUE_THRESHOLD,
  selectRivalEntryIds,
} from './select-rivals';
export type { SelectRivalsOptions, SelectRivalsResult } from './select-rivals';
export {
  DEFAULT_WINDOW_SIZE,
  WINDOW_OPTIONS,
  readWindowSize,
  useRivalsWindowSize,
  windowSizeToSelectOptions,
  writeWindowSize,
} from './rivals-window';
export type { WindowSize } from './rivals-window';
export { getVisibleLeagues, getPrimaryLeague } from './multi-league';
export {
  claimTeaserRival,
  gateRivalDossier,
  readTeaserRival,
  resolveRivalDossierAccess,
} from './rival-dossier';
export type {
  RivalDossier,
  RivalDossierAccess,
  RivalDossierAccessInput,
  TeaserKey,
  TeaserStorage,
} from './rival-dossier';
export { useRivalDossier } from './use-rival-dossier';
export type { UseRivalDossierOptions, UseRivalDossierResult } from './use-rival-dossier';
