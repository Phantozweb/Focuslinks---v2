import React, { useEffect, useMemo, useState } from 'react';
import {
  Mic,
  Search,
  X,
  Play,
  Pause,
  Loader2,
  Clock3,
  ListMusic,
  ChevronDown,
  ChevronUp,
  WifiOff
} from 'lucide-react';
import {
  artworkFor,
  buildSeriesIndex,
  epCode,
  fmtClock,
  fmtDate,
  fmtHours,
  getCatalog,
  loadProgressMap,
  type FocusCastEpisode
} from './focuscast';
import type { PodcastPlayer } from './usePodcastPlayer';

const SEARCH_CAP = 40;

const fmtDur = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m` : `${Math.round(min)}m`;

interface PodcastViewProps {
  player: PodcastPlayer;
}

const PodcastView: React.FC<PodcastViewProps> = ({ player }) => {
  const [episodes, setEpisodes] = useState<FocusCastEpisode[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [seriesNo, setSeriesNo] = useState(1);
  const [seasonNo, setSeasonNo] = useState(1);
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = () => {
    setFailed(false);
    getCatalog()
      .then((cat) => setEpisodes(cat.episodes))
      .catch(() => setFailed(true));
  };

  useEffect(load, []);

  const seriesIndex = useMemo(() => buildSeriesIndex(episodes ?? []), [episodes]);
  const totals = useMemo(() => {
    const minutes = (episodes ?? []).reduce((acc, e) => acc + e.durationMin, 0);
    return { count: episodes?.length ?? 0, hours: Math.round(minutes / 60) };
  }, [episodes]);

  /* listen-progress snapshot refreshes when playback target changes */
  const progressMap = useMemo(() => loadProgressMap(), [player.current?.id, player.time > 0]);

  const activeSeries = seriesIndex.find((s) => s.seriesNo === seriesNo);
  const activeSeason = activeSeries?.seasons.find((s) => s.seasonNo === seasonNo);

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;

  const visibleEpisodes: FocusCastEpisode[] = useMemo(() => {
    if (!episodes) return [];
    if (searching) {
      return episodes
        .filter(
          (ep) =>
            ep.title.toLowerCase().includes(q) ||
            ep.series.toLowerCase().includes(q) ||
            ep.season.toLowerCase().includes(q) ||
            ep.keywords.some((k) => k.toLowerCase().includes(q)) ||
            epCode(ep).toLowerCase().includes(q)
        )
        .slice(0, SEARCH_CAP);
    }
    return episodes
      .filter((ep) => ep.seriesNo === seriesNo && ep.seasonNo === seasonNo)
      .sort((a, b) => a.episodeNo - b.episodeNo);
  }, [episodes, searching, q, seriesNo, seasonNo]);

  const resumeItems = useMemo(() => {
    if (!episodes) return [];
    const byId = new Map(episodes.map((e) => [e.id, e] as const));
    return Object.entries(progressMap)
      .filter(([, p]) => p.pos > 20 && p.dur > 0 && p.pos < p.dur - 15)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, 3)
      .map(([id, p]) => ({ ep: byId.get(id), p }))
      .filter((x): x is { ep: FocusCastEpisode; p: (typeof progressMap)[string] } => Boolean(x.ep));
  }, [episodes, progressMap]);

  const isCurrent = (ep: FocusCastEpisode) => player.current?.id === ep.id;
  const progressOf = (ep: FocusCastEpisode) => {
    const p = progressMap[ep.id];
    return p && p.dur > 0 && p.pos > 20 ? Math.min(100, (p.pos / p.dur) * 100) : 0;
  };

  return (
    <div className="space-y-4">
      {/* ------------------------- header band ------------------------- */}
      <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-sm">
                <Mic className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                FocusLinks Listen · Community audio library
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">
              Focus Cast — the FocusLinks podcast
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed">
              The community's own narrated audio library — structured series on optometry foundations, ocular
              anatomy and ocular physiology, streamed straight from the FocusCast library.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60">
                {totals.count} episodes
              </span>
              <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-neutral-100 text-neutral-600 border border-neutral-200 dark:bg-neutral-800/70 dark:text-neutral-300 dark:border-neutral-700/60">
                {seriesIndex.length} series
              </span>
              <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-neutral-100 text-neutral-600 border border-neutral-200 dark:bg-neutral-800/70 dark:text-neutral-300 dark:border-neutral-700/60">
                {totals.hours} hours
              </span>
              <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60">
                Dual narrated
              </span>
              <span className="ml-1 hidden sm:inline text-[9px] font-mono text-neutral-400 dark:text-neutral-500">
                source: stromplayz/FocusCast
              </span>
            </div>
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search episodes, topics, keywords…"
              className="w-full h-10 pl-9 pr-8 rounded-2xl bg-neutral-50 dark:bg-[#0c0c11] border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus:border-neutral-400 dark:focus:border-neutral-600 transition-colors"
            />
            {searching && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded-md flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer"
                title="Clear search"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ------------------------- continue listening ------------------------- */}
      {resumeItems.length > 0 && (
        <div>
          <h3 className="px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
            Continue listening
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {resumeItems.map(({ ep, p }) => {
              const art = artworkFor(ep.seriesNo);
              const Icon = art.icon;
              const live = isCurrent(ep);
              const pct = Math.min(100, (p.pos / p.dur) * 100);
              return (
                <div
                  key={ep.id}
                  className={`rounded-2xl border bg-white dark:bg-[#14141e] p-3 flex items-center gap-3 transition-colors ${
                    live
                      ? 'border-violet-300 dark:border-violet-800 shadow-md shadow-violet-500/10'
                      : 'border-neutral-200/70 dark:border-neutral-800'
                  }`}
                >
                  <button
                    onClick={() => player.toggleEpisode(ep)}
                    className={`relative h-11 w-11 shrink-0 rounded-xl bg-gradient-to-br ${art.gradient} text-white flex items-center justify-center shadow-sm cursor-pointer active:scale-95 transition-transform`}
                    title={live && player.playing ? 'Pause' : 'Resume'}
                  >
                    {live && player.loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : live && player.playing ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    )}
                    {live && player.playing && (
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 flex items-end gap-0.5 h-1.5" aria-hidden="true">
                        <span className="w-0.5 bg-white/90 rounded-full animate-eq-1" />
                        <span className="w-0.5 bg-white/90 rounded-full animate-eq-2" />
                        <span className="w-0.5 bg-white/90 rounded-full animate-eq-3" />
                      </span>
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black text-neutral-900 dark:text-white truncate leading-tight">
                      {ep.title}
                    </p>
                    <p className="mt-0.5 text-[9px] font-mono font-bold text-neutral-400 truncate">
                      {epCode(ep)} · {ep.series}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1 flex-1 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                        <div className={`h-full rounded-full bg-gradient-to-r ${art.gradient}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[9px] font-mono font-bold text-neutral-400 shrink-0">
                        {fmtClock(Math.max(0, p.dur - p.pos))} left
                      </span>
                    </div>
                  </div>
                  <Icon className="h-4 w-4 text-neutral-200 dark:text-neutral-700 shrink-0" aria-hidden="true" />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ------------------------- browser ------------------------- */}
      <div className="grid gap-4 lg:grid-cols-[290px_1fr] items-start">
        {/* Rail */}
        <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-3 space-y-3 lg:sticky lg:top-24">
          <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">Series</p>
          <div className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible pb-1 lg:pb-0 -mx-1 px-1 lg:mx-0 lg:px-0">
            {seriesIndex.map((s) => {
              const art = artworkFor(s.seriesNo);
              const Icon = art.icon;
              const active = !searching && s.seriesNo === seriesNo;
              return (
                <button
                  key={s.seriesNo}
                  onClick={() => {
                    setQuery('');
                    setSeriesNo(s.seriesNo);
                    setSeasonNo(1);
                  }}
                  className={`shrink-0 lg:shrink min-w-[240px] lg:min-w-0 text-left rounded-2xl border p-2.5 flex items-center gap-3 transition-all cursor-pointer ${
                    active
                      ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-[#0c0c11] shadow-sm'
                      : 'border-neutral-200/70 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className={`h-10 w-10 shrink-0 rounded-xl bg-gradient-to-br ${art.gradient} text-white flex items-center justify-center shadow-sm`}>
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xs font-black truncate leading-tight ${active ? 'text-neutral-900 dark:text-white' : 'text-neutral-700 dark:text-neutral-300'}`}>
                      {s.series}
                    </p>
                    <p className="text-[9px] font-semibold text-neutral-400 mt-0.5">
                      {s.episodeCount} episodes · {fmtHours(s.minutes)}
                    </p>
                  </div>
                </button>
              );
            })}
            {failed && (
              <div className="shrink-0 lg:shrink min-w-[240px] lg:min-w-0 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 p-3 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                Couldn't load the catalog.
                <button onClick={load} className="block mt-1.5 py-1 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer">
                  Retry
                </button>
              </div>
            )}
          </div>

          {activeSeries && !searching && (
            <div className="pt-1 border-t border-neutral-100 dark:border-neutral-800/60">
              <p className="px-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                Seasons · {activeSeries.series}
              </p>
              <div className="flex gap-1.5 overflow-x-auto lg:flex-col lg:overflow-visible pb-1 lg:pb-0 -mx-1 px-1 lg:mx-0 lg:px-0">
                {activeSeries.seasons.map((t) => {
                  const active = t.seasonNo === seasonNo;
                  return (
                    <button
                      key={t.seasonNo}
                      onClick={() => setSeasonNo(t.seasonNo)}
                      className={`shrink-0 min-w-[220px] lg:min-w-0 text-left px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-neutral-900 dark:bg-white border-neutral-900 dark:border-white text-white dark:text-neutral-900'
                          : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold truncate">
                          <span className="font-mono text-[9px] mr-1.5 opacity-60">S{String(t.seasonNo).padStart(2, '0')}</span>
                          {t.season}
                        </span>
                        <span className={`text-[9px] font-mono shrink-0 ${active ? 'opacity-70' : 'text-neutral-400 dark:text-neutral-500'}`}>
                          {t.episodeCount} · {fmtDur(t.minutes)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Episodes */}
        <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-3 sm:p-4 min-w-0">
          {/* Pane header */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1">
            <div className="min-w-0">
              {searching ? (
                <h3 className="text-sm font-black text-neutral-900 dark:text-white truncate">
                  Results for “{query.trim()}”
                </h3>
              ) : activeSeries && activeSeason ? (
                <h3 className="text-sm font-black text-neutral-900 dark:text-white truncate">
                  <span className="font-mono text-[10px] font-bold text-neutral-400 mr-2">
                    S{String(activeSeason.seasonNo).padStart(2, '0')}
                  </span>
                  {activeSeason.season}
                </h3>
              ) : (
                <h3 className="text-sm font-black text-neutral-900 dark:text-white">Episodes</h3>
              )}
              <p className="text-[10px] font-semibold text-neutral-400 mt-0.5">
                {episodes
                  ? searching
                    ? `${visibleEpisodes.length}${visibleEpisodes.length === SEARCH_CAP ? '+' : ''} matching episodes`
                    : `${activeSeason?.episodeCount ?? 0} episodes · ${fmtDur(activeSeason?.minutes ?? 0)}`
                  : 'Loading catalog…'}
              </p>
            </div>
            {searching && (
              <button
                onClick={() => setQuery('')}
                className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
              >
                Clear search
              </button>
            )}
          </div>

          {/* States */}
          {!episodes && !failed && (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="rounded-2xl border border-neutral-200/60 dark:border-neutral-800 p-3 flex items-center gap-3 animate-pulse">
                  <div className="h-10 w-10 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-1/3 rounded bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-2.5 w-3/4 rounded bg-neutral-100 dark:bg-neutral-800/70" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {failed && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 p-6 text-center">
              <WifiOff className="h-5 w-5 mx-auto text-rose-500" />
              <p className="mt-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                The Focus Cast catalog couldn't be loaded.
              </p>
              <p className="mt-1 text-[11px] text-rose-600/80 dark:text-rose-400/80">
                Check your connection, then try again.
              </p>
              <button
                onClick={load}
                className="mt-3 py-1.5 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {episodes && visibleEpisodes.length === 0 && searching && (
            <div className="py-10 text-center">
              <Mic className="h-5 w-5 mx-auto text-neutral-300 dark:text-neutral-600" />
              <p className="mt-2 text-xs font-bold text-neutral-500 dark:text-neutral-400">
                No episodes match “{query.trim()}”.
              </p>
              <p className="text-[11px] text-neutral-400 mt-1">Try a topic like “glaucoma”, “retina” or “refraction”.</p>
            </div>
          )}

          {/* Episode rows */}
          {episodes && (
            <div className="space-y-2">
              {visibleEpisodes.map((ep) => {
                const art = artworkFor(ep.seriesNo);
                const Icon = art.icon;
                const live = isCurrent(ep);
                const expanded = expandedId === ep.id;
                const pct = progressOf(ep);
                return (
                  <article
                    key={ep.id}
                    className={`group rounded-2xl border p-3 transition-all ${
                      live
                        ? 'border-violet-300 dark:border-violet-800 bg-violet-50/50 dark:bg-violet-950/20'
                        : 'border-neutral-200/60 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => player.toggleEpisode(ep)}
                        className={`relative h-10 w-10 shrink-0 rounded-full bg-gradient-to-br ${art.gradient} text-white flex items-center justify-center shadow-sm cursor-pointer active:scale-95 transition-transform`}
                        title={live && player.playing ? `Pause ${ep.title}` : `Play ${ep.title}`}
                      >
                        {live && player.loading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : live && player.playing ? (
                          <Pause className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="h-4 w-4 fill-current ml-0.5" />
                        )}
                        {live && player.playing && (
                          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 flex items-end gap-0.5 h-1.5" aria-hidden="true">
                            <span className="w-0.5 bg-white/90 rounded-full animate-eq-1" />
                            <span className="w-0.5 bg-white/90 rounded-full animate-eq-2" />
                            <span className="w-0.5 bg-white/90 rounded-full animate-eq-3" />
                          </span>
                        )}
                      </button>

                      <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setExpandedId(expanded ? null : ep.id)}>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-mono font-black tracking-wide border ${art.chip}`}>
                            {epCode(ep)}
                          </span>
                          <span className="text-[9px] font-semibold text-neutral-400">Episode {ep.episodeNo}</span>
                          <span className="text-neutral-300 dark:text-neutral-700">·</span>
                          <span className="flex items-center gap-1 text-[9px] font-semibold text-neutral-400">
                            <Clock3 className="h-3 w-3" />
                            {fmtDur(ep.durationMin)}
                          </span>
                          <span className="text-neutral-300 dark:text-neutral-700">·</span>
                          <span className="text-[9px] font-semibold text-neutral-400">{fmtDate(ep.date)}</span>
                          {searching && (
                            <>
                              <span className="text-neutral-300 dark:text-neutral-700">·</span>
                              <span className="text-[9px] font-bold text-neutral-500 dark:text-neutral-400 truncate max-w-36">
                                {ep.series}
                              </span>
                            </>
                          )}
                          {pct > 0 && (
                            <>
                              <span className="text-neutral-300 dark:text-neutral-700">·</span>
                              <span className="text-[9px] font-bold text-violet-600 dark:text-violet-400">
                                {Math.round(pct)}% listened
                              </span>
                            </>
                          )}
                        </div>
                        <h4 className={`text-sm font-black leading-snug ${live ? 'text-violet-700 dark:text-violet-300' : 'text-neutral-900 dark:text-white'}`}>
                          {ep.title}
                        </h4>
                        <p className={`mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400 ${expanded ? '' : 'line-clamp-2'}`}>
                          {ep.description}
                        </p>

                        {expanded && (
                          <div className="mt-2 space-y-2">
                            <div className="flex flex-wrap gap-1">
                              {ep.keywords.map((k) => (
                                <button
                                  key={k}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setQuery(k);
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[9px] font-bold text-neutral-500 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                                >
                                  {k}
                                </button>
                              ))}
                            </div>
                            <p className="text-[9px] font-mono font-semibold text-neutral-400 flex items-center gap-2">
                              <span>Narration: {ep.narration === 'dual' ? 'dual voice (Host + Guide)' : 'solo'}</span>
                              <span className="text-neutral-300 dark:text-neutral-700">|</span>
                              <span className="truncate max-w-56" title={ep.url}>{ep.url}</span>
                            </p>
                          </div>
                        )}

                        {pct > 0 && (
                          <div className="mt-2 h-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                            <div className={`h-full rounded-full bg-gradient-to-r ${art.gradient}`} style={{ width: `${pct}%` }} />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          onClick={() => setExpandedId(expanded ? null : ep.id)}
                          className="h-6 w-6 rounded-lg flex items-center justify-center text-neutral-300 hover:text-neutral-600 dark:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                          title={expanded ? 'Collapse details' : 'Episode details'}
                        >
                          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                        <div className="hidden sm:flex items-center gap-1 text-[9px] font-mono font-bold text-neutral-300 dark:text-neutral-600">
                          <ListMusic className="h-3 w-3" />
                          {ep.seasonNo}.{ep.episodeNo}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export { PodcastView };
