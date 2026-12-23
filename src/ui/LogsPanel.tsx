import { useCallback, useEffect, useState } from 'react';
import { useGameStore, type CharacterId, type LogKind } from '../store/useGameStore.ts';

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

type PanelFilter = 'both' | CharacterId;

const BADGE_CLASS: Record<LogKind, string> = {
  think: 'bg-emerald-500/20 text-emerald-300',
  chat: 'bg-sky-500/20 text-sky-300',
  reply: 'bg-violet-500/20 text-violet-300',
  memory: 'bg-amber-500/20 text-amber-300',
  social: 'bg-pink-500/20 text-pink-300',
};

const FILTER_OPTIONS: ReadonlyArray<{ id: PanelFilter; label: string }> = [
  { id: 'both', label: 'Both' },
  { id: 'alex', label: 'Alex' },
  { id: 'maya', label: 'Maya' },
];

function MemoryCard({ snapshot, id }: { snapshot: MemorySnapshot; id: CharacterId }) {
  const isMaya = id === 'maya';
  const accentText = isMaya ? 'text-pink-300' : 'text-emerald-300';
  const borderClass = isMaya ? 'border-pink-500/30' : 'border-emerald-500/30';

  if (!snapshot.character) return null;

  return (
    <div className={`space-y-2 rounded-2xl border ${borderClass} bg-slate-900/60 p-2.5`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`font-bold text-xs ${accentText}`}>{snapshot.character.name}</span>
        <div className="flex items-center gap-2 text-[10px] text-slate-400">
          <span>
            Buffer: <strong className="text-slate-100">{snapshot.messageCount ?? 0}</strong> /{' '}
            {snapshot.historyThreshold ?? 24}
          </span>
          <span>
            {snapshot.aiEnabled ? `${snapshot.provider} · ${snapshot.model}` : 'utility fallback'}
          </span>
        </div>
      </div>

      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 space-y-1">
        <div className={`font-semibold ${accentText}`}>Personality</div>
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
  );
}

export default function LogsPanel() {
  const { logsOpen, toggleLogs, logs, clearLogs } = useGameStore();
  const [tab, setTab] = useState<'feed' | 'memory'>('feed');
  const [filter, setFilter] = useState<PanelFilter>('both');
  const [snapshots, setSnapshots] = useState<Partial<Record<CharacterId, MemorySnapshot>>>({});
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadMemory = useCallback(async (target: PanelFilter) => {
    setLoading(true);
    setMemoryError(null);
    const ids: CharacterId[] = target === 'both' ? ['alex', 'maya'] : [target];
    try {
      const results = await Promise.all(
        ids.map(async (id) => {
          const res = await fetch(`/api/memory?characterId=${id}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return [id, (await res.json()) as MemorySnapshot] as const;
        })
      );
      setSnapshots((prev) => {
        const next = { ...prev };
        for (const [id, data] of results) next[id] = data;
        return next;
      });
    } catch {
      setMemoryError('Server offline — start `bun run server` to inspect SQLite memory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (logsOpen && tab === 'memory') void loadMemory(filter);
  }, [logsOpen, tab, filter, loadMemory]);

  if (!logsOpen) return null;

  const visibleLogs =
    filter === 'both' ? logs : logs.filter((entry) => entry.characterId === filter);
  const visibleMemoryIds: CharacterId[] = filter === 'both' ? ['alex', 'maya'] : [filter];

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
            Live ({visibleLogs.length})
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
              onClick={() => void loadMemory(filter)}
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

      <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-800/80 bg-slate-900/60">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          const activeStyle =
            opt.id === 'maya'
              ? 'bg-pink-500 text-slate-950'
              : opt.id === 'alex'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-200 text-slate-950';
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`flex-1 py-1 rounded-lg font-semibold transition ${
                active ? activeStyle : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {tab === 'feed' ? (
          visibleLogs.length === 0 ? (
            <p className="text-slate-400 text-center py-8">
              No thoughts yet{filter !== 'both' ? ` for ${filter}` : ''}. Turn on{' '}
              <span className="text-slate-200 font-semibold">AI: On</span> or chat with a resident.
            </p>
          ) : (
            visibleLogs.map((entry) => (
              <div key={entry.id} className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {entry.characterId && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          entry.characterId === 'maya'
                            ? 'bg-pink-500/20 text-pink-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {entry.characterId}
                      </span>
                    )}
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
        ) : visibleMemoryIds.every((id) => !snapshots[id]?.character) ? (
          <p className="text-slate-400 text-center py-8">{loading ? 'Loading memory…' : 'No snapshot yet.'}</p>
        ) : (
          <div className="space-y-3">
            {visibleMemoryIds.map((id) => {
              const snap = snapshots[id];
              return snap ? <MemoryCard key={id} id={id} snapshot={snap} /> : null;
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
