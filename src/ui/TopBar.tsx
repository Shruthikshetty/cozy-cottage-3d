import { useGameStore } from '../store/useGameStore.ts';

const SPEEDS = [0, 1, 2] as const;

export default function TopBar() {
  const {
    day,
    timeMinutes,
    speed,
    muted,
    aiEnabled,
    logsOpen,
    setSpeed,
    toggleMute,
    toggleAi,
    toggleLogs,
    rotateCamera,
  } = useGameStore();
  const totalMin = Math.floor(timeMinutes);
  const h24 = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 >= 12 ? 'PM' : 'AM';

  return (
    <header className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 shrink-0">
      <h1 className="font-bold text-white text-sm sm:text-base">Cozy Cottage 3D</h1>
      <div className="flex items-center gap-2 text-xs">
        <button
          onClick={toggleAi}
          className={`px-2.5 py-1 rounded-full font-semibold border transition ${
            aiEnabled
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
              : 'bg-amber-500/20 text-amber-300 border-amber-400/60'
          }`}
          title="Switch between autonomous AI mode and manual click/WASD control"
        >
          {aiEnabled ? '🤖 AI' : '🎮 Manual'}
        </button>
        <span className="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 tabular-nums">
          Day {day} · {h12}:{String(m).padStart(2, '0')} {ampm}
        </span>
        <div className="flex bg-slate-800 rounded-full p-0.5 border border-slate-700">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-2 py-1 rounded-full font-semibold ${speed === s ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'}`}
            >
              {s === 0 ? '⏸' : `${s}x`}
            </button>
          ))}
        </div>
        <button onClick={() => rotateCamera(-Math.PI / 4)} className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700">⟲</button>
        <button onClick={() => rotateCamera(Math.PI / 4)} className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700">⟳</button>
        <button
          onClick={toggleLogs}
          className={`px-2 py-1 rounded-full border transition ${
            logsOpen
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
              : 'bg-slate-800 border-slate-700 text-slate-200'
          }`}
          title="Open Alex's thought & memory logs"
          aria-label="Toggle logs"
        >
          📋
        </button>
        <button onClick={toggleMute} className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700">{muted ? '🔇' : '🔊'}</button>
      </div>
    </header>
  );
}
