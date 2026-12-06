import React from 'react';
import {
  Stethoscope,
  Plus,
  ArrowUp,
  MessageSquare,
  Users,
  Sparkles,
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

/** DB collection shapes — the same files the live app reads (FocusLinks-DBv2). */
interface TopicsFile {
  topics: { id: string; name: string }[];
}
interface QuestionsFile {
  questions: unknown[];
}

const PILL_COLORS = ['bg-amber-500', 'bg-emerald-500', 'bg-blue-500', 'bg-purple-500', 'bg-sky-500'];

/**
 * SPOT 03 — CONSULTS (15s ad, see brag-output/brag-plan.md)
 * HOOK: "The case you're unsure about. Who do you ask?" → hub board.
 * REAL DATA ONLY: hub pills and every number hydrate from the DB
 * (consults/topics.json + consults/questions.json). No mock peers, no
 * invented counts — while the platform is at founding stage the scene
 * says so honestly. Authored once at 1280×720 — identical on every device.
 */
export const ConsultsScene: React.FC<{ t: number }> = ({ t: tG }) => {
  const DURATION = 15000;
  const CONTENT_DURATION = 11500;
  const { REVEAL_END, PUNCH_AT } = adTiming(DURATION);
  const t = contentClock(tG, REVEAL_END, PUNCH_AT, CONTENT_DURATION);

  const topicsState = useCollection<TopicsFile>('consults/topics.json');
  const questionsState = useCollection<QuestionsFile>('consults/questions.json');
  const topics = topicsState.data?.topics ?? [];
  const topicCount = topics.length;
  const caseCount = questionsState.data?.questions.length ?? 0;

  // real taxonomy from the DB — first five hubs, rotating pill colors
  const hubs = topics.slice(0, 5).map((tp, i) => ({
    name: tp.name,
    color: PILL_COLORS[i % PILL_COLORS.length],
  }));
  // while the DB resolves, keep the composition with silent skeletons (no fake rows)
  const pills = hubs.length > 0 ? hubs : Array.from({ length: 5 }, (_, i) => ({ name: '', color: PILL_COLORS[i] }));

  const hubSelected = t >= 2300;
  const boardIn = t >= 5200;
  const endorseIn = t >= 8300;

  return (
    <DemoWindow
      url="focuslinks.app/consults"
      accent="violet"
      t={tG}
      screen={
        <>
          <AppHeaderBar breadcrumb="Consults" />

          <div className="flex-1 min-h-0 relative px-5 pt-3 pb-2">
            <div className="flex flex-col h-full space-y-2">
              {/* hero — real Consults banner recipe with live DB counts */}
              <div
                className="relative overflow-hidden rounded-xl bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 px-4 h-[56px] shrink-0 text-white shadow-lg border border-blue-900/40 flex items-center justify-between gap-3"
                style={enterStyle(t, 100, 600)}
              >
                <div className="absolute top-0 right-0 -mr-12 -mt-12 w-52 h-52 rounded-full bg-blue-500/15 blur-3xl pointer-events-none" />
                <div className="relative min-w-0">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-[9px] font-bold">
                    <Stethoscope className="h-2.5 w-2.5" />
                    Clinical Consults • Peer Case Network
                  </span>
                  <h3 className="text-[15px] font-black tracking-tight mt-0.5">
                    Peer Consults &amp; Second Opinions
                    <span className="ml-2.5 text-[10px] font-medium text-neutral-400 hidden xl:inline">
                      Crowdsourced from verified eye care professionals worldwide
                    </span>
                  </h3>
                </div>
                <span className="relative shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-extrabold text-[11px] shadow-lg shadow-blue-500/30">
                  <Plus className="h-3.5 w-3.5 stroke-[3]" /> Initiate Case Consult
                </span>
              </div>

              {/* hub pills — live topic taxonomy straight from the DB */}
              <div className="flex items-center gap-2 h-[30px] shrink-0 overflow-hidden">
                {pills.map((h, i) => {
                  const active = hubSelected && i === 0;
                  return (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap shrink-0 border ${
                        active
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/40 text-amber-700 dark:text-amber-300 shadow-sm'
                          : 'bg-white dark:bg-[#18181c] border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                      }`}
                      style={enterStyle(t, 1000 + i * 130, 1600 + i * 130, 8)}
                    >
                      <span className={`h-2 w-2 rounded-full ${h.color} shrink-0`} />
                      {h.name}
                      {active && topicCount > 0 && (
                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400">· live</span>
                      )}
                    </span>
                  );
                })}
              </div>

              {/* hub board — real counts, honest founding state */}
              <div
                className="rounded-xl bg-white dark:bg-[#121216] border border-neutral-200/90 dark:border-neutral-800/90 shadow-sm p-3"
                style={enterStyle(t, 2900, 3500)}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <Stethoscope className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <span className="block text-[12px] font-bold text-neutral-900 dark:text-white truncate">
                        {hubs[0]?.name || 'Specialty hubs'}
                      </span>
                      <span className="block text-[9px] font-medium text-neutral-500 dark:text-neutral-400">
                        {topicCount > 0 ? `${topicCount} specialty hubs live` : 'Specialty hubs loading'}
                        {' · '}
                        {caseCount} peer case{caseCount === 1 ? '' : 's'} so far
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-[10px] font-black shrink-0 flex items-center gap-1">
                    <MessageSquare className="h-3 w-3" /> {caseCount}
                  </span>
                </div>

                {/* founding-voice card — the honest pitch while the board is young */}
                <div className="mt-2.5 rounded-lg bg-gradient-to-r from-violet-50/90 to-white dark:from-violet-950/30 dark:to-[#141418] border border-violet-200/70 dark:border-violet-900/50 p-2.5">
                  <div className="flex items-start gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-violet-500 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-neutral-700 dark:text-neutral-200 leading-relaxed">
                      The <b className="text-neutral-900 dark:text-white">first case consult sets the precedent</b> —
                      post yours and every verified member in the hub sees it. Peer-endorsed answers rise to consensus.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-300 text-[10px] font-bold">
                      <Users className="h-3 w-3" /> peer-only
                    </span>
                    <span className="text-[9px] font-semibold text-neutral-400">
                      verified eye care professionals
                    </span>
                  </div>
                  {boardIn && (
                    <span
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-black shadow-sm"
                      style={enterStyle(t, 5200, 5800)}
                    >
                      Be the founding voice
                    </span>
                  )}
                </div>
              </div>

              {/* consensus promise strip */}
              {endorseIn && (
                <div
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-white/70 dark:bg-[#141418]/70 border border-neutral-200/70 dark:border-neutral-800/70 h-[36px] shrink-0"
                  style={enterStyle(t, 8300, 8900)}
                >
                  <ArrowUp className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                  <span className="text-[10.5px] font-bold text-neutral-700 dark:text-neutral-200 truncate">
                    Peer-endorsed answers rise to the top — consensus, not clout
                  </span>
                </div>
              )}

              {/* ask bar — real quick-consult prompt (no invented identity) */}
              <div
                className="flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-[#121216] border border-neutral-200/90 dark:border-neutral-800/90 shadow-sm h-[48px] shrink-0"
                style={enterStyle(t, 9300, 9900)}
              >
                <span className="h-8 w-8 rounded-full bg-blue-600/90 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                  FL
                </span>
                <div className="flex-1 bg-neutral-100/80 dark:bg-[#181820] text-neutral-500 dark:text-neutral-400 text-[11px] px-3 py-2 rounded-lg truncate font-medium">
                  Have a challenging cornea, retina, or glaucoma case?
                </div>
                <span className="px-3 py-2 rounded-lg bg-blue-600 text-white text-[11px] font-extrabold shrink-0 shadow-sm">
                  Ask peers
                </span>
              </div>

              <TapCursor
                moves={[
                  { start: 1300, end: 3000, x: 16, y: 21, clickAt: 2300 },
                  { start: 5500, end: 7300, x: 88, y: 24, clickAt: 5600 },
                ]}
              />
            </div>
          </div>

          <SceneCaption
            t={tG}
            beats={[
              [0, 2500, "The case you're unsure about. Who do you ask?"],
              [2500, 4800, `${topicCount || 'Specialty'} specialty hubs — real taxonomy, peer-only`],
              [4800, 7600, 'Post the case — every verified member in the hub sees it'],
              [7600, 10700, 'Peer-endorsed answers rise to consensus'],
              [10700, 12800, 'Ask at 11PM. Read the answer by breakfast.'],
              [12800, 15000, "FocusLinks Consults — answers from peers who've seen it."],
            ]}
          />
        </>
      }
    >
      <AdHook
        t={tG}
        revealAt={2400}
        eyebrow="11:47 PM · Clinic tomorrow"
        line="The case you're unsure about. Who do you ask?"
        accent="violet"
        spotNo="03"
      />
      <KineticBeat
        t={tG}
        start={10300}
        end={PUNCH_AT - 200}
        line={`${topicCount || 'Specialty'} hubs. One peer network.`}
        accent="violet"
      />
      <AdPunchline
        t={tG}
        start={PUNCH_AT}
        feature="Consults"
        tagline="Answers from peers who've seen it before."
        cta="Open Consults"
        accent="violet"
      />
    </DemoWindow>
  );
};
