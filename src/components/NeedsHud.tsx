import { useState, type FormEvent } from 'react';
import { CHARACTER_LIST, CHARACTER_REGISTRY, getCharacterAccent } from '../../shared/characters.ts';
import type { Needs } from '../../shared/domain.ts';
import {
  COMPRESSION_LOG_TEXT,
  MOOD_HAPPY_THRESHOLD,
  MOOD_OKAY_THRESHOLD,
  NEED_ACTION,
  NEED_COLORS,
  NEED_COLOR_HIGH_THRESHOLD,
  NEED_COLOR_MID_THRESHOLD,
  NEED_ICONS,
} from '../constants/ui.ts';
import { OUTFITS_BY_VARIANT } from '../data/furnitureCatalog.ts';
import { sendChatMessage } from '../game/aiClient.ts';
import { useGameStore } from '../store/useGameStore.ts';

const colorFor = (v: number): string =>
  v >= NEED_COLOR_HIGH_THRESHOLD
    ? NEED_COLORS.high
    : v >= NEED_COLOR_MID_THRESHOLD
      ? NEED_COLORS.mid
      : NEED_COLORS.low;

/**
 * Bottom HUD showing the active resident's mood, outfit switcher, need bars,
 * outgoing relationship badge, and owner chat input.
 */
