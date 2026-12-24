import {
  pickUtilityAction,
  type ChatRequest,
  type ChatResponse,
  type DecideRequest,
  type DecideResponse,
  type MemorySnapshot,
  type Needs,
  type ResidentConversationRequest,
  type ResidentConversationResponse,
} from "../../shared/domain.ts";
import {
  DEFAULT_AFFINITY,
  DEFAULT_RELATIONSHIP_LABEL,
} from "../../shared/constants.ts";

// type -----------------------------
export type {
  ChatResponse,
  DecideResponse,
  MemorySnapshot,
  ResidentConversationResponse,
};

// utils -------------------------------
export function pickLocalFallback(needs: Needs): DecideResponse {
  return { ...pickUtilityAction(needs), source: "offline" };
}

export async function requestAiDecision(
  payload: DecideRequest,
): Promise<DecideResponse> {
  try {
    const res = await fetch("/api/decide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as DecideResponse;
  } catch {
    return pickLocalFallback(payload.needs);
  }
}

export async function sendChatMessage(
  payload: ChatRequest,
): Promise<ChatResponse> {
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ChatResponse;
  } catch {
    return {
      say: "AI server offline — run `bun run server` to chat with memory.",
      actionId: null,
      source: "offline",
    };
  }
}

export async function fetchMemorySnapshot(
  characterId: string,
): Promise<MemorySnapshot> {
  const res = await fetch(
    `/api/memory?characterId=${encodeURIComponent(characterId)}`,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as MemorySnapshot;
}

export async function requestResidentConversation(
  payload: ResidentConversationRequest,
): Promise<ResidentConversationResponse> {
  try {
    const res = await fetch("/api/converse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ResidentConversationResponse;
  } catch {
    const now = new Date().toISOString();
    return {
      lines: [
        {
          speakerId: payload.speakerId,
          line: "Hey! Nice to catch a quick breather in the cottage.",
          source: "fallback",
        },
        {
          speakerId: payload.listenerId,
          line: "Yeah, let’s talk more once the server is back up.",
          source: "fallback",
        },
      ],
      relationships: [
        {
          fromId: "alex",
          toId: "maya",
          affinity: DEFAULT_AFFINITY,
          label: DEFAULT_RELATIONSHIP_LABEL,
          feeling: "",
          conversationsCount: 0,
          lastSummary: "Quick offline catch-up in the cottage.",
          updatedAt: now,
        },
        {
          fromId: "maya",
          toId: "alex",
          affinity: DEFAULT_AFFINITY,
          label: DEFAULT_RELATIONSHIP_LABEL,
          feeling: "",
          conversationsCount: 0,
          lastSummary: "Quick offline catch-up in the cottage.",
          updatedAt: now,
        },
      ],
      deltas: [],
      summary: "Quick offline catch-up in the cottage.",
      endedReason: "hard_cap",
      source: "fallback",
    };
  }
}
