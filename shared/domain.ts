export const ACTION_IDS = [
  'bed',
  'bed_maya',
  'lamp',
  'wardrobe',
  'bathtub',
  'tv',
  'sofa',
  'fridge',
  'stove',
  'bench',
  'mailbox',
] as const;

export type ActionId = (typeof ACTION_IDS)[number];

export const CHARACTER_IDS = ['alex', 'maya'] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

export interface Needs {
  energy: number;
  hunger: number;
  fun: number;
  hygiene: number;
}

export type NeedsKey = keyof Needs;

export interface UtilityDecision {
  actionId: ActionId;
  say: string;
}

export function formatClock24(timeMinutes: number): string {
  const total = Math.floor(timeMinutes);
  const h24 = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatClock12(timeMinutes: number): string {
  const total = Math.floor(timeMinutes);
  const h24 = Math.floor(total / 60) % 24;
  const m = total % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

/**
 * Zero-token utility fallback shared by server and client so residents always
 * pick a sensible action even when no AI key is configured or the server is offline.
 */
export function pickUtilityAction(needs: Needs): UtilityDecision {
  const entries: Array<{ val: number; actionId: ActionId; say: string }> = [
    {
      val: needs.hunger,
      actionId: needs.hunger < 45 ? 'stove' : 'fridge',
      say: 'Time for a bite!',
    },
    {
      val: needs.energy,
      actionId: needs.energy < 50 ? 'bed' : 'sofa',
      say: 'Could use a quick rest.',
    },
    { val: needs.hygiene, actionId: 'bathtub', say: 'A warm bath sounds nice.' },
    { val: needs.fun, actionId: needs.fun < 40 ? 'tv' : 'bench', say: 'Taking a little break.' },
  ];
  entries.sort((a, b) => a.val - b.val);
  return { actionId: entries[0].actionId, say: entries[0].say };
}

export interface DecideRequest {
  characterId: string;
  day: number;
  timeMinutes: number;
  needs: Needs;
}

export interface DecideResponse {
  actionId: ActionId;
  say: string;
  source: 'ai' | 'utility' | 'offline';
  compressed?: boolean;
}

export interface ChatRequest {
  characterId: string;
  message: string;
  day: number;
  timeMinutes: number;
  needs: Needs;
}

export interface ChatResponse {
  say: string;
  actionId: ActionId | null;
  source: 'ai' | 'utility' | 'offline';
  compressed?: boolean;
}

export interface RelationshipState {
  fromId: CharacterId;
  toId: CharacterId;
  /** Sentiment/affinity from -100 (intense dislike/hate) through 0 (neutral) to +100 (deep affection/love/besties). */
  affinity: number;
  /** Dynamic AI-chosen label, e.g. 'Besties', 'Rivals', 'Annoyed', 'Fond', 'Crush', 'Distrustful', 'Cold'. */
  label: string;
  /** Short first-person summary of how `fromId` currently feels about `toId`. */
  feeling: string;
  conversationsCount: number;
  lastSummary: string;
  updatedAt: string;
}

export interface ResidentChatLine {
  speakerId: CharacterId;
  line: string;
  source: 'ai' | 'fallback';
  model?: string;
}

export interface ResidentConversationRequest {
  speakerId: CharacterId;
  listenerId: CharacterId;
  day: number;
  timeMinutes: number;
  speakerNeeds: Needs;
  listenerNeeds: Needs;
}

export interface ResidentConversationResponse {
  lines: ResidentChatLine[];
  relationships: RelationshipState[];
  deltas: Array<{
    fromId: CharacterId;
    toId: CharacterId;
    affinityDelta: number;
    label: string;
    feeling: string;
  }>;
  summary: string;
  endedReason: 'hard_cap' | 'need_break' | 'resident_ended';
  endedDetail?: string;
  source: 'ai' | 'fallback';
}

export interface MemorySnapshot {
  dbPath?: string;
  historyThreshold?: number;
  messageCount?: number;
  provider?: string;
  model?: string;
  aiEnabled?: boolean;
  relationships?: RelationshipState[];
  character?: {
    id: string;
    name: string;
    personality: string;
    short_term_memory: string;
    updated_at: string;
  };
  longTermMemories?: Array<{
    id: number;
    content: string;
    importance: number;
    created_at: string;
  }>;
}
