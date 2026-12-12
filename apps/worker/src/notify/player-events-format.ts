export interface ElementNewEvents {
  elementId: number;
  playerName: string;
  isCaptain: boolean;
  captainMultiplier: number;
  newGoals: number;
  newAssists: number;
  redCard: boolean;
  livePoints: number;
}

export function formatPlayerEventsBody(events: ElementNewEvents[]): string {
  const parts: string[] = [];
  for (const ev of events) {
    const prefix = ev.isCaptain ? `${ev.playerName} (C)` : ev.playerName;
    if (ev.newGoals > 0) {
      const label = ev.newGoals === 1 ? 'scored' : `scored x${ev.newGoals}`;
      const pts = ev.livePoints > 0 ? ` — ${ev.livePoints}pts` : '';
      parts.push(`${prefix} ${label}${pts}`);
    }
    if (ev.newAssists > 0) {
      const label = ev.newAssists === 1 ? 'assist' : `${ev.newAssists} assists`;
      parts.push(`${prefix} ${label}`);
    }
    if (ev.redCard) {
      parts.push(`${prefix} red card`);
    }
  }
  const body = parts.join(' · ');
  return body.length > 120 ? `${body.slice(0, 117)}...` : body;
}

export function buildNotificationTitle(events: ElementNewEvents[]): string {
  if (events.length === 1) {
    const ev = events[0];
    if (!ev) return 'Squad update';
    if (ev.isCaptain && ev.newGoals > 0) return `${ev.playerName} scored (C)`;
    if (ev.newGoals > 0) return `${ev.playerName} scored`;
    if (ev.redCard) return `${ev.playerName} red card`;
    if (ev.newAssists > 0) return `${ev.playerName} assist`;
  }
  return 'Squad update';
}

export function pickPrimaryEvent(
  userEvents: ElementNewEvents[]
): 'goal_scored' | 'assist' | 'red_card' {
  if (userEvents.find((e) => e.newGoals > 0)) {
    return 'goal_scored';
  }
  if (userEvents.find((e) => e.newAssists > 0)) {
    return 'assist';
  }
  return 'red_card';
}
