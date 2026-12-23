import { generateText, Output } from 'ai';
import { z } from 'zod';
import {
  addMessage,
  applyCompression,
  DEFAULT_ALEX_PERSONALITY,
  DEFAULT_MAYA_PERSONALITY,
  ensureCharacter,
  getAllMessagesForCompression,
  getMessageCount,
  getRecentMessages,
  searchLongTermMemories,
  STARTER_PROFILES,
} from './db.ts';
import { resolveProviderModel } from './provider.ts';

export const ACTION_IDS = [
  'bed',
  'lamp',
  'wardrobe',
  'bathtub',
  'tv',
  'sofa',
  'fridge',
  'stove',
  'bench',
] as const;

export type ActionId = (typeof ACTION_IDS)[number];

export interface NeedsState {
  energy: number;
  hunger: number;
  fun: number;
  hygiene: number;
}

export interface TurnContext {
  characterId: string;
  day: number;
  timeMinutes: number;
  needs: NeedsState;
}

export const HISTORY_THRESHOLD = 24;
const KEEP_RECENT_MESSAGES = 8;
const MAX_SHORT_TERM_CHARS = 1200;
const MAX_PERSONALITY_CHARS = 900;

const decisionSchema = z.object({
  actionId: z.enum(ACTION_IDS).nullable(),
  say: z.string().max(120),
});

const chatSchema = z.object({
  say: z.string().max(160),
  actionId: z.enum(ACTION_IDS).nullable().optional(),
});

const compressionSchema = z.object({
  shortTermMemory: z.string().max(MAX_SHORT_TERM_CHARS),
  personality: z.string().max(MAX_PERSONALITY_CHARS),
  longTermFacts: z
    .array(
      z.object({
        content: z.string().max(220),
        importance: z.number().min(1).max(5).optional(),
      })
    )
    .max(5),
});

