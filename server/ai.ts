import { generateText, Output } from 'ai';
import { z } from 'zod';
import {
  CONVO_BREAK_ENERGY_THRESHOLD,
  CONVO_BREAK_HUNGER_THRESHOLD,
  CONVO_BREAK_HYGIENE_THRESHOLD,
  MAX_CHAT_SAY_CHARS,
  MAX_CONVERSATION_LINE_CHARS,
  MAX_CONVERSATION_TURNS,
  MAX_DECISION_SAY_CHARS,
} from '../shared/constants.ts';
import {
  ACTION_IDS,
  pickUtilityAction,
  type ActionId,
  type CharacterId,
  type ChatResponse,
  type DecideResponse,
  type Needs,
  type ResidentChatLine,
  type ResidentConversationRequest,
  type ResidentConversationResponse,
} from '../shared/domain.ts';
import {
  addMessage,
  getAllRelationships,
  getOrCreateRelationship,
  updateRelationship,
} from './db/index.ts';
import { HISTORY_THRESHOLD, buildMemoryBlock, maybeCompressMemory } from './memoryService.ts';
import {
  buildChatPrompt,
  buildDecisionPrompt,
  buildResidentTurnPrompt,
  type TurnContext,
} from './prompts.ts';
import { resolveProviderModel } from './provider.ts';

export { ACTION_IDS, HISTORY_THRESHOLD, maybeCompressMemory, pickUtilityAction };
export type { ActionId, TurnContext };
export type NeedsState = Needs;

const decisionSchema = z.object({
  actionId: z.enum(ACTION_IDS).nullable(),
  say: z.string().max(MAX_DECISION_SAY_CHARS),
});

const chatSchema = z.object({
  say: z.string().max(MAX_CHAT_SAY_CHARS),
  actionId: z.enum(ACTION_IDS).nullable().optional(),
});

const residentTurnSchema = z.object({
  line: z.string().max(MAX_CONVERSATION_LINE_CHARS),
  endConversation: z.boolean().optional(),
});

const residentFinalTurnSchema = z.object({
  line: z.string().max(MAX_CONVERSATION_LINE_CHARS),
  endConversation: z.boolean().optional(),
  relationshipUpdate: z.object({
    affinityDelta: z.number().int().min(-15).max(15),
    label: z.string().max(40),
    feeling: z.string().max(200),
  }),
});

function findUrgentNeedHint(needs: Needs, name: string): string | undefined {
  if (needs.hunger < CONVO_BREAK_HUNGER_THRESHOLD) {
    return `${name}'s hunger is low (${Math.round(needs.hunger)}%) and needs to eat`;
  }
  if (needs.energy < CONVO_BREAK_ENERGY_THRESHOLD) {
    return `${name}'s energy is low (${Math.round(needs.energy)}%) and needs rest`;
  }
  if (needs.hygiene < CONVO_BREAK_HYGIENE_THRESHOLD) {
    return `${name}'s hygiene is low (${Math.round(needs.hygiene)}%) and needs a bath`;
  }
  return undefined;
}

const FALLBACK_TURNS: ReadonlyArray<{
  lines: [string, string, string, string];
  summary: string;
}> = [
  {
    lines: [
      'Hey, do you have a second to talk?',
      'Sure, what’s going on?',
      'Just checking in—sometimes the cottage feels a little loud when we’re both busy.',
      'Fair enough, let’s try giving each other space when we need it.',
    ],
    summary: 'Talked honestly about sharing space in the cottage.',
  },
  {
    lines: [
      'Did you leave another mug by the sofa?',
      'Okay, maybe… I got lost in my head again.',
      'At least tell me you actually ate something today.',
      'Not yet, honestly. Thanks for keeping an eye out.',
    ],
    summary: 'Checked in on messy mugs and forgetting to eat.',
  },
];

let fallbackIdx = 0;

function otherIdOf(id: CharacterId): CharacterId {
  return id === 'alex' ? 'maya' : 'alex';
}