export default function NeedsHud() {
  const activeCharacterId = useGameStore((s) => s.activeCharacterId);
  const char = useGameStore((s) => s.characters[s.activeCharacterId]);
  const characters = useGameStore((s) => s.characters);
  const relationships = useGameStore((s) => s.relationships);
  const chatBusy = useGameStore((s) => s.chatBusy);
  const setActiveCharacter = useGameStore((s) => s.setActiveCharacter);
  const cycleOutfit = useGameStore((s) => s.cycleOutfit);
  const setThought = useGameStore((s) => s.setThought);
  const queueAction = useGameStore((s) => s.queueAction);
  const setChatBusy = useGameStore((s) => s.setChatBusy);
  const addLog = useGameStore((s) => s.addLog);
  const [draft, setDraft] = useState('');

  const meta = CHARACTER_REGISTRY[activeCharacterId];
  const accent = getCharacterAccent(activeCharacterId);
  const outfitList = OUTFITS_BY_VARIANT[meta.variant];
  const currentOutfit = outfitList[char.outfitIdx % outfitList.length];

  const avg = (char.needs.energy + char.needs.hunger + char.needs.fun + char.needs.hygiene) / 4;
  const mood =
    avg >= MOOD_HAPPY_THRESHOLD ? 'Happy' : avg >= MOOD_OKAY_THRESHOLD ? 'Okay' : 'Needs Care';
  const outgoingRel = relationships.find((r) => r.fromId === activeCharacterId);
  const relToneClass = !outgoingRel
    ? 'bg-slate-800 border-slate-700 text-slate-300'
    : outgoingRel.affinity <= -20
      ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
      : outgoingRel.affinity < 20
        ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
        : 'bg-sky-500/10 border-sky-500/30 text-sky-200';

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const message = draft.trim();
    if (!message || chatBusy) return;
    const latest = useGameStore.getState();
    const targetId = latest.activeCharacterId;
    setDraft('');
    setChatBusy(true);
    addLog({ kind: 'chat', characterId: targetId, source: 'owner', text: message });
    try {
      const res = await sendChatMessage({
        characterId: targetId,
        message,
        day: latest.day,
        timeMinutes: latest.timeMinutes,
        needs: { ...latest.characters[targetId].needs },
      });
      setThought(res.say, targetId);
      addLog({
        kind: 'reply',
        characterId: targetId,
        source: res.source,
        actionId: res.actionId,
        text: res.say,
      });
      if (res.compressed) {
        addLog({
          kind: 'memory',
          characterId: targetId,
          source: 'sqlite',
          text: COMPRESSION_LOG_TEXT,
        });
      }
      if (res.actionId) queueAction(res.actionId, targetId);
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <footer className="bg-slate-900 border-t border-slate-800 px-4 py-2.5 shrink-0">
      <div className="max-w-5xl mx-auto flex flex-col gap-2">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-xl border border-slate-700 shrink-0">
              {CHARACTER_LIST.map((item) => {
                const selected = item.id === activeCharacterId;
                const itemAccent = getCharacterAccent(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveCharacter(item.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      selected ? itemAccent.pillActive : 'text-slate-300 hover:text-white'
                    }`}
                    title={`Control ${item.name}`}
                  >
                    {item.name}
                    {characters[item.id].isSick && (
                      <span className="ml-1" role="img" aria-label={`${item.name} is sick`}>
                        🤒
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => cycleOutfit(activeCharacterId)}
              className={`px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border ${accent.ring} text-xs font-semibold shrink-0`}
              title={`Switch ${char.name}'s outfit (${currentOutfit.name})`}
            >
              {currentOutfit.name}
            </button>
            <div className="text-xs truncate">
              <span className={`px-2 py-0.5 rounded-full font-semibold mr-2 ${accent.badge}`}>
                {mood}
              </span>
              {char.isSick && (
                <span
                  className="px-2 py-0.5 rounded-full font-semibold mr-2 bg-amber-500/15 text-amber-200"
                  title="Sick: needs a bath and extra rest"
                >
                  🤒 Sick
                </span>
              )}
              <span className="text-slate-300">
                {char.thoughtText ? `“${char.thoughtText}”` : char.statusText}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 w-full sm:w-auto sm:min-w-110">
            {(Object.entries(char.needs) as Array<[keyof Needs, number]>).map(([key, val]) => {
              const target = NEED_ACTION[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    queueAction(target.actionId, activeCharacterId);
                    setThought(`Heading to ${target.actionId}...`, activeCharacterId);
                    addLog({
                      kind: 'think',
                      characterId: activeCharacterId,
                      source: 'hud',
                      actionId: target.actionId,
                      text: `Sent to restore ${key} (${target.label})`,
                    });
                  }}
                  title={`Click to send ${char.name}: ${target.label}`}
                  className="bg-slate-800 hover:bg-slate-700/90 hover:border-emerald-400/50 transition rounded-xl px-2.5 py-1.5 border border-slate-700 text-left cursor-pointer"
                >
                  <div className="flex justify-between items-center gap-2 text-[11px] capitalize mb-1">
                    <span className="truncate">
                      {NEED_ICONS[key]} {key}
                    </span>
                    <span className="tabular-nums text-slate-400 shrink-0">{Math.round(val)}%</span>
                  </div>
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.round(val)}%`, backgroundColor: colorFor(val) }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        <form onSubmit={onSubmit} className="flex items-center gap-2">
          {outgoingRel && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-medium shrink-0 ${relToneClass}`}
              title={`${char.name} → ${outgoingRel.toId === 'alex' ? 'Alex' : 'Maya'}: ${outgoingRel.label} (${outgoingRel.affinity >= 0 ? '+' : ''}${outgoingRel.affinity}/100)${outgoingRel.feeling ? ` — ${outgoingRel.feeling}` : ''}`}
            >
              <span className="capitalize">
                → {outgoingRel.toId === 'alex' ? 'Alex' : 'Maya'}: {outgoingRel.label}
              </span>
              <span className="tabular-nums opacity-80">
                ({outgoingRel.affinity >= 0 ? '+' : ''}
                {outgoingRel.affinity})
              </span>
            </span>
          )}
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${char.name} as Cottage Owner (e.g. 'how are you and the cottage?')`}
            className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
          />
          <button
            type="submit"
            disabled={chatBusy || !draft.trim()}
            className={`px-3.5 py-1.5 rounded-xl text-slate-950 text-xs font-semibold disabled:opacity-50 ${accent.buttonBg}`}
          >
            {chatBusy ? '…' : 'Send'}
          </button>
        </form>
      </div>
    </footer>
  );
}
