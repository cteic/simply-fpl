import { buildMatchdayBrief } from '@simplyfpl/fpl-client';
import type { MatchdayBriefInput } from '@simplyfpl/fpl-client';

import type { McpTool, ToolDefinition, ToolResult } from './protocol';

const TEAM_NAME = 'Harbour Demo XI';
const RIVAL_NAME = 'Lighthouse Demo XI';
const DEMO_PLAYER = 'Demo Forward A';

interface DemoScenario extends MatchdayBriefInput {
  asOf: string;
  previousAsOf: string;
  revision: number;
  event: 'goal-credited' | 'goal-removed';
  explanation: string;
}

const DEMO_SCENARIOS = {
  'captain-swing': {
    asOf: '2099-12-26T15:22:00Z',
    previousAsOf: '2099-12-26T15:21:00Z',
    revision: 1,
    event: 'goal-credited',
    team: { name: TEAM_NAME, previousPoints: 28, playerMultiplier: 2 },
    rival: { name: RIVAL_NAME, previousPoints: 31, playerMultiplier: 1 },
    player: DEMO_PLAYER,
    basePointChange: 4,
    explanation: 'Both teams gained points for the goal, but only Harbour captained the scorer.',
  },
  'goal-correction': {
    asOf: '2099-12-26T15:24:00Z',
    previousAsOf: '2099-12-26T15:22:00Z',
    revision: 2,
    event: 'goal-removed',
    team: { name: TEAM_NAME, previousPoints: 36, playerMultiplier: 2 },
    rival: { name: RIVAL_NAME, previousPoints: 35, playerMultiplier: 1 },
    player: DEMO_PLAYER,
    basePointChange: -4,
    explanation: 'The goal was removed. Harbour lost twice as many points because of captaincy.',
  },
} satisfies Record<string, DemoScenario>;

const SCENARIO_NAMES = Object.keys(DEMO_SCENARIOS);

const DEMO_BRIEF_DEFINITION: ToolDefinition = {
  name: 'get_matchday_brief',
  title: 'Get a fictional matchday brief',
  description:
    'Explain a captaincy swing or scoring correction in a fictional matchday. Compares two demo teams before and after the update. Never reads a real team or live feed.',
  inputSchema: {
    type: 'object',
    properties: {
      demoScenario: {
        type: 'string',
        enum: SCENARIO_NAMES,
        description: 'Choose a fictional scoring update. No account or team ID is needed.',
      },
    },
    required: ['demoScenario'],
    additionalProperties: false,
  },
};

function isScenarioName(value: unknown): value is keyof typeof DEMO_SCENARIOS {
  return typeof value === 'string' && SCENARIO_NAMES.includes(value);
}

function invalidScenario(): ToolResult {
  return {
    content: [
      {
        type: 'text',
        text: 'Provide only demoScenario: captain-swing or goal-correction. No account ID is needed.',
      },
    ],
    isError: true,
  };
}

function demoBrief(demoScenario: keyof typeof DEMO_SCENARIOS) {
  const scenario = DEMO_SCENARIOS[demoScenario];

  return {
    demoScenario,
    source: { kind: 'synthetic', fixture: 'matchday-demo-v1', revision: scenario.revision },
    previousAsOf: scenario.previousAsOf,
    asOf: scenario.asOf,
    phase: 'simulated-live',
    status: 'provisional',
    ...buildMatchdayBrief(scenario),
    event: scenario.event,
    explanation: scenario.explanation,
    nextCheck: 'Compare the next simulated revision before treating the gap as final.',
    caveats: [
      'All teams, events, points and timestamps in this response are fictional.',
      'A positive gap means the demo team leads the rival; this is not a league table.',
    ],
  };
}

export function createMatchdayBriefTool(): McpTool {
  return {
    definition: DEMO_BRIEF_DEFINITION,
    execute: (args) => {
      const chosen = args['demoScenario'];
      if (
        Object.keys(args).length !== 1 ||
        !Object.hasOwn(args, 'demoScenario') ||
        !isScenarioName(chosen)
      ) {
        return Promise.resolve(invalidScenario());
      }
      return Promise.resolve({
        content: [{ type: 'text', text: JSON.stringify(demoBrief(chosen), null, 2) }],
      });
    },
  };
}
