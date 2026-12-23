export type SupportedProvider = 'google' | 'gateway';

export interface CharacterBackgroundFact {
  content: string;
  importance: number;
}

export interface CharacterConfig {
  id: string;
  name: string;
  /** Optional AI provider override for this character (defaults to 'google'). */
  provider?: SupportedProvider;
  /** Optional model override for this character (defaults to the provider's default model). */
  model?: string;
  personality: string;
  shortTermMemory: string;
  backgroundFacts: CharacterBackgroundFact[];
}

export type MessageRole = 'user' | 'assistant' | 'event';

export interface CharacterRow {
  id: string;
  name: string;
  personality: string;
  short_term_memory: string;
  updated_at: string;
}

export interface MessageRow {
  id: number;
  character_id: string;
  role: MessageRole;
  content: string;
  created_at: string;
}

export interface LongTermMemoryRow {
  id: number;
  character_id: string;
  content: string;
  importance: number;
  created_at: string;
}

export interface CompressionCommit {
  characterId: string;
  shortTermMemory: string;
  personality: string;
  archivedIds: number[];
  longTermFacts: Array<{ content: string; importance?: number }>;
}
