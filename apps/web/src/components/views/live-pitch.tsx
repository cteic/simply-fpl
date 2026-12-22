import type { BadgeTone, DefConBarProps, ShirtKind } from '@simplyfpl/ui';

export interface LivePitchPlayer {
  key: number;
  name: string;
  detail: string;
  position: ShirtKind;
  badge: string;
  badgeTone: BadgeTone;
  kitUrl: string | undefined;
  kitUrl2x: string | undefined;
  ownershipPercent: number | undefined;
  accentColor: string | undefined;
  defcon: DefConBarProps | undefined;
  isCaptain: boolean;
  isSub?: boolean;
}
