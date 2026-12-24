import { useCallback, useEffect, useState } from 'react';
import { CHARACTER_LIST, getCharacterAccent } from '../../shared/characters.ts';
import { HISTORY_THRESHOLD } from '../../shared/constants.ts';
import type { CharacterId, MemorySnapshot } from '../../shared/domain.ts';
import { BADGE_CLASS, LOG_FILTER_OPTIONS, type PanelFilter } from '../constants/ui.ts';
import { fetchMemorySnapshot } from '../game/aiClient.ts';
import { useGameStore } from '../store/useGameStore.ts';

/**
 * Renders a character's memory snapshot including personality,
 * short-term summary, and long-term SQLite memories.
 */
function MemoryCard({ snapshot, id }: { snapshot: MemorySnapshot; id: CharacterId }) {
  const accent = getCharacterAccent(id);

  if (!snapshot.character) return null;

  return (
    <div className={`space-y-2 rounded-2xl border ${accent.border} bg-slate-900/60 p-2.5`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`font-bold text-xs ${accent.text}`}>{snapshot.character.name}</span>
        <div className="flex items-center gap-2 text-[10px] text-slate-400">
          <span>
            Buffer: <strong className="text-slate-100">{snapshot.messageCount ?? 0}</strong> /{' '}
            {snapshot.historyThreshold ?? HISTORY_THRESHOLD}
          </span>
          <span>
            {snapshot.aiEnabled ? `${snapshot.provider} · ${snapshot.model}` : 'utility fallback'}
          </span>
        </div>
      </div>

      <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 space-y-1">
        <div className={`font-semibold ${accent.text}`}>Personality</div>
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

/**
 * Side panel for inspecting live AI thought logs, dynamic relationships,
 * and persisted character memory snapshots, filterable by resident.
 */
export default function LogsPanel() {
  const logsOpen = useGameStore((s) => s.logsOpen);
  const toggleLogs = useGameStore((s) => s.toggleLogs);
  const logs = useGameStore((s) => s.logs);
  const relationships = useGameStore((s) => s.relationships);
  const setRelationships = useGameStore((s) => s.setRelationships);
  const clearLogs = useGameStore((s) => s.clearLogs);
  const [tab, setTab] = useState<'feed' | 'memory'>('feed');
  const [filter, setFilter] = useState<PanelFilter>('both');
  const [snapshots, setSnapshots] = useState<Partial<Record<CharacterId, MemorySnapshot>>>({});
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadMemory = useCallback(
    async (target: PanelFilter) => {
      setLoading(true);
      setMemoryError(null);
      const ids: CharacterId[] = target === 'both' ? CHARACTER_LIST.map((c) => c.id) : [target];
      try {
        const results = await Promise.all(
          ids.map(async (id) => [id, await fetchMemorySnapshot(id)] as const),
        );
        setSnapshots((prev) => {
          const next = { ...prev };
          for (const [id, data] of results) {
            next[id] = data;
          }
          return next;
        });
        for (const [, data] of results) {
          if (data.relationships && data.relationships.length > 0) {
            setRelationships(data.relationships);
          }
        }
      } catch {
        setMemoryError('Server offline — start `bun run server` to inspect SQLite memory.');
      } finally {
        setLoading(false);
      }
    },
    [setRelationships],
  );

  useEffect(() => {
    if (!logsOpen || tab !== 'memory') return;
    let cancelled = false;
    const ids: CharacterId[] = filter === 'both' ? CHARACTER_LIST.map((c) => c.id) : [filter];
    Promise.all(ids.map(async (id) => [id, await fetchMemorySnapshot(id)] as const))
      .then((results) => {
        if (cancelled) return;
        setMemoryError(null);
        setSnapshots((prev) => {
          const next = { ...prev };
          for (const [id, data] of results) {
            next[id] = data;
          }
          return next;
        });
        for (const [, data] of results) {
          if (data.relationships && data.relationships.length > 0) {
            setRelationships(data.relationships);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMemoryError('Server offline — start `bun run server` to inspect SQLite memory.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [logsOpen, tab, filter, setRelationships]);

  if (!logsOpen) return null;

  const visibleLogs =
    filter === 'both' ? logs : logs.filter((entry) => entry.characterId === filter);
  const visibleMemoryIds: CharacterId[] =
    filter === 'both' ? CHARACTER_LIST.map((c) => c.id) : [filter];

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
        {LOG_FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          const activeStyle =
            opt.id === 'both'
              ? 'bg-slate-200 text-slate-950'
              : getCharacterAccent(opt.id).pillActive;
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
              <div
                key={entry.id}
                className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {entry.characterId && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          getCharacterAccent(entry.characterId).badge
                        }`}
                      >
                        {entry.characterId}
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                        BADGE_CLASS[entry.kind]
                      }`}
                    >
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
          <p className="text-slate-400 text-center py-8">
            {loading ? 'Loading memory…' : 'No snapshot yet.'}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-2.5 space-y-2">
              <div className="font-bold text-slate-200">Dynamic Relationships</div>
              {relationships.map((rel) => {
                const pct = Math.max(0, Math.min(100, (rel.affinity + 100) / 2));
                const barClass =
                  rel.affinity <= -20
                    ? 'bg-rose-500'
                    : rel.affinity < 20
                      ? 'bg-amber-400'
                      : 'bg-emerald-400';
                const labelClass =
                  rel.affinity <= -20
                    ? 'text-rose-300'
                    : rel.affinity < 20
                      ? 'text-amber-300'
                      : 'text-emerald-300';
                const fromName = rel.fromId === 'alex' ? 'Alex' : 'Maya';
                const toName = rel.toId === 'alex' ? 'Alex' : 'Maya';
                return (
                  <div
                    key={`${rel.fromId}-${rel.toId}`}
                    className="bg-slate-900/60 border border-slate-700/70 rounded-xl p-2 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200">
                        {fromName} → {toName}
                      </span>
                      <span className={`text-[11px] font-semibold tabular-nums ${labelClass}`}>
                        {rel.label} ({rel.affinity >= 0 ? '+' : ''}
                        {rel.affinity})
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {rel.feeling && (
                      <p className="text-[11px] text-slate-300 leading-relaxed">{rel.feeling}</p>
                    )}
                    <div className="text-[10px] text-slate-500">
                      {rel.conversationsCount} chats
                      {rel.lastSummary ? ` · ${rel.lastSummary}` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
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
