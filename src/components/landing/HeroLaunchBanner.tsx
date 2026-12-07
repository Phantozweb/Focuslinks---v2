import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  Check,
  Eye,
  MessageSquare,
  Users,
  BarChart3,
  ScanLine,
  ArrowRight,
  Minus,
  Square,
  X,
  Sparkles,
} from 'lucide-react';
import { phase, easeOutCubic, easeInOutCubic, easeOutBack, typedText, tickNumber } from './features/sceneKit';

/**
 * HeroLaunchBanner — THE one animated hero banner (coded frames, no video).
 *
 * A port of the brag launch film's storyboard onto the sceneKit frame-clock,
 * upgraded to the production grammar of the feature-showcase scenes:
 *   - cinematic atmosphere: drifting accent glows (sin/cos, non-looping
 *     periods), blueprint grid, vignette — behind every beat,
 *   - blur-to-sharp word slams (easeOutBack rise + de-blur, 160ms stagger),
 *   - a DETAILED keyframed cursor: SVG pointer with travel interpolation,
 *     dwell, press-down scale, bell-curve click ripple, per-move tilt and
 *     narrated labels ("Open Peer Consults", "Vote: monitor & review"),
 *   - browser chrome (traffic lights + URL pill) on the case window,
 *   - keyed caption strip (per-beat fade + slide + accent tick),
 *   - vote payoff: check burst + recorded toast + KineticBeat-style pill,
 *   - punchline takeover: the dying scene dims under an animated
 *     backdrop-blur scrim while brand rows rise 120/260/420ms apart.
 *
 * Scenes stay pure functions of elapsed time `t`; the page-epoch clock is
 * remount-proof (first mount = the hook, later mounts resume the phase).
 * Overlap safety: every scene is an absolutely-positioned layer inside ONE
 * aspect-ratio card, text scales with clamp(), labels are max-w/truncated,
 * nothing escapes the card (overflow-hidden). Light/dark adaptive surfaces.
 * `prefers-reduced-motion` renders the static lockup; the clock pauses
 * off-screen.
 *
 * Copy law: no line repeats the left column (H1 / badge / CTA own theirs);
 * no invented people — platform voice + initials only.
 */

const DURATION = 18_000;

/* Scene windows (ms) */
const HOOK_END = 2800;
const WIPE_END = 3350;
const CASE_END = 9700;
const POLL_END = 13_800;
/* POLL_END → DURATION = punchline takeover + loop-safe iris return */

const TABS = ['Case Discussion', 'Consensus Poll', 'Specialty Circle'] as const;

const POLL_OPTIONS = [
  'Increase steroid frequency and review in 1 week',
  'Maintain clearance & re-evaluate in 3 weeks',
  'Escalate to cornea referral for scraping',
];

/* Caption beats — the voiceover script, keyed + animated per beat */
const CAPTION_BEATS: [number, number, string][] = [
  [0, WIPE_END, 'Watch a case move in 18 seconds.'],
  [WIPE_END, CASE_END, 'Post the case. Peers weigh in chairside.'],
  [CASE_END, POLL_END, 'Consensus polls settle the gray zones.'],
  [POLL_END, DURATION, 'Free for the entire eye-care ecosystem.'],
];

/* ═══════════ detailed cursor keyframes ═══════════
   Each move: travel from the previous keyframe's position during [start,end],
   then dwell, press (clickAt), ripple, and a narrated label. All pure in t. */
interface CursorMove {
  x: number;          // % of card
  y: number;          // % of card
  start: number;
  end: number;
  clickAt?: number;   // press+ripple moment (ms, absolute)
  label?: string;     // narration pill shown after arrival
  labelSide?: 'left' | 'right';
}
const CURSOR_MOVES: CursorMove[] = [
  { x: 68, y: 23.5, start: 5400, end: 6250, clickAt: 6350, label: 'Open Peer Consults', labelSide: 'left' },
  { x: 30, y: 30, start: 6500, end: 7200, label: '2nd opinion', labelSide: 'right' },
  { x: 46.5, y: 62.5, start: 10_800, end: 11_900, clickAt: 12_000, label: 'Vote: monitor & review', labelSide: 'right' },
];
const CURSOR_FROM = { x: 54, y: 78 };

