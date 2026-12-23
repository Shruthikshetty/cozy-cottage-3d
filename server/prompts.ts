import { ACTION_IDS, formatClock24, type Needs } from '../shared/domain.ts';
import { MAX_PERSONALITY_CHARS, MAX_SHORT_TERM_CHARS } from '../shared/constants.ts';
import { CHARACTER_CONFIGS } from './characters.config.ts';
import type { CharacterRow, LongTermMemoryRow, MessageRow } from './types.ts';

export { MAX_PERSONALITY_CHARS, MAX_SHORT_TERM_CHARS };

export interface TurnContext {
  characterId: string;
  day: number;
  timeMinutes: number;
  needs: Needs;
}

export function buildCompactStateLine(ctx: TurnContext): string {
  const { energy, hunger, fun, hygiene } = ctx.needs;
  return `D${ctx.day} ${formatClock24(ctx.timeMinutes)} | e:${Math.round(energy)} h:${Math.round(hunger)} f:${Math.round(fun)} y:${Math.round(hygiene)} | ids:${ACTION_IDS.join(',')}`;
}

export function buildHousematesLine(characterId: string): string {
  const others = Object.values(CHARACTER_CONFIGS)
    .filter((c) => c.id !== characterId)
    .map((p) => `${p.name} (lives with you in the cottage; ${p.shortTermMemory})`);
  return others.length > 0 ? others.join(' | ') : '(none)';
}

export function formatMemoryContext(rag: LongTermMemoryRow[], recent: MessageRow[]) {
  return {
    ragText: rag.length > 0 ? rag.map((r) => `- ${r.content}`).join('\n') : '(none)',
    recentText:
      recent.length > 0
        ? recent.map((m) => `${m.role[0]}:${m.content}`).join('\n')
        : '(none)',
  };
}

export function buildDecisionPrompt(
  char: CharacterRow,
  ctx: TurnContext,
  ragText: string,
  recentText: string
): string {
  return [
    `You are ${char.name} in a cozy 3D cottage. Pick ONE next action id and a very short thought (<= 10 words). Prioritize any need below 45 (e=bed/sofa, h=stove/fridge, f=tv/bench, y=bathtub).`,
    `Housemates: ${buildHousematesLine(ctx.characterId)}`,
    `Persona: ${char.personality}`,
    `STM: ${char.short_term_memory || '(empty)'}`,
    `LTM:\n${ragText}`,
    `Recent:\n${recentText}`,
    `State: ${buildCompactStateLine(ctx)}`,
  ].join('\n');
}

export function buildChatPrompt(
  char: CharacterRow,
  ctx: TurnContext,
  ragText: string,
  recentText: string,
  userText: string
): string {
  return [
    `You are ${char.name} in a cozy 3D cottage. Reply warmly in 1 short sentence. Set actionId only if the user asks you to do something or it fits naturally; otherwise null.`,
    `Housemates: ${buildHousematesLine(ctx.characterId)}`,
    `Persona: ${char.personality}`,
    `STM: ${char.short_term_memory || '(empty)'}`,
    `LTM:\n${ragText}`,
    `Recent:\n${recentText}`,
    `State: ${buildCompactStateLine(ctx)}`,
    `User: ${userText}`,
  ].join('\n');
}

export function buildCompressionPrompt(char: CharacterRow, transcript: string): string {
  return [
    'Compress memory and update personality for a cozy 3D cottage sim character.',
    `Name: ${char.name}`,
    `Current personality (keep under ${MAX_PERSONALITY_CHARS} chars; only edit if habits/mood/preferences shifted):`,
    char.personality,
    `Current short-term memory (keep under ${MAX_SHORT_TERM_CHARS} chars):`,
    char.short_term_memory || '(empty)',
    'Older messages to archive:',
    transcript,
    'Output:',
    '- shortTermMemory: concise updated rolling summary',
    '- personality: updated persona under cap',
    '- longTermFacts: up to 5 durable facts overflowing from STM worth saving in long-term RAG SQL',
  ].join('\n');
}
