import { useState } from 'react';

import { computeSeasonDefConRate, formatPrice, getClubColor } from '@simplyfpl/fpl-client';
import type { FplPlayer, SlimPriceChange } from '@simplyfpl/types';
import {
  Button,
  Card,
  FilterButton,
  FNote,
  PageHeader,
  PriceRow,
  SkeletonPrices,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { useBootstrap, usePrices } from '@/queries/fpl';

/** Rows rendered before the user asks for the rest. */
const INITIAL_ROWS = 30;

const FILTERS = ['All', 'Risers', 'Fallers', 'GK', 'DEF', 'MID', 'FWD'] as const;
type Filter = (typeof FILTERS)[number];

const POSITION_BY_ELEMENT_TYPE: Record<number, Filter | undefined> = {
  1: 'GK',
  2: 'DEF',
  3: 'MID',
  4: 'FWD',
};

function toPriceRow(change: SlimPriceChange, bootstrapById: Map<number, FplPlayer>) {
  const positionLabel = POSITION_BY_ELEMENT_TYPE[change.element_type] ?? 'MID';
  const player = bootstrapById.get(change.id);
  const defconRate = player ? computeSeasonDefConRate(change.element_type, player) : null;
  const defconBar = defconRate?.eligible
    ? {
        percentage: defconRate.percentage,
        breakdown: `${defconRate.cbitPer90.toFixed(1)} CBIT/90 vs ${defconRate.threshold} threshold`,
      }
    : undefined;
  return {
    id: change.id,
    name: change.web_name,
    club: `${positionLabel} · ${change.team_name} · ${formatPrice(change.now_cost)}`,
    accentColor: getClubColor(change.team_name),
    flow: change.direction,
    value: change.direction === 'rise' ? '+0.1m' : '−0.1m',
    progressPercent: change.progress_percent,
    locked: change.locked_until !== null,
    position: positionLabel,
    defconBar,
  };
}

type PriceRowData = ReturnType<typeof toPriceRow>;

function matchesFilter(row: PriceRowData, filter: Filter): boolean {
  if (filter === 'All') return true;
  if (filter === 'Risers') return row.flow === 'rise';
  if (filter === 'Fallers') return row.flow === 'fall';
  return row.position === filter;
}

interface PriceListProps {
  rows: PriceRowData[];
}

function PriceList({ rows }: PriceListProps) {
  return (
    <Card>
      {rows.length === 0 ? (
        <YStack paddingHorizontal={16} paddingVertical={28} alignItems="center">
          <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
            No price changes match this filter.
          </Text>
        </YStack>
      ) : (
        rows.map((row, i) => (
          <PriceRow
            key={row.id}
            index={i + 1}
            name={row.name}
            club={row.club}
            flow={row.flow}
            value={row.value}
            progressPercent={row.progressPercent}
            locked={row.locked}
            accentColor={row.accentColor}
            defconBar={row.defconBar}
            last={i === rows.length - 1}
          />
        ))
      )}
    </Card>
  );
}

interface FilterBarProps {
  filter: Filter;
  onSelect: (filter: Filter) => void;
}

function FilterBar({ filter, onSelect }: FilterBarProps) {
  return (
    <XStack gap={8} flexWrap="wrap">
      {FILTERS.map((f) => (
        <FilterButton key={f} active={f === filter} onPress={() => onSelect(f)}>
          {f}
        </FilterButton>
      ))}
    </XStack>
  );
}

export function PricesView() {
  const { data: prices, isLoading, isError } = usePrices();
  const { data: bootstrap } = useBootstrap();
  const [filter, setFilter] = useState<Filter>('All');
  const [isShowingAll, setShowAll] = useState(false);

  const bootstrapById = bootstrap
    ? new Map(bootstrap.elements.map((e) => [e.id, e]))
    : new Map<number, FplPlayer>();

  const rows = !prices ? [] : prices.changes.map((change) => toPriceRow(change, bootstrapById));

  const filteredRows = rows.filter((r) => matchesFilter(r, filter));
  // A first screenful, then the rest on request. Rendering every row up front
  // kept a long list mounted behind the other tabs and made the app sluggish.
  const visibleRows = isShowingAll ? filteredRows : filteredRows.slice(0, INITIAL_ROWS);

  return (
    <Screen testID="screen-prices" topInset>
      <PageHeader
        compact
        tone="stadium"
        title="Price Changes"
        meta="FPL’s own price tracker · 100% means a change is due"
      />

      <FilterBar filter={filter} onSelect={setFilter} />

      {isLoading ? <SkeletonPrices /> : null}

      {isError ? (
        <Card paddingHorizontal={16} paddingVertical={28}>
          <Text fontFamily="$body" fontSize={13} color="$danger" textAlign="center">
            Couldn't load price data right now.
          </Text>
        </Card>
      ) : null}

      {!isLoading && !isError ? <PriceList rows={visibleRows} /> : null}

      {!isShowingAll && filteredRows.length > INITIAL_ROWS ? (
        <XStack>
          <Button tone="ghost" size="sm" onPress={() => setShowAll(true)}>
            {`Show all ${filteredRows.length}`}
          </Button>
        </XStack>
      ) : null}

      <FNote>
        Progress and direction are FPL’s own figures. Players at least halfway to a change are
        listed, closest first.
      </FNote>
    </Screen>
  );
}
