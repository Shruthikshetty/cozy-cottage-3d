import { useState, type FormEvent } from 'react';
import { useGameStore, type Needs } from '../store/useGameStore.ts';
import { OUTFITS } from '../data/furnitureCatalog.ts';
import { sendChatMessage } from '../game/aiClient.ts';

const colorFor = (v: number): string => (v >= 55 ? '#34d399' : v >= 28 ? '#fbbf24' : '#f43f5e');

const NEED_ICONS: Record<keyof Needs, string> = {
  energy: '⚡',
  hunger: '🍽',
  fun: '🎮',
  hygiene: '🫧',
};

export default function NeedsHud() {
  const {
    needs,
    statusText,
    thoughtText,
    outfitIdx,
    chatBusy,
    day,
    timeMinutes,
    cycleOutfit,
    setThought,
    queueAction,
    setChatBusy,
    addLog,
  } = useGameStore();
  const [draft, setDraft] = useState('');

  const avg = (needs.energy + needs.hunger + needs.fun + needs.hygiene) / 4;
  const mood = avg >= 70 ? 'Happy' : avg >= 45 ? 'Okay' : 'Needs Care';

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const message = draft.trim();
    if (!message || chatBusy) return;
    setDraft('');
    setChatBusy(true);
    addLog({ kind: 'chat', source: 'you', text: message });
    try {
      const res = await sendChatMessage({
        characterId: 'alex',
        message,
        day,
        timeMinutes,
        needs: { ...needs },
      });
      setThought(res.say);
      addLog({
        kind: 'reply',
        source: res.source,
        actionId: res.actionId,
        text: res.say,
      });
      if (res.compressed) {
        addLog({
          kind: 'memory',
          source: 'sqlite',
          text: 'Compressed old messages into short-term memory, updated personality, and archived overflow to long-term SQL.',
        });
      }
      if (res.actionId) queueAction(res.actionId);
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <footer className="bg-slate-900 border-t border-slate-800 px-4 py-2.5 shrink-0">
      <div className="max-w-5xl mx-auto flex flex-col gap-2">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={cycleOutfit}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-emerald-400/50 text-xs font-semibold shrink-0"
              title={`Switch outfit (${OUTFITS[outfitIdx].name})`}
            >
              Alex ({OUTFITS[outfitIdx].name})
            </button>
            <div className="text-xs truncate">
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold mr-2">
                {mood}
              </span>
              <span className="text-slate-300">{thoughtText ? `“${thoughtText}”` : statusText}</span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 w-full sm:w-auto sm:min-w-[420px]">
            {(Object.entries(needs) as Array<[keyof Needs, number]>).map(([key, val]) => (
              <div key={key} className="bg-slate-800 rounded-xl px-2.5 py-1.5 border border-slate-700">
                <div className="flex justify-between text-[11px] capitalize mb-1">
                  <span>{NEED_ICONS[key]} {key}</span>
                  <span className="tabular-nums text-slate-400">{Math.round(val)}%</span>
                </div>
                <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.round(val)}%`, backgroundColor: colorFor(val) }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        <form onSubmit={onSubmit} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Talk to Alex (e.g. 'cook dinner' or 'how are you?')"
            className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
          />
          <button
            type="submit"
            disabled={chatBusy || !draft.trim()}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold disabled:opacity-50"
          >
            {chatBusy ? '…' : 'Send'}
          </button>
        </form>
      </div>
    </footer>
  );
}
