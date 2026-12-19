interface DemoTeam {
  name: string;
  previousPoints: number;
  playerMultiplier: 1 | 2;
}

export interface MatchdayBriefInput {
  team: DemoTeam;
  rival: DemoTeam;
  player: string;
  basePointChange: number;
}

function applyChange(team: DemoTeam, basePointChange: number) {
  const change = basePointChange * team.playerMultiplier;
  return { ...team, currentPoints: team.previousPoints + change, change };
}

/** Explain the effect of one fixture revision, not a full scoring simulation. */
export function buildMatchdayBrief(input: MatchdayBriefInput) {
  const team = applyChange(input.team, input.basePointChange);
  const rival = applyChange(input.rival, input.basePointChange);
  const previous = team.previousPoints - rival.previousPoints;
  const current = team.currentPoints - rival.currentPoints;

  return {
    team,
    rival,
    gap: { previous, current, swing: current - previous },
    contributingPlayer: { name: input.player, basePointChange: input.basePointChange },
  };
}
