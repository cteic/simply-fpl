export interface DenseCaption {
  detail: string | null;
  ownership: string | null;
}

function ownershipLabelFor(
  ownershipPercent: number | undefined,
  ownershipPartial: boolean
): string | null {
  const hasOwnership = ownershipPercent !== undefined && Number.isFinite(ownershipPercent);
  return hasOwnership ? `${ownershipPartial ? '~' : ''}${ownershipPercent.toFixed(0)}%` : null;
}

/**
 * The caption under a dense pitch player, as two short lines. A 62pt cell
 * cannot hold "ARS · TBP · 35%" on one line: the ownership was cut off and
 * the text ran into the next player. Club and status go on the first line,
 * ownership on its own second line.
 */
export function denseCaption(
  detail: string | undefined,
  ownershipPercent: number | undefined,
  ownershipPartial: boolean
): DenseCaption {
  return {
    detail: detail ? detail : null,
    ownership: ownershipLabelFor(ownershipPercent, ownershipPartial),
  };
}
