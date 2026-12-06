import React from 'react';
import {
  ShieldCheck,
  Stethoscope,
  Sparkles,
  CalendarDays,
  Plus,
  Clock,
  Camera,
  Bookmark,
  Check,
  ArrowUp,
  MessageSquare,
  Users,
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
interface DirectoryMembers {
  members: {
    id: string;
    name: string;
    credentials: string;
    headline: string;
    cityState?: string;
    avatar?: string | null;
    connectionsCount: number;
  }[];
}
interface TopicsFile {
  topics: { id: string; name: string }[];
}
interface QuestionsFile {
  questions: unknown[];
}
interface CirclesFile {
  circles: unknown[];
}
interface EventsFile {
  events: unknown[];
}
interface PostsFile {
  posts: unknown[];
}

export const PLATFORM_FILM_DURATION = 22000;

const PILL_COLORS = ['bg-amber-500', 'bg-emerald-500', 'bg-blue-500', 'bg-purple-500', 'bg-sky-500'];

/**
 * THE ONE-TAKE FILM — the platform's single flagship brag video.
 * One continuous take: hard hook → the real platform beat by beat
 * (verified network → consult hubs → circles & events → spotlight,
 * explore, feed) → brand punchline. Every number hydrates from the live
 * DB; the founding stage is stated honestly. The stage is a fixed
 * 1280×720 canvas — the film never moves the page.
 */
export const PlatformScene: React.FC<{ t: number }> = ({ t: tG }) => {
  const DURATION = PLATFORM_FILM_DURATION;
  const CONTENT_DURATION = 17200;
  const { REVEAL_END, PUNCH_AT } = adTiming(DURATION);
  const t = contentClock(tG, REVEAL_END, PUNCH_AT, CONTENT_DURATION);

  const membersState = useCollection<DirectoryMembers>('directory/members.json');
  const topicsState = useCollection<TopicsFile>('consults/topics.json');
  const questionsState = useCollection<QuestionsFile>('consults/questions.json');
  const circlesState = useCollection<CirclesFile>('circles/circles.json');
  const eventsState = useCollection<EventsFile>('events/events.json');
  const postsState = useCollection<PostsFile>('posts/index.json');

  const members = membersState.data?.members ?? [];
  const memberCount = members.length;
  const topics = topicsState.data?.topics ?? [];
  const topicCount = topics.length;
  const caseCount = questionsState.data?.questions.length ?? 0;
  const circleCount = circlesState.data?.circles.length ?? 0;
  const eventCount = eventsState.data?.events.length ?? 0;
  const postCount = postsState.data?.posts?.length ?? 0;

  const founder = members[0];

  // beat windows on the content clock
  const beatDirectory = t < 4400;
  const beatConsults = t >= 4400 && t < 8400;
  const beatCircles = t >= 8400 && t < 11800;
  const beatTrio = t >= 11800;

  const pills = topics.slice(0, 5).map((tp, i) => ({ name: tp.name, color: PILL_COLORS[i % PILL_COLORS.length] }));

  // which beat is entering (for the slide-up)
  const beatIn = (start: number) => enterStyle(t, start, start + 420);

  return (
    <DemoWindow
      url="focuslinks.app"
      accent="blue"
      t={tG}
      screen={
        <>
          <AppHeaderBar breadcrumb="FocusLinks" />

          <div className="flex-1 min-h-0 relative px-5 pt-3 pb-2">
            <div className="flex flex-col h-full space-y-2">
              {/* hero band — the brand, with live DB stats */}
              <div
                className="relative overflow-hidden rounded-xl bg-gradient-to-r from-blue-950 via-indigo-950 to-neutral-900 px-4 h-[64px] shrink-0 text-white shadow-lg border border-neutral-800 flex items-center justify-between gap-3"
                style={enterStyle(t, 100, 600)}
              >
                <div className="absolute top-0 right-0 -mt-12 -mr-10 w-56 h-56 bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />
                <div className="relative min-w-0">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-[9px] font-bold">
                    <Sparkles className="h-2.5 w-2.5 text-blue-400" />
                    Global Eye Care Clinical Exchange
                  </span>
                  <h3 className="text-[15px] font-black tracking-tight mt-0.5 truncate">
                    One network for the entire eye care ecosystem
                  </h3>
                </div>
                <div className="relative shrink-0 flex items-center gap-1.5">
                  <span className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-[9.5px] font-bold text-neutral-200 flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3 text-emerald-400" /> Verified
                  </span>
                  <span className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-[9.5px] font-bold text-neutral-200 flex items-center gap-1">
                    <Stethoscope className="h-3 w-3 text-blue-400" /> {topicCount || '—'} hubs
                  </span>
                </div>
              </div>

              {/* ======== BEAT 1 — the verified network (real roster) ======== */}
              {beatDirectory && (
                <div className="flex flex-col h-full min-h-0 space-y-2" style={beatIn(0)}>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] font-black uppercase tracking-[0.18em] text-blue-400">
                      01 · Peer Directory
                    </span>
                    <span className="text-[9px] font-semibold text-neutral-500">
                      {memberCount} verified founding {memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </div>

                  {founder && (
                    <div
                      className="rounded-xl bg-white dark:bg-[#18181c] border border-neutral-200 dark:border-neutral-800 shadow-sm px-3.5 h-[84px] flex items-center gap-3.5 shrink-0"
                      style={enterStyle(t, 400, 900)}
                    >
                      {founder.avatar ? (
                        <img
                          src={founder.avatar}
                          alt={founder.name}
                          className="h-[52px] w-[52px] rounded-full object-cover ring-2 ring-blue-500/30 shrink-0"
                        />
                      ) : (
                        <span className="h-[52px] w-[52px] rounded-full bg-blue-600 text-white text-lg font-black flex items-center justify-center ring-2 ring-neutral-200 dark:ring-neutral-700 shrink-0">
                          {founder.name.trim().charAt(0)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-bold text-neutral-900 dark:text-white truncate">
                            {founder.name}
                          </span>
                          <span className="text-[9px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200/60 dark:border-blue-900/60 px-1.5 py-0.5 rounded">
                            FOUNDING
                          </span>
                        </div>
                        <span className="block text-[10.5px] font-semibold text-blue-600 dark:text-blue-400 truncate leading-tight mt-0.5">
                          {founder.headline}
                        </span>
                        <span className="block text-[10px] text-neutral-500 dark:text-neutral-400 truncate leading-tight">
                          {founder.cityState ? `${founder.cityState} · ` : ''}credential verified
                        </span>
                      </div>
                      <span className="shrink-0 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[10px] font-bold">
                        Connect
                      </span>
                    </div>
                  )}

                  <div
                    className="rounded-xl border border-dashed border-neutral-300/80 dark:border-neutral-700 bg-white/60 dark:bg-[#141418]/60 px-3.5 h-[52px] flex items-center gap-3.5 shrink-0"
                    style={enterStyle(t, 900, 1400)}
                  >
                    <span className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/50 flex items-center justify-center shrink-0">
                      <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] font-bold text-neutral-800 dark:text-neutral-100">
                        12 professional roles — students to surgeons
                      </span>
                      <span className="block text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                        Every registration vetted by the clinical review board
                      </span>
                    </div>
                  </div>

                  {/* ecosystem role chips strip */}
                  <div className="flex items-center gap-1.5 overflow-hidden mt-auto h-[30px] shrink-0">
                    {['Student', 'Optometrist', 'Ophthalmologist', 'Optician', 'Orthoptist', 'Nurse', 'Imaging', 'Scientist', 'Educator', 'Industry', 'Public Health'].map(
                      (r, i) => (
                        <span
                          key={r}
                          className="px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800/70 border border-neutral-200/70 dark:border-neutral-800 text-[9px] font-bold text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0"
                          style={enterStyle(t, 1400 + i * 80, 1900 + i * 80, 6)}
                        >
                          {r}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              )}

              {/* ======== BEAT 2 — consult hubs (real taxonomy) ======== */}
              {beatConsults && (
                <div className="flex flex-col h-full min-h-0 space-y-2" style={beatIn(4400)}>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] font-black uppercase tracking-[0.18em] text-violet-400">
                      02 · Clinical Consults
                    </span>
                    <span className="text-[9px] font-semibold text-neutral-500">
                      {topicCount || '—'} specialty hubs · {caseCount} peer case{caseCount === 1 ? '' : 's'} so far
                    </span>
                  </div>

                  <div className="flex items-center gap-2 h-[30px] shrink-0 overflow-hidden">
                    {(pills.length > 0
                      ? pills
                      : Array.from({ length: 5 }, (_, i) => ({ name: '', color: PILL_COLORS[i] }))
                    ).map((h, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap shrink-0 bg-white dark:bg-[#18181c] border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300"
                        style={enterStyle(t, 4600 + i * 110, 5100 + i * 110, 6)}
                      >
                        <span className={`h-2 w-2 rounded-full ${h.color} shrink-0`} />
                        {h.name}
                      </span>
                    ))}
                  </div>

                  <div
                    className="rounded-xl bg-white dark:bg-[#121216] border border-neutral-200/90 dark:border-neutral-800/90 shadow-sm p-3 shrink-0"
                    style={enterStyle(t, 5300, 5800)}
                  >
                    <div className="flex items-start gap-2">
                      <ArrowUp className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />
                      <p className="text-[11px] text-neutral-700 dark:text-neutral-200 leading-relaxed">
                        Post the case — every verified member in the hub sees it.{' '}
                        <b className="text-neutral-900 dark:text-white">Peer-endorsed answers rise to consensus.</b>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 mt-2">
                      <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-300 text-[10px] font-bold">
                        <MessageSquare className="h-3 w-3" /> structured Q&amp;A
                      </span>
                      <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-300 text-[10px] font-bold">
                        <Check className="h-3 w-3 text-emerald-500" /> accepted-answer badge
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-[#121216] border border-neutral-200/90 dark:border-neutral-800/90 shadow-sm h-[48px] shrink-0 mt-auto"
                    style={enterStyle(t, 6200, 6700)}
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
                </div>
              )}

              {/* ======== BEAT 3 — circles & the central event board ======== */}
              {beatCircles && (
                <div className="flex flex-col h-full min-h-0 space-y-2" style={beatIn(8400)}>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-400">
                      03 · Clinical Circles
                    </span>
                    <span className="text-[9px] font-semibold text-neutral-500">
                      {circleCount} circle{circleCount === 1 ? '' : 's'} · {eventCount} event
                      {eventCount === 1 ? '' : 's'} on the board
                    </span>
                  </div>

                  <div
                    className="rounded-xl bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-white dark:from-neutral-900 dark:via-neutral-900/90 dark:to-blue-950/30 border border-blue-200/80 dark:border-neutral-800 shadow-sm p-3 shrink-0"
                    style={enterStyle(t, 8600, 9100)}
                  >
                    <div className="flex items-center gap-2 h-[26px]">
                      <div className="h-6 w-6 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                        <CalendarDays className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-[12px] font-bold text-neutral-900 dark:text-white truncate">
                        Upcoming Grand Rounds, Webinars &amp; CPD Masterclasses
                      </span>
                      <span className="ml-auto px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[9px] font-extrabold shrink-0">
                        {eventCount} Scheduled
                      </span>
                    </div>
                    <div className="mt-2 px-3 py-2.5 rounded-xl bg-white dark:bg-neutral-800/80 border border-dashed border-blue-300 dark:border-neutral-700/60">
                      <div className="flex items-start gap-2.5">
                        <span className="h-8 w-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                          <Plus className="h-4 w-4 stroke-[3]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-[12px] text-neutral-900 dark:text-white leading-snug">
                            One central board — no more "which event, when?"
                          </h4>
                          <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                            Date, time, RSVPs — founding members post the first grand rounds &amp; webinars.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className="relative overflow-hidden rounded-xl bg-gradient-to-br from-neutral-900 via-blue-950 to-neutral-950 border border-neutral-800 shadow-sm h-[76px] shrink-0 mt-auto"
                    style={enterStyle(t, 9900, 10400)}
                  >
                    <div className="relative h-full px-4 py-2.5 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-1.5 py-0.5 rounded-full bg-white/10 backdrop-blur-md text-white text-[9px] font-semibold border border-white/20">
                          Founding stage
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/80 text-white text-[9px] font-bold">
                          <span className="h-1 w-1 rounded-full bg-white animate-pulse" />
                          peer-verified
                        </span>
                      </div>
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
                    </div>
                  </div>
                </div>
              )}

              {/* ======== BEAT 4 — spotlight · explore · feed ======== */}
              {beatTrio && (
                <div className="flex flex-col h-full min-h-0 space-y-2" style={beatIn(11800)}>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] font-black uppercase tracking-[0.18em] text-fuchsia-400">
                      04 · Your daily clinic
                    </span>
                    <span className="text-[9px] font-semibold text-neutral-500">
                      {postCount} post{postCount === 1 ? '' : 's'} in the network
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 flex-1 min-h-0">
                    <div
                      className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 p-2.5 flex flex-col"
                      style={enterStyle(t, 11900, 12300)}
                    >
                      <Clock className="h-4 w-4 text-fuchsia-500 shrink-0" />
                      <span className="text-[11px] font-bold text-neutral-900 dark:text-white mt-1.5 leading-snug">
                        24h Spotlight
                      </span>
                      <span className="text-[9.5px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5">
                        Pearls &amp; case files — live for a day, applauded in real time
                      </span>
                      <span className="mt-auto text-[9px] font-black uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-400">
                        Share it before it expires
                      </span>
                    </div>

                    <div
                      className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 p-2.5 flex flex-col"
                      style={enterStyle(t, 12050, 12450)}
                    >
                      <Camera className="h-4 w-4 text-amber-500 shrink-0" />
                      <span className="text-[11px] font-bold text-neutral-900 dark:text-white mt-1.5 leading-snug">
                        Explore Wall
                      </span>
                      <span className="text-[9.5px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5">
                        Cases, pearls, polls, articles — one wall, credit travels with the image
                      </span>
                      <span className="mt-auto text-[9px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Scroll less. Find more.
                      </span>
                    </div>

                    <div
                      className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 p-2.5 flex flex-col"
                      style={enterStyle(t, 12200, 12600)}
                    >
                      <Bookmark className="h-4 w-4 text-sky-500 shrink-0" />
                      <span className="text-[11px] font-bold text-neutral-900 dark:text-white mt-1.5 leading-snug">
                        Feed &amp; Vault
                      </span>
                      <span className="text-[9.5px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5">
                        Built from your connections — vault any pearl for keeps
                      </span>
                      <span className="mt-auto text-[9px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Only your circle
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 px-3.5 h-[48px] shrink-0 rounded-xl bg-gradient-to-r from-blue-950 via-indigo-950 to-neutral-900 border border-neutral-800 shadow-sm mt-auto"
                    style={enterStyle(t, 13200, 13700)}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Users className="h-4 w-4 text-blue-400 shrink-0" />
                      <span className="text-[11px] font-bold text-white truncate">
                        Connect. Learn. Grow. — together, in one place.
                      </span>
                    </div>
                    <span className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-[10px] font-extrabold shrink-0 flex items-center gap-1">
                      Enter FocusLinks
                    </span>
                  </div>
                </div>
              )}

              <TapCursor
                t={t}
                moves={[
                  { start: 3400, end: 5600, x: 86, y: 26, clickAt: 3600 },
                  { start: 8600, end: 10600, x: 88, y: 88, clickAt: 8800 },
                ]}
              />
            </div>
          </div>

          <SceneCaption
            t={tG}
            beats={[
              [0, 2800, 'You trained for years. Your network lives in a group chat.'],
              [2800, 7000, 'FocusLinks — one verified network for every eye care role'],
              [7000, 10800, 'Specialty consult hubs — ask, answer, rise to consensus'],
              [10800, 14200, 'Circles and one central event board — founding members set the tone'],
              [14200, 17400, '24-hour spotlights, one explore wall, a feed built from your connections'],
              [17400, 20000, 'One network for the entire eye care ecosystem'],
              [20000, 22000, 'FocusLinks — verified. Peer-only. Yours.'],
            ]}
          />
        </>
      }
    >
      <AdHook
        t={tG}
        revealAt={2400}
        eyebrow="You trained for years."
        line="Your network shouldn't live in a group chat."
        accent="blue"
        spotNo="01"
      />
      <KineticBeat
        t={tG}
        start={17400}
        end={PUNCH_AT - 200}
        line="One network. Every role. Real peers."
        accent="blue"
      />
      <AdPunchline
        t={tG}
        start={PUNCH_AT}
        feature="FocusLinks"
        tagline="One network for the entire eye care ecosystem."
        cta="Enter FocusLinks"
        accent="blue"
      />
    </DemoWindow>
  );
};
