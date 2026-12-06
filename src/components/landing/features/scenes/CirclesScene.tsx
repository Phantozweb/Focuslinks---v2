import React from 'react';
import {
  Sparkles,
  Calendar,
  CalendarDays,
  Users,
  Plus,
  Check,
  Bell,
} from 'lucide-react';
import {
  DemoWindow,
  AppHeaderBar,
  SceneCaption,
  TapCursor,
  SceneToast,
  AdHook,
  KineticBeat,
  AdPunchline,
} from './chrome';
import { enterStyle, phase, easeOutCubic, adTiming, contentClock } from '../sceneKit';
import { useCollection } from '../../../../lib/db/useCollection';

/** DB collection shapes — the same files the live app reads (FocusLinks-DBv2). */
interface CirclesFile {
  circles: { id: string; name: string; description?: string }[];
}
interface EventsFile {
  events: unknown[];
}

/**
 * SPOT 02 — CIRCLES (14.5s ad, see brag-output/brag-plan.md)
 * HOOK: event info buried in group chats (ghost bubbles) → central board proof.
 * REAL DATA ONLY: circle and event counts hydrate from the DB
 * (circles/circles.json + events/events.json). No mock events, no invented
 * member counts — at founding stage the scene says so honestly.
 * Authored once at 1280×720 — identical composition on every device.
 */
