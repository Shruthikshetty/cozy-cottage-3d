import { useCallback, useEffect, useState } from 'react';
import { useGameStore, type LogKind } from '../store/useGameStore.ts';

interface MemorySnapshot {
  dbPath?: string;
  historyThreshold?: number;
  messageCount?: number;
  provider?: string;
  model?: string;
  aiEnabled?: boolean;
  character?: {
    id: string;
    name: string;
    personality: string;
    short_term_memory: string;
    updated_at: string;
  };
  longTermMemories?: Array<{
    id: number;
    content: string;
    importance: number;
    created_at: string;
  }>;
}

const BADGE_CLASS: Record<LogKind, string> = {
  think: 'bg-emerald-500/20 text-emerald-300',
  chat: 'bg-sky-500/20 text-sky-300',
  reply: 'bg-violet-500/20 text-violet-300',
  memory: 'bg-amber-500/20 text-amber-300',
};

export default function LogsPanel() {
  const { logsOpen, toggleLogs, logs, clearLogs } = useGameStore();
  const [tab, setTab] = useState<'feed' | 'memory'>('feed');
  const [snapshot, setSnapshot] = useState<MemorySnapshot | null>(null);
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadMemory = useCallback(async () => {
    setLoading(true);
    setMemoryError(null);
    try {
      const res = await fetch('/api/memory?characterId=alex');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSnapshot((await res.json()) as MemorySnapshot);
    } catch {
      setMemoryError('Server offline — start `bun run server` to inspect SQLite memory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (logsOpen && tab === 'memory') void loadMemory();
  }, [logsOpen, tab, loadMemory]);

  if (!logsOpen) return null;

  return (
    <aside className="fixed top-12 right-3 bottom-24 w-80 sm:w-96 z-40 bg-slate-900/95 backdrop-blur border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-xs">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
        <div className="flex items-center gap-1 bg-slate-800 rounded-full p-0.5 border border-slate-700">
          <button
            onClick={() => setTab('feed')}
            className={`px-2.5 py-1 rounded-full font-semibold ${
              tab === 'feed' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Live ({logs.length})
          </button>
          <button
            onClick={() => setTab('memory')}
            className={`px-2.5 py-1 rounded-full font-semibold ${
              tab === 'memory' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Memory
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {tab === 'feed' ? (
            <button
              onClick={clearLogs}
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="Clear logs"
            >
              Clear
            </button>
          ) : (
            <button
              onClick={() => void loadMemory()}
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="Refresh memory snapshot"
            >
              {loading ? '…' : 'Refresh'}
            </button>
          )}
          <button
            onClick={toggleLogs}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            title="Close logs"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tab === 'feed' ? (
          logs.length === 0 ? (
            <p className="text-slate-400 text-center py-8">
              No thoughts yet. Turn on <span className="text-slate-200 font-semibold">AI: On</span> or chat with Alex.
            </p>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold uppercase ${BADGE_CLASS[entry.kind]}`}>
                      {entry.kind}
                    </span>
                    {entry.source && (
                      <span className="text-[10px] text-slate-400">{entry.source}</span>
                    )}
                    {entry.actionId && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-700 text-[10px] text-slate-200">
                        → {entry.actionId}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 tabular-nums">{entry.time}</span>
                </div>
                <p className="text-slate-200 leading-relaxed">{entry.text}</p>
              </div>
            ))
          )
        ) : memoryError ? (
          <p className="text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
            {memoryError}
          </p>
        ) : !snapshot?.character ? (
          <p className="text-slate-400 text-center py-8">{loading ? 'Loading memory…' : 'No snapshot yet.'}</p>
        ) : (
          <div className="space-y-3">
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 flex items-center justify-between">
              <span className="text-slate-400">
                Buffer: <strong className="text-slate-100">{snapshot.messageCount ?? 0}</strong> / {snapshot.historyThreshold ?? 24}
              </span>
              <span className="text-[10px] text-slate-400">
                {snapshot.aiEnabled ? `${snapshot.provider} · ${snapshot.model}` : 'utility fallback'}
              </span>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 space-y-1">
              <div className="font-semibold text-emerald-300">Personality</div>
              <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                {snapshot.character.personality}
              </p>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 space-y-1">
              <div className="font-semibold text-sky-300">Short-Term Memory</div>
              <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">
                {snapshot.character.short_term_memory || '(empty — fills after first compression)'}
              </p>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 space-y-1.5">
              <div className="font-semibold text-amber-300">
                Long-Term SQLite ({snapshot.longTermMemories?.length ?? 0})
              </div>
              {snapshot.longTermMemories && snapshot.longTermMemories.length > 0 ? (
                <ul className="space-y-1 text-slate-300 list-disc list-inside">
                  {snapshot.longTermMemories.map((m) => (
                    <li key={m.id}>{m.content}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-400">(none yet)</p>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
