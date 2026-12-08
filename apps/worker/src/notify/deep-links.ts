import type { NotificationEvent } from '@simplyfpl/types';

const BASE_URL = 'https://simplyfpl.com';

function linkWithParam(
  value: string | undefined,
  withValue: (v: string) => string,
  fallback: string
): string {
  return value ? `${BASE_URL}${withValue(value)}` : `${BASE_URL}${fallback}`;
}

type LinkBuilder = (params?: Record<string, string>) => string;

function liveTeamLink(params?: Record<string, string>): string {
  return linkWithParam(params?.['entryId'], (id) => `/live/team/${id}`, '/live');
}

const LINK_BUILDERS: Record<NotificationEvent, LinkBuilder> = {
  deadline_reminder: () => `${BASE_URL}/`,
  captain_scored: liveTeamLink,
  bonus_confirmed: () => `${BASE_URL}/live`,
  price_drop: (params) =>
    linkWithParam(params?.['playerId'], (id) => `/prices?focus=${id}`, '/prices'),
  rank_swing: liveTeamLink,
  goal_scored: liveTeamLink,
  assist: liveTeamLink,
  red_card: liveTeamLink,
  player_availability_changed: (params) =>
    linkWithParam(params?.['entryId'], (id) => `/news/entry/${id}`, '/news'),
};

export function buildDeepLink(event: NotificationEvent, params?: Record<string, string>): string {
  return LINK_BUILDERS[event](params);
}
