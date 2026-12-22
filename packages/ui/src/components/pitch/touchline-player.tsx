import { Text, XStack, YStack } from 'tamagui';

import { formatNumber, useTranslation } from '@simplyfpl/i18n';
import type { SupportedLocale, TranslationKey } from '@simplyfpl/i18n';

import { touchline as ink } from '../../theme';
import { DefConBar } from '../defcon-bar';
import type { DefConBarProps } from '../defcon-bar';
import type { ShirtKind } from '../shirt';
import { TouchlineShirt } from './touchline-shirt';

export interface TouchlinePlayer {
  key: number;
  name: string;
  position: ShirtKind;
  badge: string;
  detail: string;
  isCaptain?: boolean;
  isSub?: boolean;
  ownershipPercent?: number | undefined;
  defcon?: DefConBarProps | undefined;
}

export type OwnershipFor = (
  key: number,
  global: number | undefined
) => {
  ownershipPercent: number | undefined;
  ownershipPartial: boolean;
};

function ownership(player: TouchlinePlayer, locale: SupportedLocale, lookup?: OwnershipFor) {
  const resolved = lookup?.(player.key, player.ownershipPercent);
  const pct = resolved ? resolved.ownershipPercent : player.ownershipPercent;
  if (pct === undefined || !Number.isFinite(pct)) return null;
  return `${resolved?.ownershipPartial ? '~' : ''}${formatNumber(pct, locale, 1)}%`;
}

function shortName(p: TouchlinePlayer) {
  return p.isCaptain ? p.name.replace(/ \(C\)$/, '') : p.name;
}

function markers(p: TouchlinePlayer) {
  if (p.isCaptain) return 'C';
  return p.isSub ? 'S' : '';
}

function Shirt({ player: p }: { player: TouchlinePlayer }) {
  const mark = markers(p);
  return (
    <YStack position="relative" height={44} alignItems="center">
      <YStack
        position="absolute"
        bottom={0}
        width={49}
        height={8}
        borderRadius={99}
        backgroundColor={ink.deep}
        opacity={0.45}
      />
      <TouchlineShirt playerKey={p.key} keeper={p.position === 'gk'} width={44} />
      {mark ? (
        <YStack
          position="absolute"
          top={-4}
          right={-8}
          width={21}
          height={21}
          borderWidth={2}
          borderColor={ink.deep}
          borderRadius={99}
          backgroundColor={p.isCaptain ? ink.gold : ink.mint}
          alignItems="center"
          justifyContent="center"
        >
          <Text fontFamily="body" fontWeight="700" fontSize={12} color={ink.deep}>
            {mark}
          </Text>
        </YStack>
      ) : null}
    </YStack>
  );
}

function Starter({ player: p, selected }: { player: TouchlinePlayer; selected: boolean }) {
  const background = p.isCaptain ? ink.gold : ink.slate;
  return (
    <>
      <Shirt player={p} />
      <XStack
        width="100%"
        maxWidth={98}
        minHeight={26}
        alignItems="center"
        paddingHorizontal={2}
        borderWidth={1}
        borderBottomWidth={2}
        borderColor={selected ? ink.mint : ink.deep}
        borderTopColor={selected ? ink.mint : 'overlay6'}
        backgroundColor={background}
      >
        <Text
          numberOfLines={1}
          flex={1}
          minWidth={0}
          textAlign="center"
          fontFamily="body"
          fontWeight="700"
          fontSize={13}
          color={p.isCaptain ? ink.night : ink.cream}
        >
          {shortName(p)}
        </Text>
        <Text
          fontFamily="mono"
          fontSize={14}
          color={p.isCaptain ? ink.night : ink.gold}
          borderLeftWidth={1}
          borderColor={p.isCaptain ? ink.ink : 'overlay6'}
          minWidth={18}
          textAlign="center"
          paddingHorizontal={2}
        >
          {p.badge}
        </Text>
      </XStack>
    </>
  );
}

interface TileProps {
  player: TouchlinePlayer;
  bench: boolean;
  list: boolean;
  selected: boolean;
  onPress: () => void;
  ownershipFor?: OwnershipFor | undefined;
}

const LIST = { gap: 8, padding: 9, shirt: 27, name: 14, badge: 15, color: ink.gold };
const BENCH = { gap: 3, padding: 3, shirt: 21, name: 12, badge: 13, color: ink.pale };

function CompactMark({ player, list }: { player: TouchlinePlayer; list: boolean }) {
  const isNamedCaptain = list && player.isCaptain && player.name.endsWith(' (C)');
  const mark = isNamedCaptain ? '' : markers(player);
  if (!mark) return null;
  return (
    <Text fontFamily="body" fontWeight="700" fontSize={12} color={ink.mint}>
      {mark}
    </Text>
  );
}

