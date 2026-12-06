import React from 'react';
import {
  Sparkles,
  Plus,
  Eye,
  Clock,
  Heart,
  Share2,
  Images,
  Stethoscope,
  BookOpen,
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
import { enterStyle, phase, easeOutCubic, adTiming, contentClock } from '../sceneKit';
import { useCollection } from '../../../../lib/db/useCollection';

/** DB collection shape — the same file the live app reads (FocusLinks-DBv2). */
interface StoriesFile {
  stories: unknown[];
}

/**
 * SPOT 04 — SPOTLIGHT (13.5s ad, see brag-output/brag-plan.md)
 * HOOK: "A perfect pearl dies in your camera roll." → story rail proof.
 * REAL DATA ONLY: the rail hydrates from stories/stories.json. At founding
 * stage the rail shows the honest "be the first" state — no mock cases,
 * no invented viewers. Authored once at 1280×720 — identical on every device.
 */
export const SpotlightScene: React.FC<{ t: number }> = ({ t: tG }) => {
  const DURATION = 13500;
  const CONTENT_DURATION = 10000;
  const { REVEAL_END, PUNCH_AT } = adTiming(DURATION);
  const t = contentClock(tG, REVEAL_END, PUNCH_AT, CONTENT_DURATION);

  const storiesState = useCollection<StoriesFile>('stories/stories.json');
  const stories = storiesState.data?.stories ?? [];
  const storyCount = stories.length;

  // spotlight panel lands at ~2.1s; emphasis pulse when the cursor reaches Post
  const panelP = easeOutCubic(phase(t, 2100, 2900));
  const pressP = easeOutCubic(phase(t, 1600, 1900));
  const findingIn = (i: number) => enterStyle(t, 4300 + i * 500, 4900 + i * 500, 8);

  const spotlightTypes = [
    { label: 'Clinical Pearl', icon: <Sparkles className="h-3.5 w-3.5 text-amber-500" />, note: 'One insight, stated tight' },
    { label: 'Case File', icon: <Stethoscope className="h-3.5 w-3.5 text-emerald-500" />, note: 'Workup → diagnosis → management' },
    { label: 'Photo Story', icon: <Images className="h-3.5 w-3.5 text-blue-500" />, note: 'Slit lamp, OCT, topography' },
    { label: 'Journal Take', icon: <BookOpen className="h-3.5 w-3.5 text-indigo-500" />, note: 'What the paper changes for Monday' },
  ];

  return (
    <DemoWindow
      url="focuslinks.app/feed"
      accent="fuchsia"
      t={tG}
      screen={
        <>
          <AppHeaderBar breadcrumb="Feed" />

          <div className="flex-1 min-h-0 relative px-5 pt-3 pb-3">
            {/* Clinical Stories & Highlights — real section recipe */}
            <div
              className="rounded-2xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 backdrop-blur-xl p-3.5 shadow-sm h-full flex flex-col"
              style={enterStyle(t, 100, 600)}
            >
              <div className="flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-amber-500/20 shrink-0">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[13px] font-bold tracking-tight text-neutral-900 dark:text-neutral-100 truncate">
                        Clinical Stories &amp; Highlights
                      </h3>
                      <span className="flex items-center gap-1 text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded-full border border-amber-200/60 dark:border-amber-900/50">
                        <span className="h-1 w-1 rounded-full bg-amber-500 animate-pulse" />
                        24h Rounds
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                      High-yield cases &amp; protocols from verified professionals
                    </p>
                  </div>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 text-white text-[10px] font-bold shadow-sm">
                  <Plus className="h-3 w-3 stroke-[2.5]" /> Post
                </span>
              </div>

              {/* rail: + Post dashed card + honest founding tiles */}
              <div className="flex items-stretch gap-2.5 mt-3 flex-1 min-h-0 overflow-hidden">
                <div
                  className="flex flex-col items-center justify-center text-center px-3 w-36 rounded-xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-[#1f1f23]/60 shrink-0"
                  style={{
                    ...enterStyle(t, 500, 1000),
                    boxShadow: t >= 1600 ? '0 0 0 5px rgba(59,130,246,0.15)' : undefined,
                    transform: `${enterStyle(t, 500, 1000).transform} scale(${1 - pressP * 0.04})`,
                  }}
                >
                  <div className="relative mb-1.5">
                    <span className="h-11 w-11 rounded-full bg-blue-600 text-white text-base font-black flex items-center justify-center ring-2 ring-blue-500/30">
                      FL
                    </span>
                    <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-blue-600 text-white p-0.5 shadow-sm">
                      <Plus className="h-2.5 w-2.5" />
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-neutral-900 dark:text-neutral-100">+ Post</span>
                  <span className="text-[9px] text-neutral-500 dark:text-neutral-400 leading-tight mt-0.5">
                    Pearl, photo, article, poll or case
                  </span>
                </div>

                {/* honest founding tiles — real product taxonomy, zero invented cases */}
                {spotlightTypes.map((s, i) => (
                  <div
                    key={s.label}
                    className="relative flex-1 rounded-xl overflow-hidden bg-gradient-to-br from-neutral-900 via-neutral-950 to-fuchsia-950/60 text-white shrink-0 shadow-sm flex flex-col justify-between p-2.5 text-left border border-white/10"
                    style={enterStyle(t, 700 + i * 150, 1200 + i * 150)}
                  >
                    <div className="absolute top-0 right-0 -mt-8 -mr-8 w-24 h-24 rounded-full bg-fuchsia-500/10 blur-2xl pointer-events-none" />
                    <span className="relative z-10 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-fuchsia-600/80 text-white w-fit">
                      24h
                    </span>
                    <div className="relative z-10">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                        {s.icon} {s.label}
                      </span>
                      <p className="text-[9.5px] text-neutral-300 leading-snug mt-0.5">{s.note}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* founding panel — the honest mechanics, no invented viewers */}
              <div
                className="mt-3 rounded-xl border border-neutral-200/60 dark:border-neutral-800 bg-neutral-50 dark:bg-[#18181c] p-2.5"
                style={{ opacity: panelP }}
              >
                <div className="flex items-start gap-2.5">
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-amber-500 via-rose-500 to-indigo-600 flex items-center justify-center text-white shrink-0">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-[11.5px] font-bold text-neutral-900 dark:text-white leading-snug">
                      The first pearl sets the tone — it lives 24 hours, then it's gone
                    </h4>
                    <div className="flex items-center gap-3 mt-1 text-[9.5px] font-semibold text-neutral-500 dark:text-neutral-400">
                      <span className="flex items-center gap-1">
                        <Eye className="h-3 w-3 text-blue-500" /> seen by your connected peers
                      </span>
                      <span className="flex items-center gap-1">
                        <Heart className="h-3 w-3 text-rose-500" /> applauded in real time
                      </span>
                      <span className="flex items-center gap-1">
                        <Share2 className="h-3 w-3 text-indigo-500" /> shareable while live
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold text-fuchsia-600 dark:text-fuchsia-400 self-center">
                    {storyCount} live now
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {[
                    'Open the case file — full workup inside',
                    'Applauds from the peers who watched it live',
                  ].map((f, i) => (
                    <div
                      key={f}
                      className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white dark:bg-[#121216] border border-neutral-200/70 dark:border-neutral-800"
                      style={findingIn(i)}
                    >
                      <span className="h-1 w-1 rounded-full bg-fuchsia-500 shrink-0" />
                      <span className="text-[9.5px] font-semibold text-neutral-600 dark:text-neutral-300 truncate">{f}</span>
                    </div>
                  ))}
                </div>
              </div>

              <TapCursor
                moves={[
                  { start: 1000, end: 2500, x: 9, y: 45, clickAt: 1600 },
                ]}
              />
            </div>
          </div>

          <SceneCaption
            t={tG}
            beats={[
              [0, 2500, 'A perfect pearl dies in your camera roll.'],
              [2500, 4600, 'Spotlight — stories for your connected network'],
              [4600, 7400, 'Pearls, case files, photo stories, journal takes'],
              [7400, 9300, 'Seen by your peers. Applauded in real time.'],
              [9300, 11300, 'Live for 24 hours. Then it is gone.'],
              [11300, 13500, 'FocusLinks Spotlight — share it before it expires.'],
            ]}
          />
        </>
      }
    >
      <AdHook
        t={tG}
        revealAt={2400}
        eyebrow="24 hours"
        line="A perfect pearl dies in your camera roll."
        accent="fuchsia"
        spotNo="04"
      />
      <KineticBeat
        t={tG}
        start={8700}
        end={PUNCH_AT - 200}
        line="Live for 24 hours. Watched forever in your network."
        accent="fuchsia"
      />
      <AdPunchline
        t={tG}
        start={PUNCH_AT}
        feature="Spotlight"
        tagline="Share it before it expires."
        cta="Open Spotlight"
        accent="fuchsia"
      />
    </DemoWindow>
  );
};