function formatClock(timeMinutes: number): string {
  const total = Math.floor(timeMinutes);
  const h24 = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function capText(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Zero-token fallback utility selector so Alex always stays alive even without an API key.
 */
export function pickUtilityAction(needs: NeedsState): { actionId: ActionId; say: string } {
  const entries: Array<{ key: keyof NeedsState; val: number; actionId: ActionId; say: string }> = [
    { key: 'hunger', val: needs.hunger, actionId: needs.hunger < 45 ? 'stove' : 'fridge', say: 'Time for a bite!' },
    { key: 'energy', val: needs.energy, actionId: needs.energy < 50 ? 'bed' : 'sofa', say: 'Could use a quick rest.' },
    { key: 'hygiene', val: needs.hygiene, actionId: 'bathtub', say: 'A warm bath sounds nice.' },
    { key: 'fun', val: needs.fun, actionId: needs.fun < 40 ? 'tv' : 'bench', say: 'Taking a little break.' },
  ];
  entries.sort((a, b) => a.val - b.val);
  return { actionId: entries[0].actionId, say: entries[0].say };
}

function buildCompactStateLine(ctx: TurnContext): string {
  const { energy, hunger, fun, hygiene } = ctx.needs;
  return `D${ctx.day} ${formatClock(ctx.timeMinutes)} | e:${Math.round(energy)} h:${Math.round(hunger)} f:${Math.round(fun)} y:${Math.round(hygiene)} | ids:${ACTION_IDS.join(',')}`;
}

function ensureResident(characterId: string) {
  const defaultPersonality =
    characterId === 'maya' ? DEFAULT_MAYA_PERSONALITY : DEFAULT_ALEX_PERSONALITY;
  return ensureCharacter(characterId, undefined, defaultPersonality);
}

function buildHousematesLine(characterId: string): string {
  const others = Object.entries(STARTER_PROFILES)
    .filter(([id]) => id !== characterId)
    .map(([, p]) => `${p.name} (lives with you in the cottage; ${p.shortTermMemory})`);
  return others.length > 0 ? others.join(' | ') : '(none)';
}

function buildMemoryBlock(characterId: string, query: string) {
  const char = ensureResident(characterId);
  const rag = searchLongTermMemories(characterId, query, 3);
  const recent = getRecentMessages(characterId, 6);

  return {
    char,
    ragText: rag.length > 0 ? rag.map((r) => `- ${r.content}`).join('\n') : '(none)',
    recentText:
      recent.length > 0
        ? recent.map((m) => `${m.role[0]}:${m.content}`).join('\n')
        : '(none)',
  };
}

export async function maybeCompressMemory(characterId: string): Promise<boolean> {
  const count = getMessageCount(characterId);
  if (count < HISTORY_THRESHOLD) return false;

  const toArchive = getAllMessagesForCompression(characterId, KEEP_RECENT_MESSAGES);
  if (toArchive.length === 0) return false;

  const char = ensureResident(characterId);
  const active = resolveProviderModel();
  const archivedIds = toArchive.map((m) => m.id);
  const transcript = toArchive.map((m) => `${m.role}: ${m.content}`).join('\n');

  if (!active) {
    // Offline fallback: simple truncated summary so buffer never grows unbounded.
    const merged = capText(
      [char.short_term_memory, ...toArchive.slice(-4).map((m) => `${m.role}: ${m.content}`)]
        .filter(Boolean)
        .join(' | '),
      MAX_SHORT_TERM_CHARS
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
      prompt: [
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
      ].join('\n'),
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

export async function decideNextAction(ctx: TurnContext): Promise<{
  actionId: ActionId;
  say: string;
  source: 'ai' | 'utility';
  compressed: boolean;
}> {
  const active = resolveProviderModel();
  if (!active) {
    const pick = pickUtilityAction(ctx.needs);
    addMessage(ctx.characterId, 'event', `chose ${pick.actionId}: ${pick.say}`);
    const compressed = await maybeCompressMemory(ctx.characterId);
    return { ...pick, source: 'utility', compressed };
  }

  const { char, ragText, recentText } = buildMemoryBlock(
    ctx.characterId,
    `day ${ctx.day} routine needs mood`
  );

  try {
    const { output: object } = await generateText({
      model: active.model,
      output: Output.object({ schema: decisionSchema }),
      maxRetries: 1,
      prompt: [
        `You are ${char.name} in a cozy 3D cottage. Pick ONE next action id and a very short thought (<= 10 words). Prioritize any need below 45 (e=bed/sofa, h=stove/fridge, f=tv/bench, y=bathtub).`,
        `Housemates: ${buildHousematesLine(ctx.characterId)}`,
        `Persona: ${char.personality}`,
        `STM: ${char.short_term_memory || '(empty)'}`,
        `LTM:\n${ragText}`,
        `Recent:\n${recentText}`,
        `State: ${buildCompactStateLine(ctx)}`,
      ].join('\n'),
    });

    const chosen = object.actionId ?? pickUtilityAction(ctx.needs).actionId;
    const say = object.say.trim() || 'Sounds good!';
    addMessage(ctx.characterId, 'event', `chose ${chosen}: ${say}`);
    const compressed = await maybeCompressMemory(ctx.characterId);
    return { actionId: chosen, say, source: 'ai', compressed };
  } catch (err) {
    console.warn('[ai] Decision failed, falling back to utility AI:', err);
    const pick = pickUtilityAction(ctx.needs);
    addMessage(ctx.characterId, 'event', `chose ${pick.actionId}: ${pick.say}`);
    const compressed = await maybeCompressMemory(ctx.characterId);
    return { ...pick, source: 'utility', compressed };
  }
}

export async function chatWithResident(
  ctx: TurnContext & { message: string }
): Promise<{
  say: string;
  actionId: ActionId | null;
  source: 'ai' | 'utility';
  compressed: boolean;
}> {
  const userText = ctx.message.trim();
  addMessage(ctx.characterId, 'user', userText);

  const active = resolveProviderModel();
  if (!active) {
    const pick = pickUtilityAction(ctx.needs);
    const say = `Got it! (No AI key set yet—I'll head to ${pick.actionId}.)`;
    addMessage(ctx.characterId, 'assistant', say);
    const compressed = await maybeCompressMemory(ctx.characterId);
    return { say, actionId: pick.actionId, source: 'utility', compressed };
  }

  const { char, ragText, recentText } = buildMemoryBlock(ctx.characterId, userText);

  try {
    const { output: object } = await generateText({
      model: active.model,
      output: Output.object({ schema: chatSchema }),
      maxRetries: 1,
      prompt: [
        `You are ${char.name} in a cozy 3D cottage. Reply warmly in 1 short sentence. Set actionId only if the user asks you to do something or it fits naturally; otherwise null.`,
        `Housemates: ${buildHousematesLine(ctx.characterId)}`,
        `Persona: ${char.personality}`,
        `STM: ${char.short_term_memory || '(empty)'}`,
        `LTM:\n${ragText}`,
        `Recent:\n${recentText}`,
        `State: ${buildCompactStateLine(ctx)}`,
        `User: ${userText}`,
      ].join('\n'),
    });

    const say = object.say.trim() || 'Okay!';
    const actionId = object.actionId ?? null;
    addMessage(ctx.characterId, 'assistant', say);
    const compressed = await maybeCompressMemory(ctx.characterId);
    return { say, actionId, source: 'ai', compressed };
  } catch (err) {
    console.warn('[ai] Chat failed, falling back:', err);
    const say = "I'm having a tiny brain-fog moment—try again in a second!";
    addMessage(ctx.characterId, 'assistant', say);
    const compressed = await maybeCompressMemory(ctx.characterId);
    return { say, actionId: null, source: 'utility', compressed };
  }
}
