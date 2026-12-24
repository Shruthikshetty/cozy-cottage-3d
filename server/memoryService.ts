import { generateText, Output } from 'ai';
import { z } from 'zod';
import {
  HISTORY_THRESHOLD,
  KEEP_RECENT_MESSAGES,
  MAX_LONG_TERM_FACTS_PER_COMPRESSION,
  MAX_LONG_TERM_FACT_CHARS,
  MAX_PERSONALITY_CHARS,
  MAX_SHORT_TERM_CHARS,
  RAG_RESULTS_FOR_PROMPT,
  RECENT_MESSAGES_FOR_PROMPT,
} from '../shared/constants.ts';
import { getCharacterConfig } from './characters.config.ts';
import {
  applyCompression,
  ensureCharacter,
  getAllMessagesForCompression,
  getMessageCount,
  getRecentMessages,
  searchLongTermMemories,
} from './db/index.ts';
import { buildCompressionPrompt, formatMemoryContext } from './prompts.ts';
import { resolveProviderModel } from './provider.ts';

export { HISTORY_THRESHOLD };

const compressionSchema = z.object({
  shortTermMemory: z.string().max(MAX_SHORT_TERM_CHARS),
  personality: z.string().max(MAX_PERSONALITY_CHARS),
  longTermFacts: z
    .array(
      z.object({
        content: z.string().max(MAX_LONG_TERM_FACT_CHARS),
        importance: z.number().min(1).max(5).optional(),
      }),
    )
    .max(MAX_LONG_TERM_FACTS_PER_COMPRESSION),
});

function capText(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function ensureResident(characterId: string) {
  const cfg = getCharacterConfig(characterId);
  return ensureCharacter(characterId, cfg?.name, cfg?.personality);
}

export function buildMemoryBlock(characterId: string, query: string) {
  const char = ensureResident(characterId);
  const rag = searchLongTermMemories(characterId, query, RAG_RESULTS_FOR_PROMPT);
  const recent = getRecentMessages(characterId, RECENT_MESSAGES_FOR_PROMPT);
  return {
    char,
    ...formatMemoryContext(rag, recent, char.name),
  };
}

export async function maybeCompressMemory(characterId: string): Promise<boolean> {
  const count = getMessageCount(characterId);
  if (count < HISTORY_THRESHOLD) return false;

  const toArchive = getAllMessagesForCompression(characterId, KEEP_RECENT_MESSAGES);
  if (toArchive.length === 0) return false;

  const char = ensureResident(characterId);
  const active = resolveProviderModel(characterId);
  const archivedIds = toArchive.map((m) => m.id);
  const transcript = toArchive.map((m) => `${m.role}: ${m.content}`).join('\n');

  if (!active) {
    const merged = capText(
      [char.short_term_memory, ...toArchive.slice(-4).map((m) => `${m.role}: ${m.content}`)]
        .filter(Boolean)
        .join(' | '),
      MAX_SHORT_TERM_CHARS,
    );
    applyCompression({
      characterId,
      shortTermMemory: merged,
      personality: char.personality,
      archivedIds,
      longTermFacts: toArchive
        .filter((m) => m.role === 'user')
        .slice(-2)
        .map((m) => ({ content: m.content.slice(0, 180), importance: 3 })),
    });
    return true;
  }

  try {
    const { output: object } = await generateText({
      model: active.model,
      output: Output.object({ schema: compressionSchema }),
      maxRetries: 1,
      prompt: buildCompressionPrompt(char, transcript),
    });

    applyCompression({
      characterId,
      shortTermMemory: capText(object.shortTermMemory, MAX_SHORT_TERM_CHARS),
      personality: capText(object.personality, MAX_PERSONALITY_CHARS),
      archivedIds,
      longTermFacts: object.longTermFacts,
    });
    return true;
  } catch (err) {
    console.warn('[memory] Compression call failed, will retry next threshold:', err);
    return false;
  }
}
