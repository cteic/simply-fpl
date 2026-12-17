import { runScheduled } from './cohort/cohort';
import type { Env } from './env';
import { FRANK_WEEKLY_CRON, runFrankWeekly } from './frank/weekly-cache';
import { GW38_CAPTURE_CRON, GW38_CAPTURE_GW, isWithinGw38CaptureWindow } from './gw38-capture';
import { LIVE_INTERNAL_SECRET_HEADER } from './live-gw/guard';
import { warmNewsCache } from './news';
import { runCaptainScoredCheck } from './notify/captain-scored';
import { runDeadlineReminder } from './notify/deadline-reminder';
import { runLeagueRankAlertCheck } from './notify/league-rank-alert';
import { runPlayerAvailabilityCheck } from './notify/player-availability';
import { runPlayerEventsCheck } from './notify/player-events';
import { warmPricesCache } from './prices';
import { RIVALS_WARM_CRON, runRivalsWarm } from './rivals-warm';
import { routeRequest } from './router';
import { runComparison } from './vs/scheduled';

export { LiveGwDO } from './live-gw-do';
export { CohortLockDO } from './cohort/lock-do';
export type { Env } from './env';

const VS_COMPARISON_CRON = '0 6 * * 1';
const DEADLINE_REMINDER_CRON = '30 17 * * *';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return routeRequest(request, env, ctx);
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    if (event.cron === GW38_CAPTURE_CRON) {
      if (isWithinGw38CaptureWindow(event.scheduledTime)) {
        const id = env.LIVE_GW.idFromName(`gw:${GW38_CAPTURE_GW}`);
        const stub = env.LIVE_GW.get(id);
        await stub
          .fetch(`https://capture.internal/live/ws?gw=${GW38_CAPTURE_GW}&capture-tick=1`, {
            headers: { [LIVE_INTERNAL_SECRET_HEADER]: env.LIVE_INTERNAL_SECRET ?? '' },
          })
          .catch(() => undefined);
      }
      return;
    }
    if (event.cron === VS_COMPARISON_CRON) {
      await runComparison(env, { now: new Date(event.scheduledTime) });
      return;
    }
    if (event.cron === FRANK_WEEKLY_CRON) {
      await runFrankWeekly(env).catch(() => undefined);
      return;
    }
    if (event.cron === DEADLINE_REMINDER_CRON) {
      await runDeadlineReminder(env, event.scheduledTime).catch(() => undefined);
      return;
    }
    if (event.cron === RIVALS_WARM_CRON) {
      ctx.waitUntil(runRivalsWarm(env).catch(() => undefined));
      return;
    }
    await warmPricesCache(env, ctx).catch(() => undefined);
    await warmNewsCache(env).catch(() => undefined);
    await runPlayerAvailabilityCheck(env).catch(() => undefined);
    await runDeadlineReminder(env, event.scheduledTime).catch(() => undefined);
    await runScheduled(event.scheduledTime, env, ctx);
    await runCaptainScoredCheck(env).catch(() => undefined);
    await runPlayerEventsCheck(env).catch(() => undefined);
    await runLeagueRankAlertCheck(env).catch(() => undefined);
  },
};