const cursorAt = (t: number) => {
  /* Gap-aware: between moves, `move` stays on the PREVIOUS move so its press,
     ripple and label windows keep rendering (and opacity never flickers). */
  let prev = { ...CURSOR_FROM };
  for (let i = 0; i < CURSOR_MOVES.length; i++) {
    const m = CURSOR_MOVES[i];
    if (t <= m.start) {
      return { ...prev, move: i === 0 ? m : CURSOR_MOVES[i - 1], travel: i === 0 ? 0 : 1 };
    }
    if (t <= m.end) {
      const p = easeInOutCubic(phase(t, m.start, m.end));
      return { x: prev.x + (m.x - prev.x) * p, y: prev.y + (m.y - prev.y) * p, move: m, travel: p };
    }
    prev = { x: m.x, y: m.y };
  }
  return { ...prev, move: CURSOR_MOVES[CURSOR_MOVES.length - 1], travel: 1 };
};

const cursorVisibleAt = (t: number) =>
  CURSOR_MOVES.some((m) => t >= m.start - 260 && t <= m.end + (m.label ? 1500 : 700));

/* ---------- micro helpers (all pure in t) ---------- */
function clampLocal(v: number) { return Math.min(Math.max(v, 0), 1); }

function enterStyleLocal(t: number, start: number, end: number, dist = 12) {
  const p = easeOutCubic(phase(t, start, end));
  return { opacity: p, transform: `translateY(${(1 - p) * dist}px)` };
}

/** Word-slam style: easeOutBack rise + de-blur (blur driver clamped ≥0). */
function slamStyle(t: number, start: number, end: number, rise = 26, blurPx = 8) {
  const p = easeOutBack(phase(t, start, end));
  const blurP = easeOutCubic(phase(t, start, end));
  return {
    opacity: clampLocal(p),
    transform: `translateY(${(1 - Math.min(p, 1)) * rise}px)`,
    filter: `blur(${Math.max(0, (1 - blurP)) * blurPx}px)`,
  };
}

/** Punchline rise helper (brand rows cascade 120/260/420ms apart). */
function riseStyle(t: number, at: number, dist = 20) {
  const p = easeOutCubic(phase(t, at, at + 440));
  return { opacity: p, transform: `translateY(${(1 - p) * dist}px)` };
}

interface HeroLaunchBannerProps {
  onEnterApp?: (destination?: 'feed' | 'gallery' | 'groups' | 'doctors') => void;
}

/**
 * Page-level clock epoch: the FIRST mount anchors t=0 (visitors start on the
 * hook), and any later remount RESUMES the global phase instead of restarting
 * — parents that re-mount children during DB hydration batches can no longer
 * reset the story. Scenes stay pure functions of t.
 */
let pageEpoch: number | null = null;

