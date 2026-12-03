import React, { useState } from 'react';
import {
  BookOpen,
  Headphones,
  Download,
  Bookmark,
  Check,
  Play,
  Pause,
  FileText,
  Clock3,
  ListMusic,
  Gauge,
  Mic,
  X,
  RotateCcw,
  RotateCw,
  Loader2
} from 'lucide-react';
import { DoctorAvatar } from '../common/DoctorAvatar';
import {
  useLibraryAudiobooks,
  useLibraryNotes,
  useMemberAvatarMap,
  DbSkeleton,
  DbErrorNote,
} from './communityDb';
import { PodcastView } from './PodcastView';
import { usePodcastPlayer, type PodcastPlayer } from './usePodcastPlayer';
import { artworkFor, epCode, fmtClock } from './focuscast';

type LibraryMode = 'podcast' | 'notes' | 'audiobooks';

const KIND_STYLES: Record<string, string> = {
  'Cheat Sheet': 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60',
  'Wall Chart': 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60',
  'Pocket Guide': 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-900/60',
  'Template': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60',
  'Protocol': 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60',
  'Handout': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60'
};

const fmtDuration = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : `${min}m`;

const LibraryView: React.FC = () => {
  const { notes, loading: notesLoading, error: notesError } = useLibraryNotes();
  const { audiobooks, loading: audioLoading, error: audioError } = useLibraryAudiobooks();
  const { avatarFor } = useMemberAvatarMap();
  const [mode, setMode] = useState<LibraryMode>('podcast');
  const [savedNoteIds, setSavedNoteIds] = useState<Set<string>>(new Set(['ln-scleral', 'ln-myopia-ref']));
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [savedAudioIds, setSavedAudioIds] = useState<Set<string>>(new Set());
  const player = usePodcastPlayer();

  const toggleSavedNote = (id: string) => {
    setSavedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSavedAudio = (id: string) => {
    setSavedAudioIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* Header band */}
      <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-violet-500 via-purple-500 to-fuchsia-500 text-white flex items-center justify-center shadow-sm">
                <BookOpen className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                The FocusLinks Library
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">
              Listen and learn — Focus Cast, notes &amp; audiobooks
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Focus Cast — the community's own podcast with 300 narrated episodes — alongside member-authored
              study notes, wall charts and full audiobooks kept current by their original authors.
            </p>
          </div>

          {/* Mode switch */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-neutral-100 dark:bg-neutral-800/70">
            <button
              onClick={() => setMode('podcast')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                mode === 'podcast'
                  ? 'bg-white dark:bg-[#14141e] text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              Podcast
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-neutral-200/80 dark:bg-neutral-700/80 text-neutral-600 dark:text-neutral-300">
                300
              </span>
            </button>
            <button
              onClick={() => setMode('notes')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                mode === 'notes'
                  ? 'bg-white dark:bg-[#14141e] text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Notes
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-neutral-200/80 dark:bg-neutral-700/80 text-neutral-600 dark:text-neutral-300">
                {notesLoading ? '…' : notes.length}
              </span>
            </button>
            <button
              onClick={() => setMode('audiobooks')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                mode === 'audiobooks'
                  ? 'bg-white dark:bg-[#14141e] text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <Headphones className="h-3.5 w-3.5" />
              Audiobooks
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-neutral-200/80 dark:bg-neutral-700/80 text-neutral-600 dark:text-neutral-300">
                {audioLoading ? '…' : audiobooks.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------ PODCAST ------------------------------ */}
      {mode === 'podcast' && <PodcastView player={player} />}

      {/* ------------------------------- NOTES ------------------------------- */}
      {mode === 'notes' && (notesLoading ? (
        <DbSkeleton rows={3} />
      ) : notesError ? (
        <DbErrorNote error={notesError} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {notes.map((note) => {
            const saved = savedNoteIds.has(note.id);
            return (
              <article
                key={note.id}
                className="group rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-4 flex flex-col gap-3 hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-lg hover:shadow-neutral-900/5 dark:hover:shadow-black/30 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${KIND_STYLES[note.kind]}`}>
                    {note.kind}
                  </span>
                  <button
                    onClick={() => toggleSavedNote(note.id)}
                    title={saved ? 'Remove from My Shelf' : 'Save to My Shelf'}
                    className={`h-7 w-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      saved
                        ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                        : 'text-neutral-300 hover:text-neutral-500 hover:bg-neutral-100 dark:text-neutral-600 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-amber-400' : ''}`} />
                  </button>
                </div>

                <div>
                  <h4 className="text-sm font-black leading-snug text-neutral-900 dark:text-white">
                    {note.title}
                  </h4>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400 line-clamp-2">
                    {note.description}
                  </p>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap gap-1">
                  {note.tags.map((t) => (
                    <span key={t} className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[9px] font-bold text-neutral-500 dark:text-neutral-400">
                      {t}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1 mt-auto">
                  <DoctorAvatar
                    src={avatarFor(note.author.name)}
                    alt={note.author.name}
                    profession={note.author.profession}
                    className="h-7 w-7 rounded-full"
                    verified
                    badgeSize="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 truncate leading-tight">
                      {note.author.name}
                    </p>
                    <p className="text-[9px] font-mono text-neutral-400 truncate leading-tight">
                      {note.author.credentials}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800/60 pt-2.5">
                  <div className="flex items-center gap-2.5 text-[10px] font-semibold text-neutral-400">
                    <span className="flex items-center gap-1">
                      <FileText className="h-3 w-3" />
                      {note.pages} pp
                    </span>
                    <span>{note.fileSize}</span>
                    <span className="text-neutral-300 dark:text-neutral-700">|</span>
                    <span>{note.downloads.toLocaleString()} downloads</span>
                  </div>
                  <button
                    className={`h-7 px-2.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                      saved
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                    title="Download note"
                  >
                    {saved ? <Check className="h-3 w-3" /> : <Download className="h-3 w-3" />}
                    {saved ? 'Saved' : 'Get'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ))}

      {/* ----------------------------- AUDIOBOOKS ----------------------------- */}
      {mode === 'audiobooks' && (audioLoading ? (
        <DbSkeleton rows={3} />
      ) : audioError ? (
        <DbErrorNote error={audioError} />
      ) : (
        <div className="space-y-4">
          {audiobooks.map((book) => {
            const isPlaying = playingId === book.id;
            const saved = savedAudioIds.has(book.id);
            return (
              <article
                key={book.id}
                className={`rounded-3xl border bg-white dark:bg-[#14141e] p-4 sm:p-5 transition-all ${
                  isPlaying
                    ? 'border-violet-300 dark:border-violet-800 shadow-lg shadow-violet-500/10'
                    : 'border-neutral-200/70 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  {/* Cover */}
                  <div className={`relative h-24 w-24 shrink-0 rounded-2xl bg-gradient-to-br ${book.gradient} text-white flex items-center justify-center shadow-md overflow-hidden`}>
                    <div className="absolute -bottom-3 -right-3 opacity-20">
                      <book.icon className="h-14 w-14" />
                    </div>
                    <book.icon className="h-8 w-8 relative" />
                    {isPlaying && (
                      <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-end gap-0.5 h-2.5" aria-hidden="true">
                        <span className="w-0.5 bg-white/90 rounded-full animate-eq-1" />
                        <span className="w-0.5 bg-white/90 rounded-full animate-eq-2" />
                        <span className="w-0.5 bg-white/90 rounded-full animate-eq-3" />
                        <span className="w-0.5 bg-white/90 rounded-full animate-eq-2" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60">
                            {book.category}
                          </span>
                          <span className="text-[10px] font-semibold text-neutral-400">{book.addedAgo}</span>
                        </div>
                        <h4 className="text-base font-black leading-snug text-neutral-900 dark:text-white">
                          {book.title}
                        </h4>
                        <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {book.description}
                        </p>
                      </div>
                      <button
                        onClick={() => toggleSavedAudio(book.id)}
                        title={saved ? 'Remove from My Shelf' : 'Save to My Shelf'}
                        className={`h-8 w-8 shrink-0 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          saved
                            ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                            : 'text-neutral-300 hover:text-neutral-500 hover:bg-neutral-100 dark:text-neutral-600 dark:hover:bg-neutral-800'
                        }`}
                      >
                        <Bookmark className={`h-4 w-4 ${saved ? 'fill-amber-400' : ''}`} />
                      </button>
                    </div>

                    {/* Narrator + meta */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                      <div className="flex items-center gap-2">
                        <DoctorAvatar
                          src={avatarFor(book.narrator.name)}
                          alt={book.narrator.name}
                          profession={book.narrator.profession}
                          className="h-7 w-7 rounded-full"
                          verified
                          badgeSize="sm"
                        />
                        <div>
                          <p className="text-[10px] font-bold text-neutral-800 dark:text-neutral-200 leading-tight">
                            {book.narrator.name}
                          </p>
                          <p className="text-[9px] font-mono text-neutral-400 leading-tight">
                            Narrator · {book.narrator.credentials}
                          </p>
                        </div>
                      </div>
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-neutral-400">
                        <Clock3 className="h-3 w-3" />
                        {fmtDuration(book.durationMin)}
                      </span>
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-neutral-400">
                        <ListMusic className="h-3 w-3" />
                        {book.chapters.length} chapters
                      </span>
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-neutral-400">
                        <Headphones className="h-3 w-3" />
                        {book.listens.toLocaleString()} listens
                      </span>
                    </div>

                    {/* Chapter pills */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {book.chapters.map((ch, i) => (
                        <button
                          key={i}
                          onClick={() => setPlayingId(book.id)}
                          className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700/80 text-[10px] font-semibold text-neutral-500 dark:text-neutral-400 hover:border-violet-300 dark:hover:border-violet-800 hover:text-violet-600 dark:hover:text-violet-400 transition-colors cursor-pointer text-left"
                        >
                          <span className="font-mono text-neutral-300 dark:text-neutral-600 mr-1">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          {ch}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Play controls */}
                  <div className="flex sm:flex-col items-center gap-2 shrink-0">
                    <button
                      onClick={() => setPlayingId(isPlaying ? null : book.id)}
                      className={`h-11 w-11 rounded-full flex items-center justify-center text-white shadow-md transition-all cursor-pointer active:scale-95 ${
                        isPlaying
                          ? 'bg-violet-600 hover:bg-violet-700 shadow-violet-500/30'
                          : 'bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'
                      }`}
                      title={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <Pause className="h-4.5 w-4.5 fill-current" /> : <Play className="h-4.5 w-4.5 fill-current ml-0.5" />}
                    </button>
                    <div className="flex items-center gap-1 px-1.5 h-6 rounded-md bg-neutral-100 dark:bg-neutral-800 text-[9px] font-bold text-neutral-500 dark:text-neutral-400">
                      <Gauge className="h-3 w-3" />
                      1.0×
                    </div>
                  </div>
                </div>

                {/* Mini progress bar while "playing" */}
                {isPlaying && (
                  <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/60 flex items-center gap-3">
                    <span className="text-[9px] font-mono font-bold text-violet-500 shrink-0">CH 01</span>
                    <div className="h-1 flex-1 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                      <div className="h-full w-1/5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" />
                    </div>
                    <span className="text-[9px] font-mono font-bold text-neutral-400 shrink-0">
                      4:12 / {fmtDuration(book.durationMin)}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ))}

      {/* Persistent Focus Cast mini player — stays up across library modes */}
      {player.current && <PodcastMiniPlayer player={player} />}
    </div>
  );
};

/** Sticky player bar for the currently streaming Focus Cast episode. */
const PodcastMiniPlayer: React.FC<{ player: PodcastPlayer }> = ({ player }) => {
  const ep = player.current!;
  const art = artworkFor(ep.seriesNo);
  const Icon = art.icon;
  const duration = player.duration || 0;

  return (
    <div className="sticky bottom-4 z-30 pt-2">
      <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white/95 dark:bg-[#14141e]/95 backdrop-blur-xl shadow-xl shadow-neutral-900/10 dark:shadow-black/50 p-3 space-y-2.5">
        <div className="flex items-center gap-3">
          {/* Artwork */}
          <div className={`relative h-11 w-11 shrink-0 rounded-2xl bg-gradient-to-br ${art.gradient} text-white flex items-center justify-center shadow-md overflow-hidden`}>
            <Icon className="h-5 w-5 relative" />
            {player.playing && (
              <span className="absolute bottom-1 left-1/2 -translate-x-1/2 flex items-end gap-0.5 h-1.5" aria-hidden="true">
                <span className="w-0.5 bg-white/90 rounded-full animate-eq-1" />
                <span className="w-0.5 bg-white/90 rounded-full animate-eq-2" />
                <span className="w-0.5 bg-white/90 rounded-full animate-eq-3" />
                <span className="w-0.5 bg-white/90 rounded-full animate-eq-2" />
              </span>
            )}
          </div>

          {/* Now playing */}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-neutral-900 dark:text-white truncate leading-tight">
              {ep.title}
            </p>
            <p className="text-[9px] font-mono font-bold text-neutral-400 truncate leading-tight mt-0.5">
              Focus Cast · {epCode(ep)} · {ep.series}
            </p>
          </div>

          {/* Transport */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => player.skip(-15)}
              className="h-8 w-8 rounded-xl flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              title="Back 15 seconds"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={() => (player.playing ? player.pause() : player.resume())}
              className="h-10 w-10 rounded-full bg-neutral-900 hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 text-white flex items-center justify-center shadow-md cursor-pointer active:scale-95 transition-transform"
              title={player.playing ? 'Pause' : 'Play'}
            >
              {player.loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : player.playing ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              onClick={() => player.skip(15)}
              className="h-8 w-8 rounded-xl flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              title="Forward 15 seconds"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          {/* Speed + close */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={player.cycleRate}
              className="flex items-center gap-1 px-2 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-[9px] font-black text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer"
              title="Playback speed"
            >
              <Gauge className="h-3 w-3" />
              {player.rate}×
            </button>
            <button
              onClick={player.stop}
              className="h-7 w-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              title="Stop and close player"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Seek bar */}
        <div className="flex items-center gap-2.5">
          <span className="text-[9px] font-mono font-bold text-neutral-400 shrink-0 w-9 text-right">
            {fmtClock(player.time)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={1}
            value={Math.min(player.time, duration || 1)}
            disabled={!duration}
            onChange={(e) => player.seek(Number(e.target.value))}
            className="flex-1 min-w-0 h-1 cursor-pointer accent-violet-600 disabled:cursor-default disabled:opacity-40"
            aria-label="Seek position"
          />
          <span className="text-[9px] font-mono font-bold text-neutral-400 shrink-0 w-9">
            {duration ? fmtClock(duration) : '--:--'}
          </span>
        </div>

        {player.failed && (
          <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
            Stream unavailable — check your connection, then pick the episode again.
          </p>
        )}
      </div>
    </div>
  );
};

export { LibraryView };