export async function decideNextAction(ctx: TurnContext): Promise<DecideResponse> {
  const otherId = otherIdOf(ctx.characterId as CharacterId);
  const rel = getOrCreateRelationship(ctx.characterId, otherId);
  const active = resolveProviderModel(ctx.characterId);
  if (!active) {
    const pick = pickUtilityAction(ctx.needs);
    addMessage(ctx.characterId, 'event', `chose ${pick.actionId}: ${pick.say}`);
    const compressed = await maybeCompressMemory(ctx.characterId);
    return { ...pick, source: 'utility', compressed };
  }

  const { char, ragText, recentText } = buildMemoryBlock(
    ctx.characterId,
    `day ${ctx.day} routine needs mood`,
  );

  try {
    const { output: object } = await generateText({
      model: active.model,
      output: Output.object({ schema: decisionSchema }),
      maxRetries: 1,
      prompt: buildDecisionPrompt(char, ctx, ragText, recentText, rel),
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
  ctx: TurnContext & { message: string },
): Promise<ChatResponse> {
  const userText = ctx.message.trim();
  const otherId = otherIdOf(ctx.characterId as CharacterId);
  const rel = getOrCreateRelationship(ctx.characterId, otherId);
  addMessage(ctx.characterId, 'user', userText);

  const active = resolveProviderModel(ctx.characterId);
  if (!active) {
    const pick = pickUtilityAction(ctx.needs);
    const say = `Got it, thanks for checking in! (No AI key set yet—I'll head to ${pick.actionId}.)`;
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
      prompt: buildChatPrompt(char, ctx, ragText, recentText, userText, rel),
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

/**
 * Runs a real multi-turn conversation between the two separate resident AI models:
 * each turn's output is sent directly as input to the other resident's model, and
 * each resident independently updates their own dynamic relationship feeling.
 */
export async function converseResidents(
  ctx: ResidentConversationRequest,
): Promise<ResidentConversationResponse> {
  const starterId = ctx.speakerId as CharacterId;
  const responderId = ctx.listenerId as CharacterId;

  const blocks = {
    [starterId]: buildMemoryBlock(starterId, `${responderId} cottage feelings conversation`),
    [responderId]: buildMemoryBlock(responderId, `${starterId} cottage feelings conversation`),
  } as Record<CharacterId, ReturnType<typeof buildMemoryBlock>>;

  const needsMap: Record<CharacterId, Needs> = {
    [starterId]: ctx.speakerNeeds,
    [responderId]: ctx.listenerNeeds,
  } as Record<CharacterId, Needs>;

  const relBefore: Record<CharacterId, ReturnType<typeof getOrCreateRelationship>> = {
    [starterId]: getOrCreateRelationship(starterId, responderId),
    [responderId]: getOrCreateRelationship(responderId, starterId),
  } as Record<CharacterId, ReturnType<typeof getOrCreateRelationship>>;

  const maxTurns = Math.max(2, MAX_CONVERSATION_TURNS);
  const turnOrder: CharacterId[] = Array.from({ length: maxTurns }, (_, idx) =>
    idx % 2 === 0 ? starterId : responderId,
  );
  const transcript: Array<{ speakerName: string; line: string }> = [];
  const lines: ResidentChatLine[] = [];
  const updates: Partial<
    Record<CharacterId, { affinityDelta: number; label: string; feeling: string }>
  > = {};

  const fb = FALLBACK_TURNS[fallbackIdx % FALLBACK_TURNS.length];
  fallbackIdx += 1;
  let anyAiSuccess = false;
  let endedReason: ResidentConversationResponse['endedReason'] = 'hard_cap';
  let endedDetail: string | undefined;

  for (let i = 0; i < turnOrder.length; i++) {
    const currentId = turnOrder[i];
    const otherId = currentId === starterId ? responderId : starterId;
    const isOpening = i === 0;
    const currentBlock = blocks[currentId];
    const otherName = blocks[otherId].char.name;

    // Check urgent needs (hunger, energy, hygiene) to naturally break the conversation.
    const urgentNeedHint =
      findUrgentNeedHint(needsMap[currentId], currentBlock.char.name) ??
      findUrgentNeedHint(needsMap[otherId], otherName);
    const shouldBreakForNeed = Boolean(urgentNeedHint);
    const isFinalTurn = i >= turnOrder.length - 2 || shouldBreakForNeed;

    const active = resolveProviderModel(currentId);

    let spokenLine = fb.lines[i % fb.lines.length];
    let source: 'ai' | 'fallback' = 'fallback';
    let modelLabel: string | undefined;
    let residentWantsEnd = false;

    if (active) {
      modelLabel = `${active.provider}/${active.modelName}`;
      try {
        const prompt = buildResidentTurnPrompt({
          speaker: currentBlock.char,
          otherName,
          day: ctx.day,
          timeMinutes: ctx.timeMinutes,
          needs: needsMap[currentId],
          rel: relBefore[currentId],
          ragText: currentBlock.ragText,
          recentText: currentBlock.recentText,
          transcriptLines: transcript,
          isOpening,
          isFinalTurn,
          urgentNeedHint,
        });

        if (isFinalTurn) {
          const { output: object } = await generateText({
            model: active.model,
            output: Output.object({ schema: residentFinalTurnSchema }),
            maxRetries: 1,
            prompt,
          });
          spokenLine = object.line.trim() || spokenLine;
          residentWantsEnd = Boolean(object.endConversation);
          updates[currentId] = {
            affinityDelta: Math.max(
              -15,
              Math.min(15, Math.round(object.relationshipUpdate.affinityDelta)),
            ),
            label: object.relationshipUpdate.label.trim() || relBefore[currentId].label,
            feeling: object.relationshipUpdate.feeling.trim(),
          };
        } else {
          const { output: object } = await generateText({
            model: active.model,
            output: Output.object({ schema: residentTurnSchema }),
            maxRetries: 1,
            prompt,
          });
          spokenLine = object.line.trim() || spokenLine;
          residentWantsEnd = Boolean(object.endConversation);
        }
        source = 'ai';
        anyAiSuccess = true;
      } catch (err) {
        console.warn(`[ai] Turn ${i + 1} for ${currentId} failed, using fallback:`, err);
      }
    }

    lines.push({
      speakerId: currentId,
      line: spokenLine,
      source,
      model: modelLabel,
    });
    transcript.push({
      speakerName: currentBlock.char.name,
      line: spokenLine,
    });

    // Save the actual message exchanged into BOTH residents' SQLite logs so each
    // truly remembers what they said and what the other resident sent them.
    addMessage(currentId, 'event', `To ${otherName}: "${spokenLine}"`);
    addMessage(otherId, 'event', `From ${currentBlock.char.name}: "${spokenLine}"`);

    if (shouldBreakForNeed) {
      endedReason = 'need_break';
      endedDetail = urgentNeedHint;
      break;
    }
    if (residentWantsEnd && i < turnOrder.length - 1) {
      endedReason = 'resident_ended';
      endedDetail = `${currentBlock.char.name} ended the conversation`;
      break;
    }
  }

  const summary =
    transcript.length > 0
      ? `${blocks[starterId].char.name} and ${blocks[responderId].char.name} exchanged messages about: "${transcript[0].line}"`
      : fb.summary;

  const deltas: ResidentConversationResponse['deltas'] = [];
  for (const id of [starterId, responderId]) {
    const otherId = id === starterId ? responderId : starterId;
    const upd = updates[id] ?? {
      affinityDelta: 0,
      label: relBefore[id].label,
      feeling: relBefore[id].feeling,
    };
    updateRelationship({
      fromId: id,
      toId: otherId,
      affinityDelta: upd.affinityDelta,
      label: upd.label,
      feeling: upd.feeling,
      lastSummary: summary,
    });
    deltas.push({
      fromId: id,
      toId: otherId,
      affinityDelta: upd.affinityDelta,
      label: upd.label,
      feeling: upd.feeling,
    });
  }

  void maybeCompressMemory(starterId);
  void maybeCompressMemory(responderId);

  return {
    lines,
    relationships: getAllRelationships(),
    deltas,
    summary,
    endedReason,
    endedDetail,
    source: anyAiSuccess ? 'ai' : 'fallback',
  };
}
