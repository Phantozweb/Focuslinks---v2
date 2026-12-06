import React from 'react';
import {
  Compass,
  UserCheck,
  Bookmark,
  Plus,
  Sparkles,
  Images,
  BookOpen,
  BarChart2,
  Stethoscope,
  Heart,
  MessageSquare,
  Repeat2,
  ArrowRight,
} from 'lucide-react';
import {
  DemoWindow,
  AppHeaderBar,
  SceneCaption,
  TapCursor,
  AdHook,
  KineticBeat,
  AdPunchline,
} from './chrome';
import { enterStyle, phase, easeOutCubic, easeOutBack, adTiming, contentClock } from '../sceneKit';
import { useCollection } from '../../../../lib/db/useCollection';

/** DB collection shape — the same file the live app reads (FocusLinks-DBv2). */
interface PostsIndexFile {
  all?: unknown[];
  byAuthor?: Record<string, unknown[]>;
}

/**
 * SPOT 06 — FEED (13.5s ad, see brag-output/brag-plan.md)
 * HOOK: "Built from your connections. Nothing else." → stream selector →
 * composer → honest founding feed. REAL DATA ONLY: the feed hydrates from
 * posts/index.json — no mock posts, polls or invented colleagues.
 * Authored once at 1280×720 — identical composition on every device.
 */