interface OwnershipTextProps extends Pick<TileProps, 'player' | 'ownershipFor'> {
  detail?: boolean;
}

function OwnershipText({ player, ownershipFor, detail = false }: OwnershipTextProps) {
  const { locale } = useTranslation();
  const own = ownership(player, locale, ownershipFor);
  if (!own) return null;
  const extra = detail ? { testID: 'touchline-ownership', fontSize: 13 } : { fontSize: 12 };
  return (
    <Text {...extra} fontFamily="mono" color={ink.pale}>
      {own}
    </Text>
  );
}

function Compact({ player: p, list, selected, ownershipFor }: TileProps) {
  const style = list ? LIST : BENCH;
  const name = list ? p.name : shortName(p);
  return (
    <XStack
      backgroundColor={ink.slate}
      width="100%"
      minHeight={44}
      alignItems="center"
      paddingHorizontal={style.padding}
      gap={style.gap}
      borderWidth={1}
      borderColor={selected ? ink.mint : ink.night}
    >
      <TouchlineShirt playerKey={p.key} keeper={p.position === 'gk'} width={style.shirt} />
      <Text
        fontFamily="body"
        fontSize={style.name}
        color={ink.cream}
        fontWeight="700"
        flex={1}
        minWidth={0}
        numberOfLines={1}
      >
        {name}
      </Text>
      <CompactMark player={p} list={list} />
      {list ? (
        <Text color={ink.pale} fontFamily="body" fontSize={12} numberOfLines={1} flex={1}>
          {p.detail}
        </Text>
      ) : null}
      {list ? <OwnershipText player={p} ownershipFor={ownershipFor} /> : null}
      <Text fontFamily="mono" fontSize={style.badge} color={style.color}>
        {p.badge}
      </Text>
      {list ? (
        <Text fontFamily="body" fontSize={17} color={ink.mint}>
          ›
        </Text>
      ) : null}
    </XStack>
  );
}

type Translate = (key: TranslationKey) => string;

function playerLabel(p: TouchlinePlayer, bench: boolean, t: Translate) {
  return [
    shortName(p),
    p.isCaptain ? t('live_event.captain') : '',
    p.isSub ? 'S' : '',
    bench ? t('pitch.bench_divider') : '',
    `${p.badge} ${t('shared.pts')}`,
    p.detail,
  ]
    .filter(Boolean)
    .join(', ');
}

export function TouchlineTile(props: TileProps) {
  const { player, bench, list, selected, onPress } = props;
  const { t } = useTranslation();
  return (
    <YStack
      render="button"
      role="button"
      testID={`touchline-player-${player.key}`}
      aria-label={playerLabel(player, bench, t)}
      aria-expanded={selected}
      onPress={onPress}
      cursor="pointer"
      alignItems="center"
      justifyContent="center"
      padding={0}
      minWidth={0}
      minHeight={44}
      borderWidth={0}
      backgroundColor="transparent"
      opacity="1 press:0.72"
      {...(list ? { width: '100%' as const } : { flex: 1 })}
    >
      {list || bench ? <Compact {...props} /> : <Starter player={player} selected={selected} />}
    </YStack>
  );
}

interface DetailProps {
  player: TouchlinePlayer;
  ownershipFor?: OwnershipFor | undefined;
  onWhatIf?: (() => void) | undefined;
}

export function TouchlineDetail({ player, ownershipFor, onWhatIf }: DetailProps) {
  const { t } = useTranslation();
  return (
    <XStack
      padding={9}
      backgroundColor={ink.night}
      alignItems="center"
      gap={12}
      borderLeftWidth={3}
      borderColor={ink.mint}
      aria-live="polite"
      testID="touchline-detail"
    >
      <YStack flex={1} minWidth={0} gap={3}>
        <Text fontFamily="body" fontWeight="700" fontSize={15} color={ink.cream}>
          {player.name}
        </Text>
        <Text fontFamily="body" fontSize={13} color={ink.pale}>
          {player.detail}
        </Text>
        <OwnershipText player={player} ownershipFor={ownershipFor} detail />
        {player.defcon ? <DefConBar {...player.defcon} /> : null}
      </YStack>
      <Text fontFamily="mono" fontSize={15} color={ink.gold}>
        {player.badge} {t('shared.pts')}
      </Text>
      {onWhatIf ? (
        <Text
          render="button"
          role="button"
          onPress={onWhatIf}
          cursor="pointer"
          fontSize={13}
          fontWeight="700"
          fontFamily="body"
          minHeight={44}
          backgroundColor={ink.gold}
          color={ink.deep}
          padding={10}
        >
          {t('touchline.what_if')}
        </Text>
      ) : null}
    </XStack>
  );
}
