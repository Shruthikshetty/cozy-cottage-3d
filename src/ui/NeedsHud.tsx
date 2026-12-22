import { useGameStore, type Needs } from '../store/useGameStore.ts';
import { OUTFITS } from '../data/furnitureCatalog.ts';

const colorFor = (v: number): string => (v >= 55 ? '#34d399' : v >= 28 ? '#fbbf24' : '#f43f5e');

const NEED_ICONS: Record<keyof Needs, string> = {
  energy: '⚡',
  hunger: '🍽',
  fun: '🎮',
  hygiene: '🫧',
};

export default function NeedsHud() {
  const { needs, statusText, outfitIdx, cycleOutfit } = useGameStore();
  const avg = (needs.energy + needs.hunger + needs.fun + needs.hygiene) / 4;
  const mood = avg >= 70 ? 'Happy' : avg >= 45 ? 'Okay' : 'Needs Care';

  return (
    <footer className="bg-slate-900 border-t border-slate-800 px-4 py-2.5 shrink-0">
      <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={cycleOutfit}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-emerald-400/50 text-xs font-semibold"
            title={`Switch outfit (${OUTFITS[outfitIdx].name})`}
          >
            Alex ({OUTFITS[outfitIdx].name})
          </button>
          <div className="text-xs">
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold mr-2">{mood}</span>
            <span className="text-slate-400">{statusText}</span>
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
    </footer>
  );
}