export const FeedScene: React.FC<{ t: number }> = ({ t: tG }) => {
  const DURATION = 13500;
  const CONTENT_DURATION = 10000;
  const { REVEAL_END, PUNCH_AT } = adTiming(DURATION);
  const t = contentClock(tG, REVEAL_END, PUNCH_AT, CONTENT_DURATION);

  const postsState = useCollection<PostsIndexFile>('posts/index.json');
  const postCount = postsState.data?.all?.length ?? 0;

  const following = t >= 1100;
  const vaultP = easeOutBack(phase(t, 8300, 8700));
  const vaulted = t >= 8300;

  const streams = [
    { id: 'for-you', label: 'For You', icon: <Compass className="h-3 w-3 text-blue-500" /> },
    { id: 'following', label: 'Following Colleagues', icon: <UserCheck className="h-3 w-3 text-indigo-500" /> },
    { id: 'vault', label: 'Vault', icon: <Bookmark className="h-3 w-3 text-amber-500 fill-current" /> },
  ];

  const pills = [
    { label: 'Pearl', icon: <Sparkles className="h-3 w-3 text-amber-500" /> },
    { label: 'Photo', icon: <Images className="h-3 w-3 text-blue-500" /> },
    { label: 'Article', icon: <BookOpen className="h-3 w-3 text-indigo-500" /> },
    { label: 'Poll', icon: <BarChart2 className="h-3 w-3 text-purple-500" /> },
    { label: 'Case File', icon: <Stethoscope className="h-3 w-3 text-emerald-500" /> },
  ];

  return (
    <DemoWindow
      url="focuslinks.app/feed"
      accent="sky"
      t={tG}
      screen={
        <>
          <AppHeaderBar breadcrumb="Feed" />

          <div className="flex-1 min-h-0 relative px-5 pt-3 pb-3">
            <div className="flex flex-col h-full space-y-2">
              {/* stream selector — real segmented control */}
              <div
                className="flex items-center justify-between gap-3 bg-white/90 dark:bg-[#141420]/90 border border-neutral-200/70 dark:border-white/10 rounded-xl px-2 py-1.5 shadow-sm h-[46px] shrink-0"
                style={enterStyle(t, 100, 500)}
              >
                <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800/80 p-0.5 rounded-lg overflow-hidden">
                  {streams.map((s) => {
                    const active = s.id === 'following' ? following : !following && s.id === 'for-you';
                    return (
                      <span
                        key={s.id}
                        className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold whitespace-nowrap flex items-center gap-1.5 ${
                          active
                            ? 'bg-white dark:bg-[#202024] text-neutral-900 dark:text-white shadow-sm'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {s.icon}
                        {s.label}
                      </span>
                    );
                  })}
                </div>
                <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[10px] font-bold">
                  <Plus className="h-3 w-3" /> Post to Feed
                </span>
              </div>

              {/* composer — real recipe with 5 post types */}
              <div
                className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 backdrop-blur-xl px-2.5 py-2 shadow-sm shrink-0"
                style={enterStyle(t, 600, 1100)}
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-8 w-8 rounded-full bg-blue-600 text-white text-[11px] font-black flex items-center justify-center ring-2 ring-blue-500/20 shrink-0">
                    FL
                  </span>
                  <div className="flex-1 rounded-full border border-neutral-200 dark:border-neutral-700/80 bg-neutral-50 dark:bg-[#1f1f23] px-3.5 py-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-400 truncate">
                    Share a clinical pearl, photo, article, poll, or case file...
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-1.5 mt-1.5 pt-1.5 border-t border-neutral-100 dark:border-neutral-800/60">
                  {pills.map((p) => (
                    <span
                      key={p.label}
                      className="flex items-center justify-center gap-1.5 py-1 rounded-lg text-[10px] font-bold text-neutral-700 dark:text-neutral-300"
                    >
                      {p.icon}
                      {p.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* 2-column wall — honest founding feed, no invented colleagues */}
              <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0 overflow-hidden">
                {/* col 1 — the feed state, told straight */}
                <div
                  className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 backdrop-blur-xl shadow-sm p-3 flex flex-col"
                  style={enterStyle(t, 2400, 3000)}
                >
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3 text-sky-500 shrink-0" />
                    <span className="text-[9px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      Your feed, built from your connections
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-relaxed mt-1.5">
                    The first post from your circle lands here — cases and wins from{' '}
                    <b className="text-neutral-900 dark:text-white">the people you chose</b>, nothing else.
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {['Only verified eye care professionals', 'No algorithm games — chronological', 'Vault any post for keeps'].map(
                      (line) => (
                        <div
                          key={line}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-neutral-50 dark:bg-[#121216] border border-neutral-200/70 dark:border-neutral-800"
                        >
                          <span className="h-1 w-1 rounded-full bg-sky-500 shrink-0" />
                          <span className="text-[9.5px] font-semibold text-neutral-600 dark:text-neutral-300 truncate">{line}</span>
                        </div>
                      ),
                    )}
                  </div>
                  <div className="mt-auto pt-2 flex items-center justify-between border-t border-neutral-100 dark:border-neutral-800/60">
                    <span className="text-[9px] font-semibold text-neutral-400">
                      {postCount} post{postCount === 1 ? '' : 's'} in the network
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold flex items-center gap-1">
                      Be the first <ArrowRight className="h-2.5 w-2.5" />
                    </span>
                  </div>
                </div>

                {/* col 2 — vault explainer with the real vault interaction */}
                <div
                  className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 backdrop-blur-xl shadow-sm p-3 flex flex-col"
                  style={enterStyle(t, 2900, 3500)}
                >
                  <div className="flex items-center justify-between gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <Bookmark className={`h-3.5 w-3.5 text-amber-500 ${vaulted ? 'fill-current' : ''}`} />
                      <span className="text-[9px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Your Vault
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[8.5px] font-bold shadow-sm flex items-center gap-1 transition-colors ${
                        vaulted ? 'bg-amber-500 text-white' : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                      }`}
                      style={vaulted ? { transform: `scale(${1 + vaultP * 0.1})` } : undefined}
                    >
                      <Bookmark className={`h-2.5 w-2.5 ${vaulted ? 'fill-current' : ''}`} />
                      {vaulted ? 'In Vault' : 'Private by default'}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-relaxed mt-1.5">
                    Every pearl, image and case file you save goes to your private Vault —{' '}
                    <b className="text-neutral-900 dark:text-white">revisit it forever</b>, long after a 24h spotlight
                    expires.
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {[
                      { icon: <Heart className="h-3 w-3 text-rose-500" />, label: 'Like & applaud' },
                      { icon: <MessageSquare className="h-3 w-3 text-blue-500" />, label: 'Peer discussion' },
                      { icon: <Repeat2 className="h-3 w-3 text-indigo-500" />, label: 'Share to circles' },
                      { icon: <Bookmark className="h-3 w-3 text-amber-500" />, label: 'Vault for keeps' },
                    ].map((a) => (
                      <div
                        key={a.label}
                        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-[#121216] border border-neutral-200/70 dark:border-neutral-800"
                      >
                        {a.icon}
                        <span className="text-[9.5px] font-semibold text-neutral-600 dark:text-neutral-300 truncate">{a.label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-auto pt-2 border-t border-neutral-100 dark:border-neutral-800/60">
                    <span className="text-[9px] font-semibold text-neutral-400 leading-snug block">
                      Feeds your circle talks shop in — pearl by pearl, case by case.
                    </span>
                  </div>
                </div>
              </div>

              <TapCursor
                moves={[
                  { start: 500, end: 2000, x: 34, y: 6, clickAt: 1100 },
                  { start: 4300, end: 5900, x: 74, y: 68, clickAt: 5000 },
                ]}
              />
            </div>
          </div>

          <SceneCaption
            t={tG}
            beats={[
              [0, 2500, 'Built from your connections. Nothing else.'],
              [2500, 4600, 'Feed — For You, Following, or your Vault'],
              [4600, 7300, 'The first post from your circle lands here'],
              [7300, 9300, 'Like it. Vault it. Talk shop.'],
              [9300, 11300, 'Verified peers only — chronological, always'],
              [11300, 13500, 'FocusLinks Feed — where your circle talks shop.'],
            ]}
          />
        </>
      }
    >
      <AdHook
        t={tG}
        revealAt={2400}
        eyebrow="Your timeline"
        line="Built from your connections. Nothing else."
        accent="sky"
        spotNo="06"
      />
      <KineticBeat
        t={tG}
        start={8700}
        end={PUNCH_AT - 200}
        line="Your people. Your pace. Only eye care."
        accent="sky"
      />
      <AdPunchline
        t={tG}
        start={PUNCH_AT}
        feature="Feed"
        tagline="Where your circle talks shop."
        cta="Open Feed"
        accent="sky"
      />
    </DemoWindow>
  );
};
