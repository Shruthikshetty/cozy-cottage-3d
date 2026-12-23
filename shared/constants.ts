import type { Needs } from './domain.ts';

export const SIM_SPEEDS = [0, 1, 2] as const;
export type SimSpeed = (typeof SIM_SPEEDS)[number];

export const DEFAULT_DAY = 1;
export const DEFAULT_TIME_MINUTES = 9 * 60;
export const MINUTES_PER_DAY = 1440;

export const DEFAULT_NEEDS: Readonly<Needs> = {
  energy: 80,
  hunger: 80,
  fun: 75,
  hygiene: 85,
};

export const NEED_MIN = 0;
export const NEED_MAX = 100;

export const HISTORY_THRESHOLD = 24;
export const KEEP_RECENT_MESSAGES = 8;
export const MAX_SHORT_TERM_CHARS = 1200;
export const MAX_PERSONALITY_CHARS = 900;
export const MAX_LONG_TERM_FACTS_PER_COMPRESSION = 5;
export const MAX_LONG_TERM_FACT_CHARS = 220;
export const MAX_DECISION_SAY_CHARS = 120;
export const MAX_CHAT_SAY_CHARS = 160;
export const MAX_CONVERSATION_LINE_CHARS = 160;
export const MAX_CONVERSATION_TURNS = 4;
export const CONVO_BREAK_HUNGER_THRESHOLD = 30;
export const CONVO_BREAK_ENERGY_THRESHOLD = 25;
export const CONVO_BREAK_HYGIENE_THRESHOLD = 25;
export const DEFAULT_AFFINITY = 25;
export const DEFAULT_RELATIONSHIP_LABEL = 'Roommates';
export const RECENT_MESSAGES_FOR_PROMPT = 6;
export const RAG_RESULTS_FOR_PROMPT = 3;
export const MEMORY_SNAPSHOT_RECENT_LIMIT = 12;
export const MEMORY_SNAPSHOT_LTM_LIMIT = 12;
