import {
  ACTION_IDS,
  formatClock24,
  type Needs,
  type RelationshipState,
} from '../shared/domain.ts';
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

export function getOtherHousemateNames(characterId: string): string[] {
  return Object.values(CHARACTER_CONFIGS)
    .filter((c) => c.id !== characterId)
    .map((c) => c.name);
}

export function buildHousematesLine(
  characterId: string,
  rel?: RelationshipState | null
): string {
  const others = Object.values(CHARACTER_CONFIGS)
    .filter((c) => c.id !== characterId)
    .map((p) => {
      const relNote =
        rel && rel.toId === p.id
          ? ` | Your current view of ${p.name}: "${rel.label}" (affinity ${rel.affinity >= 0 ? '+' : ''}${rel.affinity}/100)${rel.feeling ? ` — ${rel.feeling}` : ''}${rel.lastSummary ? ` | Last talk: "${rel.lastSummary}"` : ''}`
          : '';
      return `${p.name} (lives with you in the cottage; ${p.shortTermMemory}${relNote})`;
    });
  return others.length > 0 ? others.join(' | ') : '(none)';
}

function formatRoleLabel(role: MessageRow['role'], charName?: string): string {
  if (role === 'user') return 'Cottage Owner';
  if (role === 'assistant') return charName ?? 'You';
  return 'Event';
}

export function formatMemoryContext(
  rag: LongTermMemoryRow[],
  recent: MessageRow[],
  charName?: string
) {
  return {
    ragText: rag.length > 0 ? rag.map((r) => `- ${r.content}`).join('\n') : '(none)',
    recentText:
      recent.length > 0
        ? recent.map((m) => `${formatRoleLabel(m.role, charName)}: ${m.content}`).join('\n')
        : '(none)',
  };
}