export const HeroLaunchBanner: React.FC<HeroLaunchBannerProps> = ({ onEnterApp }) => {
  const reduced = useMemo(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
    [],
  );
  const [inView, setInView] = useState(!reduced);
  const [tState, setTState] = useState(0);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Pause the clock while the card is scrolled out of view (CPU kindness).
  useEffect(() => {
    if (reduced || !cardRef.current) return;
    const io = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.15 },
    );
    io.observe(cardRef.current);
    return () => io.disconnect();
  }, [reduced]);

  // rAF loop on the global epoch clock (remount-proof, delta-free).
  useEffect(() => {
    if (!inView || reduced) return;
    if (pageEpoch === null) pageEpoch = performance.now();
    const epoch = pageEpoch;
    let raf = 0;
    const tick = () => {
      setTState((performance.now() - epoch) % DURATION);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced]);
  const t = reduced ? 15_600 : tState; // reduced motion → hold the lockup

  /* ---- derived scene state (all pure in t) ---- */
  const wipeP = easeInOutCubic(phase(t, HOOK_END, WIPE_END));
  const caseIn = easeOutBack(phase(t, WIPE_END - 150, WIPE_END + 620));
  const pollIn = easeOutBack(phase(t, CASE_END, CASE_END + 640));
  const punchP = easeOutCubic(phase(t, POLL_END, POLL_END + 460));
  const irisGhost = phase(t, POLL_END + 900, POLL_END + 2600);
  const readout = typedText(t, 700, 1900, 'ANTERIOR OCT · CENTRAL CLEARANCE 240 µm');
  const hookOut = phase(t, HOOK_END - 350, HOOK_END + 100); // ghost bubbles exit before the wipe

  const metricA = tickNumber(t, 4400, 5300, 0, 240);
  const metricB = tickNumber(t, 4700, 5600, 0, 45);
  const metricC = tickNumber(t, 5000, 5900, 0, 165) / 10;

  const consultTab = phase(t, 6350, 6500) >= 1; // flips after the press lands
  const voteRing = phase(t, 12_000, 12_500);
  const yourVote = phase(t, 12_500, 12_900);
  const burstP = phase(t, 12_500, 13_300); // check burst from the chosen radio
  const toastIn = easeOutCubic(phase(t, 12_800, 13_160));
  const toastOut = 1 - phase(t, 13_160, 13_360);
  const kineticP = easeOutBack(phase(t, 13_380, 13_660));
  const kineticOut = phase(t, 13_900, 14_100); // fades under the rising punch scrim

  /* caption beat lookup (pure) */
  const beatIdx = CAPTION_BEATS.findIndex(([s, e]) => t >= s && t < e);
  const captionBeat = CAPTION_BEATS[beatIdx >= 0 ? beatIdx : CAPTION_BEATS.length - 1];
  const captionP = easeOutCubic(phase(t, captionBeat[0], captionBeat[0] + 400));

  /* cursor state */
  const cursor = cursorAt(t);
  const cursorOn = !reduced && cursorVisibleAt(t);
  const cursorAppear = easeOutCubic(phase(t, cursor.move.start - 260, cursor.move.start))
    * (1 - phase(t, 13_100, 13_400)); // gentle exit after the last label beat
  const clickP = cursor.move.clickAt ? easeOutCubic(phase(t, cursor.move.clickAt, cursor.move.clickAt + 340)) : 0;
  const pressP = cursor.move.clickAt ? phase(t, cursor.move.clickAt, cursor.move.clickAt + 280) : 0;
  const pressScale = 1 - 0.16 * Math.sin(Math.PI * Math.min(pressP, 1)); // down → back
  const labelP = cursor.move.label ? easeOutCubic(phase(t, cursor.move.end + 100, cursor.move.end + 500)) : 0;

  /* scene layer opacities — B hands off to C (no peeking edges), C clears before the loop wrap */
  const caseOut = phase(t, CASE_END - 60, CASE_END + 300);
  const wrapOut = phase(t, 17_450, 17_750); // hidden under the punch scrim — invisible to the viewer
  const sceneAOpacity = 1 - wipeP;
  const sceneBOpacity = Math.min(phase(t, WIPE_END - 120, WIPE_END + 320), 1) * (1 - caseOut);
  const sceneCOpacity = Math.min(phase(t, CASE_END - 60, CASE_END + 300), 1) * (1 - wrapOut);
  const sceneDOpacity = punchP;

  /* ambient drift (non-looping periods — the frame breathes during holds) */
  const drift1 = Math.sin(t / 2600) * 26;
  const drift2 = Math.cos(t / 3400) * 22;
  const breathe = 1 + Math.sin(t / 420) * 0.05;

  return (
    <div
      ref={cardRef}
      className="relative w-full aspect-[4/5] sm:aspect-[16/11] lg:aspect-[16/12] rounded-3xl overflow-hidden border border-neutral-200/90 dark:border-neutral-800 thin-glow-border bg-white dark:bg-[#101017] shadow-2xl shadow-neutral-900/10 dark:shadow-black/60"
      aria-label="FocusLinks launch film — the network in 18 seconds (animated)"
    >
      {/* crown light strip — same recipe as the left-column badge */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/3 h-[2px] bg-gradient-to-r from-transparent via-blue-500 to-transparent z-30" />

      {/* ══════ cinematic atmosphere — behind every scene ══════ */}
      <div className="absolute inset-0 pointer-events-none z-0" aria-hidden>
        {/* drifting accent glows */}
        <div
          className="absolute -top-[22%] left-[16%] h-[62%] w-[58%] rounded-full bg-blue-500/20 dark:bg-blue-600/25 blur-[90px]"
          style={{ transform: `translate(${drift1}px, ${drift2 * 0.6}px) scale(${breathe})` }}
        />
        <div
          className="absolute bottom-[-18%] right-[-8%] h-[55%] w-[50%] rounded-full bg-indigo-500/14 dark:bg-indigo-600/20 blur-[100px]"
          style={{ transform: `translate(${drift2}px, ${drift1 * 0.5}px)` }}
        />
        {/* blueprint grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:36px_36px] hidden dark:block" />
        <div className="absolute inset-0 bg-[radial-gradient(#80808009_1.5px,transparent_1.5px)] [background-size:24px_24px] dark:hidden" />
        {/* vignette — gentle in light, cinematic in dark */}
        <div className="absolute inset-0 dark:hidden" style={{ background: 'radial-gradient(125% 95% at 50% 42%, transparent 55%, rgba(15,23,42,0.10) 100%)' }} />
        <div className="absolute inset-0 hidden dark:block" style={{ background: 'radial-gradient(125% 95% at 50% 42%, transparent 52%, rgba(0,0,0,0.5) 100%)' }} />
      </div>

      {/* ══════════ SCENE A · HOOK — iris, scan line, word slam, pain bubbles ══════════ */}
      <div className="absolute inset-0 z-10" style={{ opacity: sceneAOpacity, transform: `translateY(${-wipeP * 46}px)` }} aria-hidden={sceneAOpacity < 0.5}>
        {/* Iris — rotating spokes + pupil, loop-safe (0..360° over one loop) */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="relative w-[62%] max-w-[420px] aspect-square rounded-full"
            style={{
              transform: `rotate(${(t / DURATION) * 360}deg)`,
              background: 'conic-gradient(from 0deg, rgba(59,130,246,0.28), rgba(99,102,241,0.12), rgba(14,165,233,0.28), rgba(99,102,241,0.12), rgba(59,130,246,0.28))',
            }}
          >
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="absolute left-1/2 top-1/2 origin-top rounded-full bg-gradient-to-b from-blue-500/50 to-transparent"
                style={{ width: '2.5px', height: '46%', transform: `translateX(-50%) rotate(${i * 30}deg)` }}
              />
            ))}
            <div className="absolute inset-[26%] rounded-full bg-white dark:bg-[#101017] shadow-[0_0_60px_rgba(59,130,246,0.35)]" />
            <div className="absolute inset-[44%] rounded-full bg-gradient-to-br from-blue-600 to-indigo-700" />
            <div className="absolute inset-[47.5%] rounded-full bg-gradient-to-br from-blue-800 to-indigo-950 dark:from-neutral-950 dark:to-black" />
            <div className="absolute left-[38%] top-[36%] h-[9%] w-[9%] rounded-full bg-white/70 blur-[1px]" />
          </div>
        </div>

        {/* Slit-lamp scan line (hook window only) */}
        {t < HOOK_END + 500 && (
          <div
            className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-sky-400/80 to-transparent shadow-[0_0_18px_rgba(56,189,248,0.8)]"
            style={{ top: `${10 + easeInOutCubic(phase(t, 150, HOOK_END)) * 80}%`, opacity: 0.9 - 0.9 * phase(t, HOOK_END - 250, HOOK_END + 450) }}
          />
        )}

        {/* ghost pain-point bubbles — the problem, on screen while attention peaks */}
        {t < HOOK_END + 150 && (
          <>
            {[
              { text: 'Consults take a week…', x: 6, y: 26, w: 'w-[38%]', phase: 0 },
              { text: 'Cases stuck in DMs…', x: 58, y: 18, w: 'w-[34%]', phase: 1.9 },
            ].map((b) => (
              <div
                key={b.text}
                className={`absolute ${b.w} min-w-max max-w-[80%] hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.07] border border-neutral-200/70 dark:border-white/10 backdrop-blur-md shadow-lg`}
                style={{
                  left: `${b.x}%`,
                  top: `${b.y + Math.sin(t / 520 + b.phase) * 1.4}%`,
                  opacity: Math.min(easeOutCubic(phase(t, 400 + b.phase * 150, 900 + b.phase * 150)), 1 - hookOut),
                  transform: `translateY(${Math.sin(t / 520 + b.phase) * 5}px)`,
                }}
              >
                <MessageSquare className="h-3 w-3 text-blue-500/70" />
                <span className="text-[10.5px] font-bold text-neutral-600 dark:text-neutral-300 truncate">{b.text}</span>
              </div>
            ))}
          </>
        )}

        {/* Mono readout (typed, blur-in) */}
        <div
          className="absolute top-[6.5%] left-1/2 -translate-x-1/2 w-max max-w-[92%] px-3 py-1.5 rounded-lg bg-neutral-950/85 dark:bg-black/70 border border-sky-400/30 backdrop-blur-sm"
          style={slamStyle(t, 450, 1050, 10, 5)}
        >
          <span className="font-mono text-[10px] sm:text-xs tracking-widest text-sky-300/90 whitespace-nowrap">
            {readout}
            <span className="inline-block w-[1px] h-[1em] align-middle bg-sky-300/80 animate-pulse ml-0.5" />
          </span>
        </div>

        {/* Headline slam — product-truth line (the H1 tagline stays in the left column) */}
        <div className="absolute bottom-[9.5%] left-0 right-0 px-[5%] text-center">
          <div
            className="inline-flex items-center gap-2 mb-2.5 px-2.5 py-1 rounded-full bg-white/85 dark:bg-white/[0.06] border border-neutral-200/70 dark:border-white/10 backdrop-blur-sm"
            style={riseStyle(t, 250, 8)}
          >
            <Sparkles className="h-3 w-3 text-blue-500" />
            <span className="text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-[0.22em] text-neutral-500 dark:text-neutral-400">The launch film · 18 seconds</span>
          </div>
          <h2 className="font-black tracking-tight text-neutral-900 dark:text-white leading-[1.06] text-[clamp(1.5rem,4.6vw,2.6rem)]">
            {['Cases.', 'Polls.', 'Circles.', 'One network.'].map((word, i) => (
              <span
                key={word}
                className="inline-block mr-[0.24em] bg-gradient-to-br from-blue-600 via-indigo-600 to-sky-500 dark:from-blue-400 dark:via-indigo-300 dark:to-sky-400 bg-clip-text text-transparent"
                style={slamStyle(t, 900 + i * 160, 1220 + i * 160)}
              >
                {word}
              </span>
            ))}
          </h2>
        </div>
      </div>

      {/* ══════════ SCENE B · CASE, LIVE — browser chrome + the real feed ══════════ */}
      <div className="absolute inset-0 z-10" style={{ opacity: sceneBOpacity }} aria-hidden={sceneBOpacity < 0.5}>
        <div
          className="absolute inset-x-[5%] top-[6%] bottom-[13%] rounded-2xl bg-neutral-50 dark:bg-[#15151d] border border-neutral-200/90 dark:border-neutral-800 shadow-[0_32px_80px_-24px_rgba(15,23,42,0.35)] dark:shadow-[0_40px_100px_-24px_rgba(0,0,0,0.8)] overflow-hidden"
          style={{ transform: `scale(${0.94 + 0.06 * caseIn}) translateY(${(1 - caseIn) * 18}px)` }}
        >
          {/* browser bar — traffic lights + URL pill (the "real product" tell) */}
          <div className="px-2.5 sm:px-3 py-2 border-b border-neutral-200/80 dark:border-neutral-800/80 bg-white dark:bg-[#181822] flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </div>
            <div className="flex-1 min-w-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-800/70 border border-neutral-200/60 dark:border-neutral-700/60">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="font-mono text-[9.5px] sm:text-[10.5px] text-neutral-500 dark:text-neutral-400 truncate">focuslinks.in/cases/anterior-oct</span>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-neutral-300 dark:text-neutral-600 shrink-0">
              <Minus className="h-3 w-3" />
              <Square className="h-2.5 w-2.5" />
              <X className="h-3 w-3" />
            </div>
          </div>

          {/* app tabs — wordmark hides on mobile so all three tabs fit */}
          <div className="px-2.5 sm:px-3 py-2 bg-white dark:bg-[#181822] border-b border-neutral-200/80 dark:border-neutral-800/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 shrink-0">
              <div className="h-6 w-6 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
                <Eye className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="hidden sm:inline text-[11px] font-extrabold text-neutral-900 dark:text-white tracking-tight">FocusLinks</span>
            </div>
            <div className="flex items-center rounded-lg bg-neutral-100 dark:bg-neutral-800/80 p-0.5 overflow-hidden">
              {TABS.map((tab, i) => (
                <button
                  key={tab}
                  tabIndex={-1}
                  className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[10.5px] font-bold whitespace-nowrap transition-colors ${
                    (tab === 'Case Discussion' && !consultTab) || (tab === 'Specialty Circle' && consultTab)
                      ? 'bg-white dark:bg-neutral-700 text-blue-600 dark:text-blue-300 shadow-sm'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  <span className="sm:hidden">{['Cases', 'Poll', 'Circle'][i]}</span>
                  <span className="hidden sm:inline">{tab}</span>
                </button>
              ))}
            </div>
          </div>

          {/* content: case card → peer consults */}
          <div className="p-3 sm:p-4 space-y-3 relative">
            <div
              className="rounded-xl bg-white dark:bg-[#1b1b24] border border-neutral-200/80 dark:border-neutral-800 p-3 sm:p-3.5"
              style={enterStyleLocal(t, WIPE_END + 450, WIPE_END + 1050)}
            >
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">FL</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">Founding Member</span>
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                  </div>
                  <div className="text-[10.5px] text-neutral-500 dark:text-neutral-400 truncate">Case Discussion · de-identified anterior-segment OCT</div>
                </div>
                <span className="hidden min-[420px]:inline-flex ml-auto items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 whitespace-nowrap shrink-0">✓ De-Identified</span>
                <span className="inline-flex min-[420px]:hidden ml-auto items-center justify-center h-6 w-6 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2.5 text-[11px] sm:text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                Anterior OCT attached — clearance reading below. Second opinions welcome.
              </p>
              {/* metric chips ticking */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[
                  { v: metricA, unit: 'µm', tone: 'text-blue-600 dark:text-blue-300' },
                  { v: metricB, unit: 'µm', tone: 'text-indigo-600 dark:text-indigo-300' },
                  { v: metricC, unit: 'mm', tone: 'text-sky-600 dark:text-sky-300' },
                ].map((m, i) => (
                  <span key={i} className={`px-2 py-1 rounded-lg bg-blue-500/8 dark:bg-blue-400/10 border border-blue-500/20 font-mono text-[10.5px] font-bold ${m.tone}`}>
                    {m.v}{m.unit}
                  </span>
                ))}
                <ScanLine className="h-4 w-4 text-sky-500/80 self-center" />
              </div>
            </div>

            {/* peer recommendation (lands after the tab tap — cause & effect) */}
            <div
              className="rounded-xl bg-white dark:bg-[#1b1b24] border border-indigo-500/30 dark:border-indigo-400/30 p-3 relative overflow-hidden"
              style={enterStyleLocal(t, 7000, 7700)}
            >
              <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-gradient-to-b from-indigo-500 to-blue-500" />
              <div className="flex items-center gap-2">
                <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-300">Peer recommendation</span>
                <span className="ml-auto text-[10px] font-bold text-neutral-400">2nd opinion · verified</span>
              </div>
              <p className="mt-1.5 text-[11px] sm:text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                Consensus pathway: monitor clearance, review at 3 weeks.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════ SCENE C · CONSENSUS POLL (+ vote payoff) ══════════ */}
      <div className="absolute inset-0 z-10" style={{ opacity: sceneCOpacity }} aria-hidden={sceneCOpacity < 0.5}>
        <div
          className="absolute inset-x-[8%] top-[9%] bottom-[15%] rounded-2xl bg-neutral-50 dark:bg-[#15151d] border border-neutral-200/90 dark:border-neutral-800 shadow-[0_32px_80px_-24px_rgba(15,23,42,0.35)] dark:shadow-[0_40px_100px_-24px_rgba(0,0,0,0.8)] p-4 sm:p-5 overflow-hidden"
          style={{ transform: `scale(${0.94 + 0.06 * pollIn}) translateY(${(1 - pollIn) * 18}px)` }}
        >
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-500" />
            <span className="text-xs font-black text-neutral-900 dark:text-white tracking-tight">Consensus Poll</span>
            <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/25">live</span>
          </div>
          <p className="mt-2 text-sm sm:text-base font-bold text-neutral-800 dark:text-neutral-100 leading-snug">
            Anterior chamber clearance at 240 µm — next step?
          </p>
          <div className="mt-3 space-y-2 relative">
            {POLL_OPTIONS.map((opt, i) => {
              const chosen = i === 1;
              const ringP = chosen ? voteRing : 0;
              return (
                <div
                  key={opt}
                  className={`relative flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                    chosen && voteRing > 0
                      ? 'border-blue-500 bg-blue-500/10 dark:border-blue-400 dark:bg-blue-400/10'
                      : 'border-neutral-200/90 dark:border-neutral-700/80 bg-white dark:bg-[#1b1b24]'
                  }`}
                  style={enterStyleLocal(t, CASE_END + 550 + i * 220, CASE_END + 1050 + i * 220)}
                >
                  <span
                    className={`h-4.5 w-4.5 shrink-0 rounded-full flex items-center justify-center border-2 ${
                      chosen && voteRing > 0 ? 'border-blue-500 dark:border-blue-400' : 'border-neutral-300 dark:border-neutral-600'
                    }`}
                    style={chosen && voteRing > 0 ? { boxShadow: `0 0 0 ${ringP * 6}px rgba(59,130,246,0.18)` } : undefined}
                  >
                    {chosen && voteRing >= 1 && <Check className="h-3 w-3 text-blue-500 dark:text-blue-400" />}
                  </span>
                  <span className="text-[11px] sm:text-xs font-semibold text-neutral-700 dark:text-neutral-200">{opt}</span>
                  {chosen && yourVote > 0 && (
                    <span
                      className="ml-auto text-[10px] font-black text-blue-600 dark:text-blue-300 whitespace-nowrap"
                      style={{ opacity: yourVote, transform: `translateX(${(1 - yourVote) * 8}px)` }}
                    >
                      your vote
                    </span>
                  )}
                  {/* check burst — cause & effect at the click point */}
                  {chosen && burstP > 0 && burstP < 1 && (
                    <>
                      {[0, 1, 2, 3, 4].map((k) => {
                        const ang = -90 + k * 55;
                        const dist = 6 + easeOutCubic(burstP) * 22;
                        return (
                          <span
                            key={k}
                            className="absolute left-[13px] top-1/2 z-10"
                            style={{
                              transform: `translate(-50%,-50%) rotate(${ang}deg) translateY(-${dist}px)`,
                              opacity: (1 - burstP) * 0.9,
                            }}
                          >
                            <Check className="h-2.5 w-2.5 text-blue-500" strokeWidth={3} />
                          </span>
                        );
                      })}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 hidden sm:flex items-center gap-1.5 text-[10.5px] text-neutral-400 dark:text-neutral-500">
            <Users className="h-3.5 w-3.5" />
            <span>Every vote attributed to a verified member.</span>
          </div>

          {/* vote-recorded toast (SceneToast recipe, compressed) */}
          <div
            className="absolute bottom-3 right-3 z-20 flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-900/95 dark:bg-black/85 border border-white/10 shadow-2xl backdrop-blur"
            style={{ opacity: Math.min(toastIn, toastOut), transform: `translateY(${(1 - toastIn) * 12}px)` }}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-[10.5px] font-bold text-white">Vote recorded · attributed</span>
          </div>
        </div>

        {/* KineticBeat pill — the beat's big line, pop-and-settle */}
        <div
          className="absolute left-1/2 -translate-x-1/2 bottom-[15.5%] z-20 max-w-[88%] flex items-center gap-2.5 px-4 py-2 rounded-xl bg-neutral-950/95 dark:bg-black/90 border border-white/10 backdrop-blur-md shadow-2xl"
          style={{ opacity: clampLocal(kineticP) * (1 - kineticOut), transform: `translateX(-50%) translateY(${(1 - Math.min(kineticP, 1)) * 14}px) scale(${0.94 + Math.min(kineticP, 1) * 0.06})` }}
        >
          <span className="h-6 w-1 rounded-full bg-gradient-to-b from-blue-500 to-indigo-500 shrink-0" />
          <span className="text-[clamp(0.9rem,2.6vw,1.35rem)] font-black tracking-tight text-white truncate">The gray zone, settled.</span>
        </div>
      </div>

      {/* ══════════ SCENE D · PUNCHLINE TAKEOVER (dims scene C under a blur scrim) ══════════ */}
      <div className="absolute inset-0 z-20" style={{ opacity: sceneDOpacity }} aria-hidden={sceneDOpacity < 0.5}>
        {/* dim + focus-pull scrim over the still-visible poll scene */}
        <div
          className="absolute inset-0 bg-white/70 dark:bg-[#08080d]/85"
          style={{ backdropFilter: `blur(${punchP * 5}px)`, WebkitBackdropFilter: `blur(${punchP * 5}px)` }}
        />
        {/* iris ghost returns behind the lockup (loop-safe hand-off to scene A) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ opacity: irisGhost * 0.45 }}>
          <div
            className="w-[58%] max-w-[400px] aspect-square rounded-full"
            style={{
              transform: `rotate(${(t / DURATION) * 360}deg)`,
              background: 'conic-gradient(from 0deg, rgba(59,130,246,0.22), rgba(99,102,241,0.1), rgba(14,165,233,0.22), rgba(99,102,241,0.1), rgba(59,130,246,0.22))',
            }}
          />
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-[6%]">
          <div
            className="relative h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-400 flex items-center justify-center shadow-lg shadow-blue-500/25"
            style={riseStyle(t, POLL_END + 120, 14)}
          >
            <Eye className="h-6 w-6 sm:h-7 sm:w-7 text-white" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#101017]" />
          </div>
          <div className="mt-3 font-black tracking-tight text-neutral-900 dark:text-white text-[clamp(1.5rem,4.6vw,2.5rem)]" style={riseStyle(t, POLL_END + 120)}>
            focuslinks.in
          </div>
          <div className="mt-1.5 text-[13px] sm:text-base font-bold text-neutral-600 dark:text-neutral-300" style={riseStyle(t, POLL_END + 260)}>
            Free for verified eye-care professionals
          </div>
          <div
            className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30"
            style={riseStyle(t, POLL_END + 380, 10)}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">FL-1234-OD · Verified</span>
          </div>
          {onEnterApp && (
            <button
              onClick={() => onEnterApp('feed')}
              tabIndex={punchP >= 1 ? 0 : -1}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-extrabold shadow-lg shadow-blue-600/30 transition-transform hover:scale-[1.02] active:scale-[0.98]"
              style={riseStyle(t, POLL_END + 500, 12)}
            >
              <span>Open the network</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* ══════════ floating satellite (inside the card — no page overlap) ══════════ */}
      <div
        className="absolute top-[2%] right-[3%] hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1c1c26]/95 border border-neutral-200/90 dark:border-neutral-700 shadow-lg backdrop-blur-md text-[10.5px] font-bold text-neutral-700 dark:text-neutral-200 z-20"
        style={{ opacity: sceneBOpacity }}
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        Chairside Peer Consults
      </div>

      {/* ══════════ THE cursor — detailed keyframes: travel, press, ripple, tilt, label ══════════ */}
      {cursorOn && (
        <div className="absolute z-40 pointer-events-none" style={{ left: `${cursor.x}%`, top: `${cursor.y}%`, opacity: cursorAppear }}>
          {/* click ripple — bell-curve opacity, exactly like chrome's TapCursor (bug-fixed) */}
          {clickP > 0 && clickP < 1 && (
            <span
              className="absolute -top-5 -left-5 h-11 w-11 rounded-full bg-blue-500/25"
              style={{ transform: `scale(${0.4 + clickP * 1.5})`, opacity: clickP * (1 - clickP) * 3.2 }}
            />
          )}
          {/* press-down + travel tilt + settle */}
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 sm:h-6 sm:w-6 drop-shadow-lg"
            style={{ transform: `rotate(-12deg) scale(${pressScale}) rotate(${cursor.travel > 0 && cursor.travel < 1 ? 6 : 0}deg)` }}
          >
            <path d="M5.5 3.2L19 11.4l-6.1 1.1-2.6 5.9z" fill="white" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          {/* narration pill — anchored inward so it never escapes the card */}
          {cursor.move.label && labelP > 0 && (
            <span
              className={`absolute top-4 whitespace-nowrap px-2 py-1 rounded-lg bg-neutral-950/90 dark:bg-black/85 border border-white/10 shadow-xl backdrop-blur text-[10px] font-bold text-white ${cursor.move.labelSide === 'left' ? 'right-4' : 'left-4'}`}
              style={{ opacity: labelP, transform: `translateX(${(1 - labelP) * 8}px)` }}
            >
              {cursor.move.label}
            </span>
          )}
        </div>
      )}

      {/* ══════════ caption strip = the voiceover script (keyed, per-beat choreography) ══════════ */}
      <div className="absolute bottom-0 inset-x-0 z-30 px-3 sm:px-4 py-2.5 bg-white/75 dark:bg-black/50 backdrop-blur-md border-t border-neutral-200/70 dark:border-neutral-800/70 flex items-center gap-2.5">
        <span className="h-4 w-1 rounded-full bg-blue-500 shrink-0" style={{ opacity: captionP }} />
        <span key={beatIdx} className="min-w-0 text-[11px] sm:text-xs font-bold text-neutral-600 dark:text-neutral-300 truncate" style={{ opacity: captionP, transform: `translateX(${(1 - captionP) * 6}px)` }}>
          {captionBeat[2]}
        </span>
        <span className="shrink-0 ml-auto flex items-center gap-1">
          {(['A', 'B', 'C', 'D'] as const).map((s, i) => {
            const active =
              (s === 'A' && t < WIPE_END) || (s === 'B' && t >= WIPE_END && t < CASE_END) ||
              (s === 'C' && t >= CASE_END && t < POLL_END) || (s === 'D' && t >= POLL_END);
            const done =
              (s === 'A' && t >= WIPE_END) || (s === 'B' && t >= CASE_END) || (s === 'C' && t >= POLL_END);
            return (
              <span
                key={s}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  active ? 'w-5 bg-gradient-to-r from-blue-500 to-indigo-500' : done ? 'w-1.5 bg-blue-500/45 dark:bg-blue-400/45' : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'
                }`}
                aria-label={`Scene ${i + 1}`}
              />
            );
          })}
        </span>
      </div>
    </div>
  );
};
