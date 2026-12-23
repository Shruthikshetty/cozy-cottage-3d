import type { Needs } from '../store/useGameStore.ts';

export interface DecideResponse {
  actionId: string;
  say: string;
  source: 'ai' | 'utility' | 'offline';
  compressed?: boolean;
}

export interface ChatResponse {
  say: string;
  actionId: string | null;
  source: 'ai' | 'utility' | 'offline';
  compressed?: boolean;
}

export function pickLocalFallback(needs: Needs): DecideResponse {
  const options: Array<{ val: number; actionId: string; say: string }> = [
    { val: needs.hunger, actionId: needs.hunger < 45 ? 'stove' : 'fridge', say: 'Time for a snack.' },
    { val: needs.energy, actionId: needs.energy < 50 ? 'bed' : 'sofa', say: 'Could use a quick rest.' },
    { val: needs.hygiene, actionId: 'bathtub', say: 'Bubble bath time!' },
    { val: needs.fun, actionId: needs.fun < 40 ? 'tv' : 'bench', say: 'Taking a little break.' },
  ];
  options.sort((a, b) => a.val - b.val);
  return { actionId: options[0].actionId, say: options[0].say, source: 'offline' };
}

export async function requestAiDecision(payload: {
  characterId: string;
  day: number;
  timeMinutes: number;
  needs: Needs;
}): Promise<DecideResponse> {
  try {
    const res = await fetch('/api/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as DecideResponse;
  } catch {
    return pickLocalFallback(payload.needs);
  }
}

export async function sendChatMessage(payload: {
  characterId: string;
  message: string;
  day: number;
  timeMinutes: number;
  needs: Needs;
}): Promise<ChatResponse> {
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ChatResponse;
  } catch {
    return {
      say: 'AI server offline — run `bun run server` to chat with memory.',
      actionId: null,
      source: 'offline',
    };
  }
}
