import React, { useEffect, useState } from 'react';
import {
  GraduationCap,
  BookOpen,
  Radio,
  FlaskConical,
  FolderOpen,
  ArrowRight,
  CalendarDays,
  PlayCircle,
  Headphones,
  FileText,
  Sparkles,
  Globe2,
  Mic
} from 'lucide-react';
import { DoctorAvatar } from '../common/DoctorAvatar';
import { ECOSYSTEM_STATS } from '../../data/ecosystem';
import {
  useAcademyCourses,
  useWebinars,
  useLabPrograms,
  useLibraryNotes,
  useLibraryAudiobooks,
  useCommunityResources,
  useCommunityStats,
  useMemberAvatarMap,
  DbSkeleton,
  DbErrorNote,
} from './communityDb';
import type { CommunitySection } from './communityData';
import { artworkFor, epCode, getCatalog, type FocusCastEpisode } from './focuscast';

interface CommunityHomeProps {
  onNavigate: (section: CommunitySection) => void;
}

const SECTION_TILES: {
  id: Exclude<CommunitySection, 'home'>;
  label: string;
  blurb: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
}[] = [
  {
    id: 'academy',
    label: 'Academy',
    blurb: 'Peer-taught courses with real CE credit — from scleral fits to precepting.',
    icon: GraduationCap,
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500'
  },
  {
    id: 'library',
    label: 'Library',
    blurb: 'The Focus Cast podcast, study notes, wall charts and member audiobooks.',
    icon: BookOpen,
    gradient: 'from-violet-500 via-purple-500 to-fuchsia-500'
  },
  {
    id: 'webinars',
    label: 'Webinars',
    blurb: 'Live grand rounds, evidence reviews and career panels with Q&A.',
    icon: Radio,
    gradient: 'from-rose-500 via-red-400 to-orange-400'
  },
  {
    id: 'labs',
    label: 'Labs',
    blurb: 'Beta products, validation studies and pilots run by community members.',
    icon: FlaskConical,
    gradient: 'from-amber-500 via-orange-500 to-rose-400'
  },
  {
    id: 'resources',
    label: 'Resources',
    blurb: 'The shared drawer: consent packs, checklists, handouts and templates.',
    icon: FolderOpen,
    gradient: 'from-cyan-500 via-sky-500 to-blue-500'
  }
];

