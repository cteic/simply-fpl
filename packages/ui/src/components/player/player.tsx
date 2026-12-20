'use client';

import { Text, XStack } from 'tamagui';

import { DefConBar } from '../defcon-bar';
import type { DefConBarProps } from '../defcon-bar';
import { PBadge } from '../pbadge';
import { Shirt } from '../shirt';
import type { ShirtKind } from '../shirt';
import { denseCaption } from './player-caption';
import { ClubDot, Detail, Name, Ownership, ShirtWrap, Wrap } from './player-styles';

/**
 * Width of a dense player. Five must fit one pitch row on a 360px phone: the
 * row is 324px wide there, and five at 62 with four 2px gaps need 318. At 66
 * the fifth midfielder wrapped onto a second row.
 */
const DENSE_PLAYER_WIDTH = 62;

type BadgeTone = 'default' | 'hot' | 'bench' | 'captain' | 'tbp';

interface PlayerProps {
  name: string;
  detail?: string;
  position?: ShirtKind;
  badge?: string;
  badgeTone?: BadgeTone;
  bench?: boolean;
  compact?: boolean;
  /**
   * Phone density: a smaller shirt and one line of detail under the name, with
   * club and ownership sharing it. Three lines of text per player meant a full
   * squad of fifteen needed two screens.
   */
  dense?: boolean;
  kitUrl?: string | undefined;
  kitUrl2x?: string | undefined;
  ownershipPercent?: number | undefined;
  ownershipPartial?: boolean;
  accentColor?: string | undefined;
  defcon?: DefConBarProps | undefined;
  onPitch?: boolean;
  onWhatIf?: () => void;
}

interface PlayerColors {
  nameColor: string | undefined;
  detailColor: string | undefined;
  ownershipColor: string | undefined;
}

/** Tamagui 3 style props reject `undefined`, so an unset colour adds no prop. */
function colorProp(color: string | undefined): { color?: string } {
  return color === undefined ? {} : { color };
}

function playerColors(onPitch: boolean, bench: boolean): PlayerColors {
  let nameColor: string | undefined;
  if (onPitch) {
    nameColor = bench ? 'inverseSoft' : 'inverse';
  }
  const detailColor = onPitch ? 'inverseMuted' : undefined;
  const ownershipColor = onPitch ? 'inverseSoft' : undefined;
  return { nameColor, detailColor, ownershipColor };
}

interface PlayerShirtProps {
  shirtKind: ShirtKind;
  kitUrl: string | undefined;
  kitUrl2x: string | undefined;
  size: number;
  bench: boolean;
  badge: string | undefined;
  badgeTone: BadgeTone;
}

function PlayerShirt({
  shirtKind,
  kitUrl,
  kitUrl2x,
  size,
  bench,
  badge,
  badgeTone,
}: PlayerShirtProps) {
  return (
    <ShirtWrap bench={bench}>
      <Shirt kind={shirtKind} kitUrl={kitUrl} kitUrl2x={kitUrl2x} size={size} />
      {badge ? <PBadge tone={badgeTone}>{badge}</PBadge> : null}
    </ShirtWrap>
  );
}

interface DensePlayerProps {
  shirt: Omit<PlayerShirtProps, 'size'>;
  name: string;
  detail: string | undefined;
  ownershipPercent: number | undefined;
  ownershipPartial: boolean;
  accentColor: string | undefined;
  colors: PlayerColors;
}

function DensePlayer({
  shirt,
  name,
  detail,
  ownershipPercent,
  ownershipPartial,
  accentColor,
  colors,
}: DensePlayerProps) {
  const caption = denseCaption(detail, ownershipPercent, ownershipPartial);
  return (
    <Wrap width={DENSE_PLAYER_WIDTH} gap={2}>
      <PlayerShirt {...shirt} size={34} />
      <Name bench={shirt.bench} maxWidth={DENSE_PLAYER_WIDTH - 2} {...colorProp(colors.nameColor)}>
        {name}
      </Name>
      {caption.detail ? (
        <XStack alignItems="center" justifyContent="center" gap={3} maxWidth={DENSE_PLAYER_WIDTH}>
          {accentColor ? <ClubDot backgroundColor={accentColor} /> : null}
          <Detail
            {...colorProp(colors.detailColor)}
            numberOfLines={1}
            flexShrink={1}
            testID="player-caption-detail"
          >
            {caption.detail}
          </Detail>
        </XStack>
      ) : null}
      {caption.ownership ? (
        <Ownership
          partial={ownershipPartial}
          {...colorProp(colors.ownershipColor)}
          numberOfLines={1}
          testID="player-caption-ownership"
        >
          {caption.ownership}
        </Ownership>
      ) : null}
    </Wrap>
  );
}

interface PlayerOwnershipProps {
  ownershipPercent: number | undefined;
  ownershipPartial: boolean;
  color: string | undefined;
}