export function buildDecisionPrompt(
  char: CharacterRow,
  ctx: TurnContext,
  ragText: string,
  recentText: string,
  rel?: RelationshipState | null
): string {
  return [
    `You are ${char.name} living in a cozy 3D cottage owned by the Cottage Owner (the player). Decide your next immediate action and your raw, candid internal thought.`,
    `Decision guidelines:`,
    `- Pick ONE next action id from available objects (e=bed/sofa, h=stove/fridge, f=tv/bench, y=bathtub). Prioritize any need below 45, but let your current mood and habits guide your choice.`,
    `- Internal thought ("say"): Must be a spontaneous, candid thought or muttered remark (<= 10 words or one punchy clause).`,
    `- NEVER narrate numerical stats, game meters, or system variables (BANNED: "My hunger is 30", "I need to increase fun", "Low energy"). Express somatic human impulses (e.g. "Starving, time for garlic toast.", "Brain is fried, need fresh air.", "Need to sink into a warm bath.", "Just five more minutes on the sofa.").`,
    `- Reflect your authentic voice: Alex is dry, grounded, and slightly over-analytical; Maya is expressive, perceptive, and creative.`,
    `Housemates: ${buildHousematesLine(ctx.characterId, rel)}`,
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
  userText: string,
  rel?: RelationshipState | null
): string {
  const housemateNames = getOtherHousemateNames(ctx.characterId);
  const notHousemateRule =
    housemateNames.length > 0
      ? `The speaker is the Cottage Owner (your landlord/host who owns and checks in on the cottage), NOT ${housemateNames.join(' or ')}. Never address the Cottage Owner as ${housemateNames.join(' or ')}. If talking about ${housemateNames.join(' or ')}, refer to them in third person.`
      : 'The speaker is the Cottage Owner (your landlord/host who owns and checks in on the cottage).';

  return [
    `You are ${char.name} living in a cozy 3D cottage. ${notHousemateRule}`,
    `Conversational guidelines:`,
    `- Reply naturally and warmly directly to the Cottage Owner in 1 short, grounded sentence (<= 140 chars).`,
    `- Zero AI/customer-service boilerplate: Never say "Certainly!", "I would be happy to help!", "How can I assist you today?", or robotic landlord deference. Talk like a real resident chatting casually with their host who dropped by.`,
    `- Stay true to your personality and current state. If busy, tired, or cooking, weave that in naturally.`,
    `- Set actionId only if the Cottage Owner asks you to do something or it fits naturally with your response; otherwise null.`,
    `Housemates: ${buildHousematesLine(ctx.characterId, rel)}`,
    `Persona: ${char.personality}`,
    `STM: ${char.short_term_memory || '(empty)'}`,
    `LTM:\n${ragText}`,
    `Recent:\n${recentText}`,
    `State: ${buildCompactStateLine(ctx)}`,
    `Cottage Owner: ${userText}`,
  ].join('\n');
}

export function buildResidentTurnPrompt(input: {
  speaker: CharacterRow;
  otherName: string;
  day: number;
  timeMinutes: number;
  needs: Needs;
  rel: RelationshipState;
  ragText: string;
  recentText: string;
  transcriptLines: Array<{ speakerName: string; line: string }>;
  isOpening: boolean;
  isFinalTurn: boolean;
  urgentNeedHint?: string;
}): string {
  const { speaker, otherName, rel, transcriptLines, isOpening, isFinalTurn, urgentNeedHint } = input;
  const { energy, hunger, fun, hygiene } = input.needs;
  const transcriptText =
    transcriptLines.length > 0
      ? transcriptLines.map((t) => `${t.speakerName}: "${t.line}"`).join('\n')
      : '(conversation has not started yet — you speak first)';

  const urgentLine = urgentNeedHint
    ? `URGENT PHYSICAL FACTOR: ${urgentNeedHint}. Wrap up this conversation naturally right now so that need can be taken care of.`
    : null;

  const instructions = isFinalTurn
    ? [
        `Reply ONLY as ${speaker.name} directly to ${otherName} in 1 natural, short sentence (<= 140 chars).`,
        `Do NOT write ${otherName}'s reply. React genuinely to what ${otherName} actually said, your own mood, and your shared history.`,
        ...(urgentLine ? [urgentLine] : []),
        `Conversational tone: Banned from using generic pleasantries or robotic greetings. Jump straight into the shared housemate vibe—banter, domestic quirks (tea mugs, garlic pasta, late-night sketching, bath hogging, sci-fi shows), gentle teasing, or honest warmth/friction.`,
        `Set endConversation: true since this wraps up the chat.`,
        `Your relationship can organically evolve in ANY direction — close confidants, affectionate, teasing besties, mutual crush, platonic warmth, domestic irritation, rivalry, distance, or tension. It is NOT scripted to be purely polite or romantic.`,
        `Fill relationshipUpdate reflecting how ${speaker.name} NOW genuinely feels toward ${otherName} after this interaction:`,
        `- affinityDelta: integer from -15 to +15 (negative if annoyed/hurt/angry/distant, 0 if neutral, positive if warmed up/bonded/affectionate)`,
        `- label: short dynamic 1-3 word label (e.g. "Besties", "Playful Banter", "Late-Night Confidants", "Annoyed", "Fond", "Crushing", "Frenemies", "Quietly Resentful", "Warm Roommates")`,
        `- feeling: 1 concise first-person sentence capturing your genuine impression or feeling toward ${otherName} right now (e.g. "Loved her teasing about my burnt toast, but I still need to make dinner.")`,
      ]
    : [
        isOpening
          ? `Start a natural 1-sentence conversation with ${otherName} (<= 140 chars). You are speaking directly to ${otherName} (NOT the Cottage Owner). Avoid generic greetings ("Hello Alex, how are you?"). Instead, react to what they're doing, the room, or drop into casual banter/domestic observations.`
          : `Reply ONLY as ${speaker.name} directly to ${otherName}'s last message in 1 natural, short sentence (<= 140 chars). Do NOT write ${otherName}'s reply.`,
        ...(urgentLine ? [urgentLine] : []),
        `Stay true to your personality, current mood/needs, and how you honestly feel about ${otherName} — you can be witty, teasing, vulnerable, sleepy, blunt, affectionate, defensive, or supportive. Real housemates banter, complain about chores, or share quiet moments.`,
        `Set endConversation: true if you want to end the chat now (e.g. you're hungry, exhausted, need a bath, annoyed, or done talking); otherwise false.`,
      ];

  return [
    `You are ${speaker.name} living in a cozy 3D cottage.`,
    `You are talking directly to your housemate ${otherName} (NOT the Cottage Owner).`,
    `Time: Day ${input.day}, ${formatClock24(input.timeMinutes)} | Your needs: e:${Math.round(energy)} h:${Math.round(hunger)} f:${Math.round(fun)} y:${Math.round(hygiene)}.`,
    `Your current view of ${otherName}: "${rel.label}" (affinity ${rel.affinity >= 0 ? '+' : ''}${rel.affinity}/100, ${rel.conversationsCount} previous chats)${rel.feeling ? ` — "${rel.feeling}"` : ''}.`,
    `Your persona:\n${speaker.personality}`,
    `Your STM: ${speaker.short_term_memory || '(empty)'}`,
    `Your LTM:\n${input.ragText}`,
    `Your recent context:\n${input.recentText}`,
    `Conversation so far:\n${transcriptText}`,
    ...instructions,
  ].join('\n');
}

export function buildCompressionPrompt(char: CharacterRow, transcript: string): string {
  return [
    'You are the cognitive reflection and memory compression engine for a cozy 3D cottage sim character. Note: "user" messages are from the Cottage Owner (the player/host), NOT from the other resident.',
    `Character: ${char.name}`,
    `Current personality (keep under ${MAX_PERSONALITY_CHARS} chars; only edit if habits, mood, or interpersonal dynamics genuinely shifted):`,
    char.personality,
    `Current short-term memory (keep under ${MAX_SHORT_TERM_CHARS} chars):`,
    char.short_term_memory || '(empty)',
    'Older messages to archive:',
    transcript,
    'Compression & Reflection Rules:',
    '1. shortTermMemory: Write an evocative, concise rolling summary in first-person perspective or personal reflection. Capture ongoing projects, recent domestic interactions with housemates, shared lore/inside jokes, and current emotional headspace rather than dry system bullet points.',
    '2. personality: Keep the core character essence intact under the character limit, updating only subtle shifts in habits, affection, or emotional perspective if warranted.',
    '3. longTermFacts: Extract up to 5 durable, meaningful facts overflowing from STM worth persisting in long-term RAG SQL (e.g., personal quirks discovered, shared memories, promises made, or key milestones).',
  ].join('\n');
}
