import { useState, type FormEvent } from 'react';
import { useGameStore, type CharacterId, type Needs } from '../store/useGameStore.ts';
import { FEMALE_OUTFITS, OUTFITS } from '../data/furnitureCatalog.ts';
import { sendChatMessage } from '../game/aiClient.ts';

const colorFor = (v: number): string => (v >= 55 ? '#34d399' : v >= 28 ? '#fbbf24' : '#f43f5e');

const NEED_ICONS: Record<keyof Needs, string> = {
  energy: '⚡',
  hunger: '🍽',
  fun: '🎮',
  hygiene: '🫧',
};

const NEED_ACTION: Record<keyof Needs, { actionId: string; label: string }> = {
  energy: { actionId: 'bed', label: 'Sleep at Bed (+Energy)' },
  hunger: { actionId: 'stove', label: 'Cook at Stove (+Hunger)' },
  fun: { actionId: 'tv', label: 'Watch TV (+Fun)' },
  hygiene: { actionId: 'bathtub', label: 'Take Bath (+Hygiene)' },
};

const CHARACTER_ORDER: CharacterId[] = ['alex', 'maya'];

export default function NeedsHud() {
  const {
    activeCharacterId,
    characters,
    chatBusy,
    day,
    timeMinutes,
    setActiveCharacter,
    cycleOutfit,
    setThought,
    queueAction,
    setChatBusy,
    addLog,
  } = useGameStore();
  const [draft, setDraft] = useState('');

  const char = characters[activeCharacterId];
  const outfitList = activeCharacterId === 'maya' ? FEMALE_OUTFITS : OUTFITS;
  const currentOutfit = outfitList[char.outfitIdx % outfitList.length];
  const accentRing =
    activeCharacterId === 'maya' ? 'border-pink-400/60' : 'border-emerald-400/50';
  const badgeColor =
    activeCharacterId === 'maya'
      ? 'bg-pink-500/20 text-pink-300'
      : 'bg-emerald-500/20 text-emerald-300';

  const avg =
    (char.needs.energy + char.needs.hunger + char.needs.fun + char.needs.hygiene) / 4;
  const mood = avg >= 70 ? 'Happy' : avg >= 45 ? 'Okay' : 'Needs Care';

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const message = draft.trim();
    if (!message || chatBusy) return;
    const targetId = activeCharacterId;
    setDraft('');
    setChatBusy(true);
    addLog({ kind: 'chat', characterId: targetId, source: 'you', text: message });
    try {
      const res = await sendChatMessage({
        characterId: targetId,
        message,
        day,
        timeMinutes,
        needs: { ...characters[targetId].needs },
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
          text: 'Compressed old messages into short-term memory, updated personality, and archived overflow to long-term SQL.',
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
              {CHARACTER_ORDER.map((id) => {
                const selected = id === activeCharacterId;
                const activeClass =
                  id === 'maya'
                    ? 'bg-pink-500 text-slate-950'
                    : 'bg-emerald-500 text-slate-950';
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveCharacter(id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      selected ? activeClass : 'text-slate-300 hover:text-white'
                    }`}
                    title={`Control ${characters[id].name}`}
                  >
                    {characters[id].name}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => cycleOutfit(activeCharacterId)}
              className={`px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border ${accentRing} text-xs font-semibold shrink-0`}
              title={`Switch ${char.name}'s outfit (${currentOutfit.name})`}
            >
              {currentOutfit.name}
            </button>
            <div className="text-xs truncate">
              <span className={`px-2 py-0.5 rounded-full font-semibold mr-2 ${badgeColor}`}>
                {mood}
              </span>
              <span className="text-slate-300">
                {char.thoughtText ? `“${char.thoughtText}”` : char.statusText}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 w-full sm:w-auto sm:min-w-[440px]">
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
        <form onSubmit={onSubmit} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Talk to ${char.name} (e.g. 'cook dinner' or 'how are you?')`}
            className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
          />
          <button
            type="submit"
            disabled={chatBusy || !draft.trim()}
            className={`px-3.5 py-1.5 rounded-xl text-slate-950 text-xs font-semibold disabled:opacity-50 ${
              activeCharacterId === 'maya' ? 'bg-pink-400' : 'bg-emerald-500'
            }`}
          >
            {chatBusy ? '…' : 'Send'}
          </button>
        </form>
      </div>
    </footer>
  );
}
