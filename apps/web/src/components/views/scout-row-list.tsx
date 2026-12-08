import { ScoutEventRow } from '@simplyfpl/ui';

import type { ScoutRowModel } from './scout-rows';

interface ScoutRowListProps {
  rows: ScoutRowModel[];
}

export function ScoutRowList({ rows }: ScoutRowListProps) {
  return (
    <>
      {rows.map((row, i) => (
        <ScoutEventRow
          key={row.id}
          tone={row.tone}
          chipLabel={row.chipLabel}
          title={row.title}
          meta={row.meta}
          last={i === rows.length - 1}
        />
      ))}
    </>
  );
}