const CommunityHome: React.FC<CommunityHomeProps> = ({ onNavigate }) => {
  const { courses, loading: coursesLoading, error: coursesError } = useAcademyCourses();
  const { webinars, loading: webinarsLoading, error: webinarsError } = useWebinars();
  const { labs, loading: labsLoading, error: labsError } = useLabPrograms();
  const { notes, loading: notesLoading, error: notesError } = useLibraryNotes();
  const { audiobooks, loading: audioLoading, error: audioError } = useLibraryAudiobooks();
  const { resources, loading: resLoading, error: resError } = useCommunityResources();
  const { stats, loading: statsLoading, error: statsError } = useCommunityStats();
  const { avatarFor } = useMemberAvatarMap();

  // Null-safe: fall back to a calm empty state when nothing is scheduled.
  const nextWebinar = webinars.find((w) => w.status === 'upcoming') ?? null;
  const inProgress = courses.filter((c) => (c.myProgress ?? 0) > 0);
  const freshNotes = notes.slice(0, 2);
  const freshAudio = audiobooks.slice(0, 1);
  const [latestEpisode, setLatestEpisode] = useState<FocusCastEpisode | null>(null);

  const tileCounts: Record<Exclude<CommunitySection, 'home'>, string> = {
    academy: `${courses.length} courses`,
    library: '300+ items',
    webinars: `${webinars.filter((w) => w.status === 'upcoming').length} upcoming`,
    labs: `${labs.length} programs`,
    resources: `${resources.length} downloads`
  };

  /* Real Focus Cast catalog — surface the opening episode as the latest listen */
  useEffect(() => {
    getCatalog()
      .then((cat) => setLatestEpisode(cat.episodes[0] ?? null))
      .catch(() => undefined);
  }, []);

  const dbLoading =
    coursesLoading || webinarsLoading || labsLoading || notesLoading || audioLoading || resLoading || statsLoading;
  const dbError =
    coursesError ?? webinarsError ?? labsError ?? notesError ?? audioError ?? resError ?? statsError ?? null;

  if (dbLoading) {
    return <DbSkeleton rows={5} />;
  }
  if (dbError) {
    return <DbErrorNote error={dbError} />;
  }

  return (
    <div className="space-y-6">
      {/* Hero band */}
      <div className="relative overflow-hidden rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e]">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div className="absolute -top-24 -right-16 h-64 w-64 rounded-full bg-gradient-to-tr from-indigo-500/15 via-violet-500/15 to-fuchsia-500/10 blur-2xl" />
          <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-gradient-to-tr from-sky-500/15 via-blue-500/10 to-cyan-400/10 blur-2xl" />
        </div>
        <div className="relative p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative h-9 w-9 rounded-2xl bg-gradient-to-tr from-indigo-600 via-violet-600 to-fuchsia-500 text-white flex items-center justify-center shadow-md shadow-violet-500/20">
              <Globe2 className="h-4.5 w-4.5" />
            </div>
            <span className="px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60">
              The Community Wing
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-neutral-900 dark:text-white max-w-2xl leading-tight">
            Everything the eye care community builds together,{' '}
            <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 bg-clip-text text-transparent">
              in one place
            </span>
          </h1>
          <p className="mt-2.5 text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-2xl">
            Step away from the clinical feed — this wing is where FocusLinks members teach, publish, listen and
            build. Academy courses, the notes &amp; audiobooks library, live webinars, Labs products and the
            community's shared resources all live here, curated by verified professionals across all twelve roles.
          </p>

          {/* Stats strip */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {stats.map((s) => (
              <div
                key={s.label}
                className="rounded-2xl bg-neutral-50 dark:bg-[#0c0c11] border border-neutral-200/60 dark:border-neutral-800 px-3.5 py-3"
              >
                <p className="text-lg font-black text-neutral-900 dark:text-white leading-none">{s.value}</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-neutral-400">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section tiles */}
      <div>
        <h2 className="px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
          Inside the community
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {SECTION_TILES.map((tile) => (
            <button
              key={tile.id}
              onClick={() => onNavigate(tile.id)}
              className="group text-left rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-4 hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-lg hover:shadow-neutral-900/5 dark:hover:shadow-black/30 hover:-translate-y-0.5 transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`h-10 w-10 rounded-2xl bg-gradient-to-tr ${tile.gradient} text-white flex items-center justify-center shadow-sm`}>
                  <tile.icon className="h-4.5 w-4.5" />
                </div>
                <ArrowRight className="h-4 w-4 text-neutral-300 dark:text-neutral-600 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
              </div>
              <p className="text-sm font-black text-neutral-900 dark:text-white">{tile.label}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                {tile.blurb}
              </p>
              <p className="mt-2.5 text-[9px] font-black uppercase tracking-wider text-neutral-400">
                {tileCounts[tile.id]}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Happening next */}
        <div className="lg:col-span-3 space-y-6">
          {/* Next webinar spotlight */}
          <div>
            <h2 className="px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
              Happening next
            </h2>
            <div className="rounded-3xl border border-rose-200/70 dark:border-rose-900/50 bg-white dark:bg-[#14141e] p-5 relative overflow-hidden">
              <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
                <div className="absolute -top-16 -right-10 h-44 w-44 rounded-full bg-rose-500/10 blur-2xl" />
              </div>
              {nextWebinar ? (
              <div className="relative">
                <div className="flex items-center gap-2 mb-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-500">
                    Upcoming webinar
                  </span>
                  <span className="text-[10px] font-semibold text-neutral-400 flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" />
                    {nextWebinar.schedule}
                  </span>
                </div>
                <h3 className="text-lg font-black leading-snug text-neutral-900 dark:text-white max-w-lg">
                  {nextWebinar.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400 max-w-xl">
                  {nextWebinar.description}
                </p>
                <div className="mt-3.5 flex items-center gap-2 flex-wrap">
                  {nextWebinar.speakers.map((sp) => (
                    <div key={sp.name} className="flex items-center gap-1.5">
                      <DoctorAvatar
                        src={avatarFor(sp.name)}
                        alt={sp.name}
                        profession={sp.profession}
                        className="h-7 w-7 rounded-full"
                        verified
                        badgeSize="sm"
                      />
                      <p className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300">
                        {sp.name}
                        <span className="ml-1 font-mono text-[9px] text-neutral-400">{sp.credentials}</span>
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2.5">
                  <button
                    onClick={() => onNavigate('webinars')}
                    className="py-2 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-500/20 transition-colors cursor-pointer active:scale-98"
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    Register free
                  </button>
                  <button
                    onClick={() => onNavigate('webinars')}
                    className="py-2 px-4 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                  >
                    All webinars
                  </button>
                </div>
              </div>
              ) : (
                <div className="relative">
                  <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                    Webinar schedule
                  </span>
                  <h3 className="mt-2 text-base font-black text-neutral-900 dark:text-white">
                    No live webinars scheduled right now
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400 max-w-xl">
                    The next grand rounds and evidence reviews are being scheduled — browse the archive of
                    past recordings with CE credit in the meantime.
                  </p>
                  <div className="mt-4 flex items-center gap-2.5">
                    <button
                      onClick={() => onNavigate('webinars')}
                      className="py-2 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-500/20 transition-colors cursor-pointer active:scale-98"
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      Open the archive
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Continue learning */}
          <div>
            <div className="px-1 flex items-center justify-between mb-2">
              <h2 className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                Continue learning
              </h2>
              <button
                onClick={() => onNavigate('academy')}
                className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                All courses
              </button>
            </div>
            <div className="space-y-2.5">
              {inProgress.map((course) => (
                <button
                  key={course.id}
                  onClick={() => onNavigate('academy')}
                  className="w-full text-left rounded-2xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-4 flex items-center gap-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors cursor-pointer group"
                >
                  <div className={`h-11 w-11 shrink-0 rounded-xl bg-gradient-to-tr ${course.gradient} text-white flex items-center justify-center shadow-sm`}>
                    <course.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-neutral-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {course.title}
                    </p>
                    <p className="text-[10px] text-neutral-400 truncate">
                      {course.instructor.name} · {course.duration} · {course.ceCredits} CE
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 max-w-40 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${course.gradient}`}
                          style={{ width: `${course.myProgress}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-neutral-400">{course.myProgress}%</span>
                    </div>
                  </div>
                  <PlayCircle className="h-5 w-5 text-neutral-300 dark:text-neutral-600 group-hover:text-blue-500 shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Fresh in the library */}
        <div className="lg:col-span-2">
          <div className="px-1 flex items-center justify-between mb-2">
            <h2 className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Fresh in the Library
            </h2>
            <button
              onClick={() => onNavigate('library')}
              className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Open library
            </button>
          </div>
          <div className="rounded-3xl border border-violet-200/60 dark:border-violet-900/50 bg-white dark:bg-[#14141e] p-3.5 space-y-2.5">
            {freshNotes.map((note) => (
              <button
                key={note.id}
                onClick={() => onNavigate('library')}
                className="w-full text-left rounded-2xl bg-neutral-50 dark:bg-[#0c0c11] border border-neutral-200/60 dark:border-neutral-800 p-3.5 hover:border-violet-300 dark:hover:border-violet-800 transition-colors cursor-pointer group"
              >
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 shrink-0 rounded-xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-neutral-900 dark:text-white leading-snug group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                      {note.title}
                    </p>
                    <p className="mt-0.5 text-[10px] text-neutral-400">
                      Note · {note.author.name} · {note.pages} pp
                    </p>
                  </div>
                </div>
              </button>
            ))}
            {freshAudio.map((book) => (
              <button
                key={book.id}
                onClick={() => onNavigate('library')}
                className="w-full text-left rounded-2xl bg-neutral-50 dark:bg-[#0c0c11] border border-neutral-200/60 dark:border-neutral-800 p-3.5 hover:border-violet-300 dark:hover:border-violet-800 transition-colors cursor-pointer group"
              >
                <div className="flex items-start gap-3">
                  <div className={`h-9 w-9 shrink-0 rounded-xl bg-gradient-to-tr ${book.gradient} text-white flex items-center justify-center`}>
                    <Headphones className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-neutral-900 dark:text-white leading-snug group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                      {book.title}
                    </p>
                    <p className="mt-0.5 text-[10px] text-neutral-400">
                      Audiobook · {book.narrator.name} · {Math.floor(book.durationMin / 60) > 0 ? `${Math.floor(book.durationMin / 60)}h ${book.durationMin % 60}m` : `${book.durationMin}m`}
                    </p>
                  </div>
                </div>
              </button>
            ))}
            {latestEpisode && (
              <button
                onClick={() => onNavigate('library')}
                className="w-full text-left rounded-2xl bg-neutral-50 dark:bg-[#0c0c11] border border-neutral-200/60 dark:border-neutral-800 p-3.5 hover:border-violet-300 dark:hover:border-violet-800 transition-colors cursor-pointer group"
              >
                <div className="flex items-start gap-3">
                  <div className={`h-9 w-9 shrink-0 rounded-xl bg-gradient-to-tr ${artworkFor(latestEpisode.seriesNo).gradient} text-white flex items-center justify-center`}>
                    <Mic className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-neutral-900 dark:text-white leading-snug group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                      {latestEpisode.title}
                    </p>
                    <p className="mt-0.5 text-[10px] text-neutral-400">
                      Focus Cast · {epCode(latestEpisode)} · {Math.round(latestEpisode.durationMin)}m · 300 episodes live
                    </p>
                  </div>
                </div>
              </button>
            )}
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-neutral-400 px-1 pt-0.5">
              <Sparkles className="h-3 w-3 text-violet-400" />
              Saved items sync to My Shelf across devices
            </p>
          </div>
        </div>
      </div>

      {/* Community pulse */}
      <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-neutral-900 dark:text-white">The community behind it</h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              Content here is authored, reviewed and maintained by the same verified network you meet in the feed.
            </p>
          </div>
          <div className="flex gap-5 sm:gap-7">
            {ECOSYSTEM_STATS.map((s) => (
              <div key={s.label}>
                <p className="text-base sm:text-lg font-black text-neutral-900 dark:text-white leading-none">{s.value}</p>
                <p className="mt-1 text-[9px] font-bold uppercase tracking-wide text-neutral-400 max-w-28">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export { CommunityHome };