function PlayerOwnership({ ownershipPercent, ownershipPartial, color }: PlayerOwnershipProps) {
  const hasOwnership = ownershipPercent !== undefined && Number.isFinite(ownershipPercent);
  if (!hasOwnership) return null;
  return (
    <Ownership partial={ownershipPartial} {...colorProp(color)}>
      {ownershipPartial ? '~' : ''}
      {ownershipPercent.toFixed(1)}%
    </Ownership>
  );
}

interface PlayerDefConProps {
  defcon: DefConBarProps;
}

function PlayerDefCon({ defcon }: PlayerDefConProps) {
  return (
    <DefConBar
      current={defcon.current}
      threshold={defcon.threshold}
      percentage={defcon.percentage}
      awarded={defcon.awarded}
      {...(defcon.breakdown !== undefined ? { breakdown: defcon.breakdown } : {})}
    />
  );
}

interface WhatIfButtonProps {
  onPitch: boolean;
  onWhatIf: () => void;
}

function WhatIfButton({ onPitch, onWhatIf }: WhatIfButtonProps) {
  return (
    <Text
      render="button"
      role="button"
      fontFamily="body"
      fontSize={8}
      fontWeight="600"
      letterSpacing={0.2}
      color={`${onPitch ? 'stadiumAccent' : 'brand'} hover:${onPitch ? 'stadiumAccentStrong' : 'brandHover'}`}
      cursor="pointer"
      textAlign="center"
      onPress={onWhatIf}
    >
      What if?
    </Text>
  );
}

interface PlayerDetailLineProps {
  detail: string;
  accentColor: string | undefined;
  color: string | undefined;
}

function PlayerDetailLine({ detail, accentColor, color }: PlayerDetailLineProps) {
  return (
    <XStack alignItems="center" justifyContent="center" gap={4}>
      {accentColor ? <ClubDot backgroundColor={accentColor} /> : null}
      <Detail {...colorProp(color)}>{detail}</Detail>
    </XStack>
  );
}

interface FullPlayerProps {
  shirt: Omit<PlayerShirtProps, 'size'>;
  name: string;
  detail: string | undefined;
  compact: boolean;
  ownershipPercent: number | undefined;
  ownershipPartial: boolean;
  accentColor: string | undefined;
  defcon: DefConBarProps | undefined;
  onPitch: boolean;
  onWhatIf: (() => void) | undefined;
  colors: PlayerColors;
}

function FullPlayer({
  shirt,
  name,
  detail,
  compact,
  ownershipPercent,
  ownershipPartial,
  accentColor,
  defcon,
  onPitch,
  onWhatIf,
  colors,
}: FullPlayerProps) {
  return (
    <Wrap width={compact ? 56 : undefined}>
      <PlayerShirt {...shirt} size={compact ? 36 : 44} />
      <Name
        bench={shirt.bench}
        {...(compact ? { maxWidth: 54 } : {})}
        {...colorProp(colors.nameColor)}
      >
        {name}
      </Name>
      {detail ? (
        <PlayerDetailLine detail={detail} accentColor={accentColor} color={colors.detailColor} />
      ) : null}
      <PlayerOwnership
        ownershipPercent={ownershipPercent}
        ownershipPartial={ownershipPartial}
        color={colors.ownershipColor}
      />
      {defcon ? <PlayerDefCon defcon={defcon} /> : null}
      {onWhatIf && !shirt.bench ? <WhatIfButton onPitch={onPitch} onWhatIf={onWhatIf} /> : null}
    </Wrap>
  );
}

export function Player({
  name,
  detail,
  position = 'mid',
  badge,
  badgeTone = 'default',
  bench = false,
  compact = false,
  dense = false,
  kitUrl,
  kitUrl2x,
  ownershipPercent,
  ownershipPartial = false,
  accentColor,
  defcon,
  onPitch = false,
  onWhatIf,
}: PlayerProps) {
  const shirtKind: ShirtKind = bench ? 'bch' : position;
  const colors = playerColors(onPitch, bench);
  const shirt = { shirtKind, kitUrl, kitUrl2x, bench, badge, badgeTone };

  if (dense) {
    return (
      <DensePlayer
        shirt={shirt}
        name={name}
        detail={detail}
        ownershipPercent={ownershipPercent}
        ownershipPartial={ownershipPartial}
        accentColor={accentColor}
        colors={colors}
      />
    );
  }

  return (
    <FullPlayer
      shirt={shirt}
      name={name}
      detail={detail}
      compact={compact}
      ownershipPercent={ownershipPercent}
      ownershipPartial={ownershipPartial}
      accentColor={accentColor}
      defcon={defcon}
      onPitch={onPitch}
      onWhatIf={onWhatIf}
      colors={colors}
    />
  );
}
