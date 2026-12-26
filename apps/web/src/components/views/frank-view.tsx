'use client';

import { useThemeName } from 'tamagui';

import { t } from '@simplyfpl/i18n';
import type { FrankWeeklyPayload } from '@simplyfpl/types';
import {
  Card,
  FNote,
  PageHeader,
  PageShell,
  SectionHeader,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { IS_FRANK_ONDEMAND_ENABLED } from '@/lib/feature-flags';
import { useFrankWeekly } from '@/queries/frank';

import { AskFrankForm } from './frank-ask-form';
import { FrankPaper } from './frank-paper';
import { AiChip } from './frank-parts';
import { TouchlineFrankPage } from './touchline-frank-page';

const DISCLAIMER =
  'Frank is an AI coach powered by Claude. Advice is generated weekly and may not reflect late-breaking news. Always verify player availability before finalising your team.';

function captainTitle(gameweek: number) {
  return `Captain picks · GW${gameweek}`;
}

interface CandidateRowProps {
  name: string;
  team: string;
  reason: string;
  last: boolean;
}

function CandidateRow({ name, team, reason, last }: CandidateRowProps) {
  return (
    <YStack
      paddingHorizontal={16}
      paddingVertical={14}
      borderBottomWidth={last ? 0 : 1}
      borderBottomColor="border"
      borderStyle="solid"
    >
      <XStack alignItems="center" gap={8} marginBottom={4}>
        <Text fontFamily="body" fontSize={13} fontWeight="600" color="color">
          {name}
        </Text>
        <Text fontFamily="mono" fontSize={10} color="colorSubtle">
          {team}
        </Text>
      </XStack>
      <Text fontFamily="body" fontSize={12} color="colorMuted" lineHeight="18px">
        {reason}
      </Text>
    </YStack>
  );
}

function FrankStatusCard({ message }: { message: string }) {
  return (
    <Card paddingHorizontal={16} paddingVertical={28} alignItems="center" marginBottom={20}>
      <Text fontFamily="body" fontSize={12} color="colorSubtle">
        {message}
      </Text>
    </Card>
  );
}

function FrankWeeklyAdvice({ data }: { data: FrankWeeklyPayload }) {
  return (
    <>
      {data.chipNote ? (
        <>
          <SectionHeader title={t('frank.chip_watch_title')} />
          <Card marginBottom={20}>
            <YStack paddingHorizontal={16} paddingVertical={14}>
              <Text fontFamily="body" fontSize={12} color="colorMuted" lineHeight="18px">
                {data.chipNote}
              </Text>
            </YStack>
          </Card>
        </>
      ) : null}

      <SectionHeader title={captainTitle(data.gameweek)} />
      <Card marginBottom={20}>
        {data.captainCandidates.map((c, i) => (
          <CandidateRow
            key={`cap-${c.name}`}
            name={c.name}
            team={c.team}
            reason={c.reason}
            last={i === data.captainCandidates.length - 1}
          />
        ))}
      </Card>

      <SectionHeader title={t('frank.transfer_targets_title')} />
      <Card marginBottom={20}>
        {data.transferTargets.map((c, i) => (
          <CandidateRow
            key={`xfer-${c.name}`}
            name={c.name}
            team={c.team}
            reason={c.reason}
            last={i === data.transferTargets.length - 1}
          />
        ))}
      </Card>
    </>
  );
}

function FrankAdvice({ query }: { query: ReturnType<typeof useFrankWeekly> }) {
  if (query.isLoading) return <FrankStatusCard message="Loading Frank's advice…" />;
  return (
    <>
      {query.isError ? (
        <FrankStatusCard message="Frank's advice isn't ready yet. Check back after the next deadline." />
      ) : null}
      {query.data ? <FrankWeeklyAdvice data={query.data} /> : null}
    </>
  );
}

export function FrankView() {
  const query = useFrankWeekly();
  const isTouchline = useThemeName() === 'touchline';

  const title = (
    <XStack alignItems="center" gap={10}>
      <Text render="h1" fontFamily="body" fontSize={21} fontWeight="600" color="#FFFFFF">
        Frank
      </Text>
      <AiChip />
    </XStack>
  );

  const askFrank = IS_FRANK_ONDEMAND_ENABLED ? <AskFrankForm /> : null;
  const paper =
    isTouchline && query.isSuccess ? (
      <FrankPaper
        data={query.data}
        captainTitle={captainTitle(query.data.gameweek)}
        disclaimer={DISCLAIMER}
      />
    ) : null;
  const content = (
    <>
      <FrankAdvice query={query} />
      {askFrank}
      <FNote>{DISCLAIMER}</FNote>
    </>
  );

  return (
    <PageShell>
      <style>{`
        @keyframes frank-cursor-blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0; }
        }
      `}</style>
      {isTouchline ? (
        <TouchlineFrankPage gameweek={query.data?.gameweek} paper={paper}>
          {paper ? askFrank : content}
        </TouchlineFrankPage>
      ) : (
        <>
          <PageHeader tone="stadium" title={title} meta={t('frank.page_meta')} />
          {content}
        </>
      )}
    </PageShell>
  );
}