export const CirclesScene: React.FC<{ t: number }> = ({ t: tG }) => {
  const DURATION = 14500;
  const CONTENT_DURATION = 11000;
  const { REVEAL_END, PUNCH_AT } = adTiming(DURATION);
  const t = contentClock(tG, REVEAL_END, PUNCH_AT, CONTENT_DURATION);

  const circlesState = useCollection<CirclesFile>('circles/circles.json');
  const eventsState = useCollection<EventsFile>('events/events.json');
  const circles = circlesState.data?.circles ?? [];
  const events = eventsState.data?.events ?? [];
  const circleCount = circles.length;
  const eventCount = events.length;
  const founding = eventCount === 0 && circleCount === 0;

  // pain-point scatter chips dissolve at ~1.7-2.3s
  const scatterOut = 1 - phase(t, 1700, 2300);

  // first circle card lands at ~8.1s; reminder toast after it
  const cardP = easeOutCubic(phase(t, 8100, 8700));

  const firstCircle = circles[0];

  return (
    <DemoWindow
      url="focuslinks.app/circles"
      accent="emerald"
      t={tG}
      screen={
        <>
          <AppHeaderBar breadcrumb="Circles" />

          <div className="flex-1 min-h-0 relative px-5 pt-3 pb-2">
            <div className="flex flex-col h-full space-y-2">
              {/* hero — real Clinical Circles banner recipe with live DB counts */}
              <div
                className="relative overflow-hidden rounded-xl bg-gradient-to-br from-neutral-900 via-neutral-950 to-blue-950 px-4 h-[56px] shrink-0 text-white shadow-lg border border-neutral-800 flex items-center justify-between gap-3"
                style={enterStyle(t, 100, 600)}
              >
                <div className="absolute top-0 right-0 -mt-10 -mr-10 w-52 h-52 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
                <div className="relative min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[9px] font-semibold border border-blue-500/30">
                      <Sparkles className="h-2.5 w-2.5 text-blue-400" />
                      Global Eye Care Clinical Exchange
                    </span>
                    <span className="text-[9px] text-neutral-400">
                      <b className="text-emerald-400 font-black">{circleCount}</b>{' '}
                      {circleCount === 1 ? 'Circle' : 'Circles'}
                      <span className="mx-1.5 text-neutral-600">•</span>
                      <b className="text-blue-400 font-black">24/7</b> Peer Collaboration
                    </span>
                  </div>
                  <h3 className="text-[15px] font-extrabold tracking-tight mt-0.5">Clinical Circles</h3>
                </div>
                <span className="relative shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-semibold text-[11px] shadow-lg shadow-indigo-600/30">
                  <Calendar className="h-3.5 w-3.5 text-indigo-200" />
                  Events &amp; Webinars
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                </span>
              </div>

              {/* pain-point: scattered event info dissolves into the central board */}
              <div
                className="flex items-center justify-center gap-2.5 h-[28px] shrink-0"
                style={{
                  opacity: scatterOut,
                  filter: `blur(${(1 - scatterOut) * 3}px)`,
                  transform: `scale(${1 - (1 - scatterOut) * 0.06})`,
                }}
              >
                {['WhatsApp group', 'Email thread', 'IG story'].map((s) => (
                  <span
                    key={s}
                    className="px-2.5 py-1 rounded-lg bg-neutral-200/80 dark:bg-neutral-800/80 text-[10px] font-semibold text-neutral-500 dark:text-neutral-400 line-through decoration-rose-400"
                  >
                    {s}
                  </span>
                ))}
                <span className="text-[10px] font-black text-rose-500 uppercase tracking-wider">
                  "which event, when?"
                </span>
              </div>

              {/* central events board — real count, honest founding state */}
              <div
                className="rounded-xl bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-white dark:from-neutral-900 dark:via-neutral-900/90 dark:to-blue-950/30 border border-blue-200/80 dark:border-neutral-800 shadow-sm p-3"
                style={enterStyle(t, 2200, 2800)}
              >
                <div className="flex items-center gap-2 h-[26px]">
                  <div className="h-6 w-6 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                    <CalendarDays className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-[12px] font-bold text-neutral-900 dark:text-white truncate">
                    Upcoming Grand Rounds, Webinars &amp; CPD Masterclasses
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[9px] font-extrabold shrink-0">
                    {eventCount} Scheduled
                  </span>
                </div>

                {founding ? (
                  /* honest founding state — no invented events */
                  <div
                    className="mt-2 px-3 py-3 rounded-xl bg-white dark:bg-neutral-800/80 border border-dashed border-blue-300 dark:border-neutral-700/60"
                    style={enterStyle(t, 2900, 3500)}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="h-8 w-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                        <Plus className="h-4 w-4 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <h4 className="font-bold text-[12px] text-neutral-900 dark:text-white leading-snug">
                          The board fills as founding members post Grand Rounds &amp; webinars
                        </h4>
                        <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                          Verified members schedule sessions with date, time and RSVPs — one central board, zero
                          scroll-back.
                        </p>
                      </div>
                      <span className="ml-auto shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold">
                        Host the first
                      </span>
                    </div>
                  </div>
                ) : (
                  /* real events render here as they land in the DB */
                  <div className="mt-2 px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-800/80 border border-neutral-200/90 dark:border-neutral-700/60 shadow-sm">
                    <h4 className="font-bold text-[12px] text-neutral-900 dark:text-white leading-snug">
                      {eventCount} live event{eventCount === 1 ? '' : 's'} on the board
                    </h4>
                  </div>
                )}
              </div>

              {/* the circle card — real first circle from the DB, or the founding invite */}
              <div
                className="relative overflow-hidden rounded-xl bg-gradient-to-br from-neutral-900 via-blue-950 to-neutral-950 border border-neutral-800 shadow-sm h-[84px] shrink-0"
                style={enterStyle(t, 8100, 8700)}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                <div className="relative h-full px-4 py-2.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-1.5 py-0.5 rounded-full bg-white/10 backdrop-blur-md text-white text-[9px] font-semibold border border-white/20">
                      {founding ? 'Founding stage' : 'Live circle'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/80 text-white text-[9px] font-bold">
                      <span className="h-1 w-1 rounded-full bg-white animate-pulse" />
                      peer-verified
                    </span>
                  </div>
                  {firstCircle ? (
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <h4 className="text-[12px] font-bold text-white truncate">{firstCircle.name}</h4>
                        <span className="flex items-center gap-1 text-[9px] text-neutral-300 mt-0.5">
                          <Users className="h-2.5 w-2.5 text-blue-400" />
                          verified members only
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-300 shrink-0">
                        Enter Community
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <h4 className="text-[12px] font-bold text-white truncate">
                          Create the first Clinical Circle
                        </h4>
                        <span className="text-[9px] text-neutral-300 mt-0.5 block truncate">
                          invite-only · encrypted · founded by you
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[10px] font-bold shrink-0">
                        <Check className="h-3 w-3" /> Start one
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <TapCursor
                moves={[
                  { start: 2500, end: 4200, x: 84, y: 30, clickAt: 2600 },
                  { start: 8700, end: 9900, x: 80, y: 88, clickAt: 9000 },
                ]}
              />

              {founding && (
                <SceneToast t={t} start={10100}>
                  <span className="h-5 w-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Bell className="h-3 w-3" />
                  </span>
                  <span className="text-[12px] font-bold text-white dark:text-neutral-900">
                    You'll be notified the moment the first session lands
                  </span>
                </SceneToast>
              )}
            </div>
          </div>

          <SceneCaption
            t={tG}
            beats={[
              [0, 2500, 'Your next grand rounds is buried in a group chat.'],
              [2500, 4700, 'FocusLinks Circles — one central event board'],
              [4700, 7300, 'Every circle, every event — date, time, RSVPs'],
              [7300, 10100, 'Founding members create the first circles & events'],
              [10100, 12200, 'Peer-verified. Encrypted. Yours.'],
              [12200, 14500, "FocusLinks Circles — never ask 'which event, when?' again."],
            ]}
          />
        </>
      }
    >
      <AdHook
        t={tG}
        revealAt={2400}
        eyebrow="Every clinician knows this"
        line="Your next grand rounds is buried in a group chat."
        accent="emerald"
        spotNo="02"
        bubbles={['which event??', 'was it Oct 14 or 17?', 'link pls', "who's going?"]}
      />
      <KineticBeat
        t={tG}
        start={9900}
        end={PUNCH_AT - 200}
        line="One board. Every event. Zero scroll-back."
        accent="emerald"
      />
      <AdPunchline
        t={tG}
        start={PUNCH_AT}
        feature="Circles"
        tagline="Never ask 'which event, when?' again."
        cta="Open Circles"
        accent="emerald"
      />
    </DemoWindow>
  );
};
