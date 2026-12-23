import { generateText, Output } from 'ai';
import { z } from 'zod';
import { MAX_CHAT_SAY_CHARS, MAX_DECISION_SAY_CHARS } from '../shared/constants.ts';
import {
  ACTION_IDS,
  pickUtilityAction,
  type ActionId,
  type ChatResponse,
  type DecideResponse,
  type Needs,
} from '../shared/domain.ts';
import { addMessage } from './db/index.ts';
import { HISTORY_THRESHOLD, buildMemoryBlock, maybeCompressMemory } from './memoryService.ts';
import { buildChatPrompt, buildDecisionPrompt, type TurnContext } from './prompts.ts';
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

export async function decideNextAction(ctx: TurnContext): Promise<DecideResponse> {
  const active = resolveProviderModel(ctx.characterId);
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
      prompt: buildDecisionPrompt(char, ctx, ragText, recentText),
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
): Promise<ChatResponse> {
  const userText = ctx.message.trim();
  addMessage(ctx.characterId, 'user', userText);

  const active = resolveProviderModel(ctx.characterId);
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
      prompt: buildChatPrompt(char, ctx, ragText, recentText, userText),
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
