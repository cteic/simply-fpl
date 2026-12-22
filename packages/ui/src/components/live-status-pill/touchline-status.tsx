import { Text, XStack } from 'tamagui';

import { t } from '@simplyfpl/i18n';

import { touchline } from '../../theme/touchline';
import type { LiveStatusPillProps } from './live-status-pill';

function Rank({
  rank,
  direction,
  movement,
  moveLabel,
}: LiveStatusPillProps & { moveLabel: string }) {
  if (rank === undefined || rank === null) return null;
  return (
    <XStack alignItems="center" gap={5}>
      <Text display="flex sm:none" color={touchline.pale} fontFamily="body" fontSize={11}>
        {t('shared.rank')}
      </Text>
      <Text
        data-testid="live-status-pill-rank"
        fontFamily="mono"
        fontSize="13px sm:12px"
        color={touchline.cream}
      >
        {rank.toLocaleString()}
      </Text>
      {movement && direction && direction !== 'flat' ? (
        <Text
          display="flex md:none"
          fontFamily="mono"
          fontSize={11}
          color={direction === 'up' ? touchline.mint : touchline.paper}
        >
          {direction === 'up' ? '↑' : '↓'}
          {moveLabel}
        </Text>
      ) : null}
    </XStack>
  );
}

function Deselect({ onDeselect }: { onDeselect: () => void }) {
  return (
    <XStack
      render={<button type="button" aria-label={t('live_status_pill.deselect_title')} />}
      onPress={onDeselect}
      cursor="pointer"
      alignItems="center"
      justifyContent="center"
      width={26}
      height={30}
    >
      <Text aria-hidden color={touchline.paper} fontSize={18}>
        ×
      </Text>
    </XStack>
  );
}

export function TouchlinePill(
  props: LiveStatusPillProps & { age: 'fresh' | 'stale' | 'cold'; moveLabel: string }
) {
  const { liveLabel, rank, teamId, onDeselect, href } = props;
  const { deadlineLabel, deadlineCountdown } = props;
  const hasRank = rank !== null && rank !== undefined;
  const tone = props.age;
  const indicator = { fresh: touchline.mint, stale: touchline.gold, cold: touchline.paper };
  return (
    <XStack
      data-testid="live-status-pill"
      backgroundColor={touchline.deep}
      paddingHorizontal="10px sm:4px"
      minHeight={32}
      alignItems="center"
      gap="4px sm:2px"
    >
      <XStack render={<a href={href} />} gap="8px sm:5px" alignItems="center">
        <XStack width={6} height={6} borderRadius={999} backgroundColor={indicator[tone]} />
        <Text
          color={indicator[tone]}
          fontFamily="body"
          fontWeight="700"
          fontSize={12}
          display={hasRank ? 'flex sm:none' : 'flex'}
        >
          {liveLabel}
        </Text>
        {hasRank ? <Rank {...props} /> : null}
        {teamId ? (
          <Text display="flex md:none" fontFamily="mono" fontSize={11} color={touchline.pale}>
            {t('shared.team')} {teamId}
          </Text>
        ) : null}
        {deadlineLabel && deadlineCountdown ? (
          <Text display="flex md:none" fontFamily="mono" fontSize={11} color={touchline.gold}>
            {deadlineLabel} {deadlineCountdown}
          </Text>
        ) : null}
      </XStack>
      {teamId && onDeselect ? <Deselect onDeselect={onDeselect} /> : null}
    </XStack>
  );
}
