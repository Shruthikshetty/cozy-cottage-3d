import { SIM_SPEEDS } from '../../shared/constants.ts';
import { formatClock12 } from '../../shared/domain.ts';
import { CAMERA_ROTATE_STEP } from '../constants/game.ts';
import { useGameStore } from '../store/useGameStore.ts';

/**
 * Top header bar with AI/manual toggle, day clock, simulation speed controls,
 * camera rotation, logs panel toggle, and audio mute button.
 */
export default function TopBar() {
  const day = useGameStore((s) => s.day);
  const timeMinutes = useGameStore((s) => s.timeMinutes);
  const speed = useGameStore((s) => s.speed);
  const muted = useGameStore((s) => s.muted);
  const aiEnabled = useGameStore((s) => s.aiEnabled);
  const logsOpen = useGameStore((s) => s.logsOpen);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const toggleAi = useGameStore((s) => s.toggleAi);
  const toggleLogs = useGameStore((s) => s.toggleLogs);
  const rotateCamera = useGameStore((s) => s.rotateCamera);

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
          Day {day} · {formatClock12(timeMinutes)}
        </span>
        <div className="flex bg-slate-800 rounded-full p-0.5 border border-slate-700">
          {SIM_SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-2 py-1 rounded-full font-semibold ${
                speed === s ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              {s === 0 ? '⏸' : `${s}x`}
            </button>
          ))}
        </div>
        <button
          onClick={() => rotateCamera(-CAMERA_ROTATE_STEP)}
          className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700"
        >
          ⟲
        </button>
        <button
          onClick={() => rotateCamera(CAMERA_ROTATE_STEP)}
          className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700"
        >
          ⟳
        </button>
        <button
          onClick={toggleLogs}
          className={`px-2 py-1 rounded-full border transition ${
            logsOpen
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
              : 'bg-slate-800 border-slate-700 text-slate-200'
          }`}
          title="Open residents' thought & memory logs"
          aria-label="Toggle logs"
        >
          📋
        </button>
        <button
          onClick={toggleMute}
          className="px-2 py-1 rounded-full bg-slate-800 border border-slate-700"
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
    </header>
  );
}
