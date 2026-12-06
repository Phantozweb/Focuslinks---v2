import React from 'react';
import { Camera, Heart, Plus, Upload } from 'lucide-react';
import { DemoWindow, AppHeaderBar, SceneCaption, TapCursor, AdHook, KineticBeat, AdPunchline } from './chrome';
import { enterStyle, phase, easeOutCubic, adTiming, contentClock } from '../sceneKit';
import { useCollection } from '../../../../lib/db/useCollection';

/** DB collection shape — the same file the live app reads (FocusLinks-DBv2). */
interface PostsFile {
  posts: unknown[];
}

/**
 * SPOT 05 — EXPLORE (14s ad, see brag-output/brag-plan.md)
 * HOOK: "Everything the community knows. One wall." → gallery proof.
 * REAL DATA ONLY: the wall hydrates from posts/items.json. At founding
 * stage it shows the honest modality taxonomy as dashed tiles — no fake
 * cases, likes or authors. Authored once at 1280×720 — identical on every device.
 */
export const ExploreScene: React.FC<{ t: number }> = ({ t: tG }) => {
  const DURATION = 14000;
  const CONTENT_DURATION = 10500;
  const { REVEAL_END, PUNCH_AT } = adTiming(DURATION);
  const t = contentClock(tG, REVEAL_END, PUNCH_AT, CONTENT_DURATION);

  const postsState = useCollection<PostsFile>('posts/items.json');
  const posts = postsState.data?.posts ?? [];
  const postCount = posts.length;

  // modality taxonomy — the real filters the wall will fill with
  const modalities = [
    { label: 'Slit Lamp', accent: 'from-blue-600/40 to-blue-900/60' },
    { label: 'AS-OCT / Retina', accent: 'from-indigo-600/40 to-indigo-900/60' },
    { label: 'Fluorescein', accent: 'from-sky-600/40 to-sky-900/60' },
    { label: 'Topography', accent: 'from-violet-600/40 to-violet-900/60' },
    { label: 'Meibography', accent: 'from-rose-600/40 to-rose-900/60' },
    { label: 'Confocal', accent: 'from-emerald-600/40 to-emerald-900/60' },
    { label: 'Biometry', accent: 'from-amber-600/40 to-amber-900/60' },
    { label: 'External Photo', accent: 'from-fuchsia-600/40 to-fuchsia-900/60' },
  ];

  const tabs = ['All Visuals', 'Slit Lamp', 'AS-OCT / Retina', 'Fluorescein', 'Topography'];

  // the founding CTA tile is the interaction target at ~5.2-6.4s
  const hoverP = easeOutCubic(phase(t, 5200, 5800));

  return (
    <DemoWindow
      url="focuslinks.app/explore"
      accent="amber"
      t={tG}
      screen={
        <>
          <AppHeaderBar breadcrumb="Explore" />

          <div className="flex-1 min-h-0 relative px-5 pt-3 pb-3">
            <div className="flex flex-col h-full space-y-2">
              {/* header — real gallery header recipe */}
              <div
                className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#18181b] px-3 h-[48px] shrink-0 border border-neutral-200 dark:border-neutral-800 shadow-sm"
                style={enterStyle(t, 100, 600)}
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <Camera className="h-4 w-4 text-rose-500 shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[12.5px] font-bold text-neutral-900 dark:text-neutral-100 truncate leading-tight">
                      Ophthalmic Diagnostic &amp; Clinical Imagery
                    </span>
                    <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 truncate leading-tight">
                      Slit-lamp photography, topography maps, fluorescein &amp; OCT
                    </span>
                  </div>
                </div>
                <span className="shrink-0 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-500 to-indigo-600 text-white px-3 py-1.5 text-[10px] font-semibold shadow-sm">
                  <Camera className="h-3 w-3" /> Upload Clinical Visual
                </span>
              </div>

              {/* filter tabs — real labels */}
              <div className="flex items-center gap-1.5 h-[30px] shrink-0 overflow-hidden">
                {tabs.map((c, i) => (
                  <span
                    key={c}
                    className={`px-3 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                      i === 0
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-sm'
                        : 'bg-white dark:bg-[#18181b] text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800'
                    }`}
                    style={enterStyle(t, 800 + i * 100, 1300 + i * 100, 8)}
                  >
                    {c}
                  </span>
                ))}
                <span className="ml-auto text-[9.5px] font-bold text-neutral-400 shrink-0">
                  {postCount} clinical visual{postCount === 1 ? '' : 's'} · founding wall
                </span>
              </div>

              {/* visual wall — modality taxonomy as honest founding tiles, 4 × 2 */}
              <div className="grid grid-cols-4 grid-rows-2 gap-2.5 flex-1 min-h-0">
                {modalities.map((m, i) => {
                  const isTarget = i === 1;
                  return (
                    <div
                      key={m.label}
                      className={`relative overflow-hidden rounded-xl border bg-gradient-to-br ${m.accent} ${
                        isTarget && hoverP > 0.5
                          ? 'border-white/40 shadow-lg shadow-indigo-500/20'
                          : 'border-white/10'
                      }`}
                      style={enterStyle(t, 2200 + i * 160, 2900 + i * 160)}
                    >
                      {/* dashed founding frame — no invented imagery */}
                      <div className="absolute inset-1.5 rounded-lg border border-dashed border-white/25" />
                      <div className="absolute top-2.5 left-2.5 bg-black/45 backdrop-blur-md px-2 py-0.5 rounded-full text-[8px] font-bold text-white uppercase tracking-wider border border-white/20">
                        {m.label}
                      </div>
                      {/* founding stamp instead of fake like counts */}
                      <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 bg-black/50 backdrop-blur-md px-1.5 py-0.5 rounded-full text-[8.5px] font-bold text-white border border-white/10">
                        <Heart className="h-2.5 w-2.5 text-white/70" />
                        awaiting first upload
                      </div>
                      {/* hover overlay — what the wall becomes */}
                      <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col justify-end text-white p-2.5"
                        style={{ opacity: isTarget ? hoverP : 0 }}
                      >
                        <span className="text-[9px] font-semibold truncate text-white/80">{m.label} channel</span>
                        <h4 className="text-[10px] font-bold leading-tight mt-0.5">
                          The first {m.label.toLowerCase()} upload anchors this tile
                        </h4>
                        <div className="flex items-center gap-1.5 mt-1 pt-1 border-t border-white/20 text-[9px] font-semibold">
                          <Plus className="h-2.5 w-2.5" /> real cases, real credit
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* founding strip — the honest upload pitch */}
              <div
                className="flex items-center gap-3 px-3 py-2 rounded-xl bg-white dark:bg-[#121216] border border-dashed border-amber-300 dark:border-neutral-700 shadow-sm h-[44px] shrink-0"
                style={enterStyle(t, 7400, 8100)}
              >
                <span className="h-8 w-8 rounded-lg bg-gradient-to-r from-rose-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Upload className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold text-neutral-900 dark:text-white leading-snug">
                    One wall. Every case, pearl, poll and article — credit always travels with the image.
                  </span>
                  <span className="block text-[9px] text-neutral-500 dark:text-neutral-400 truncate">
                    {postCount} visual{postCount === 1 ? '' : 's'} live · founding members set the standard
                  </span>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[10px] font-bold shrink-0 flex items-center gap-1">
                  <Camera className="h-3 w-3" /> Upload the first
                </span>
              </div>

              <TapCursor moves={[{ start: 4300, end: 6900, x: 37, y: 42, clickAt: 6400 }]} />
            </div>
          </div>

          <SceneCaption
            t={tG}
            beats={[
              [0, 2500, 'Everything the community knows. One wall.'],
              [2500, 4700, 'Explore — cases, pearls, polls, articles'],
              [4700, 7400, 'Eight modality channels, one honest wall'],
              [7400, 9700, 'The first uploads anchor the founding wall'],
              [9700, 11800, 'Real cases. Real credit. Zero clutter.'],
              [11800, 14000, 'FocusLinks Explore — scroll less, find more.'],
            ]}
          />
        </>
      }
    >
      <AdHook
        t={tG}
        revealAt={2400}
        eyebrow="Cases · Pearls · Polls · Articles"
        line="Everything the community knows. One wall."
        accent="amber"
        spotNo="05"
      />
      <KineticBeat
        t={tG}
        start={9200}
        end={PUNCH_AT - 200}
        line="Scroll less. Find more."
        accent="amber"
      />
      <AdPunchline
        t={tG}
        start={PUNCH_AT}
        feature="Explore"
        tagline="The community's entire brain, browsable."
        cta="Open Explore"
        accent="amber"
      />
    </DemoWindow>
  );
};
