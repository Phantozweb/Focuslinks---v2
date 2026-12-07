import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, Check, Eye, MessageSquare, Users, BarChart3, ScanLine } from 'lucide-react';
import { phase, easeOutCubic, easeInOutCubic, easeOutBack, typedText, tickNumber } from './features/sceneKit';

/**
 * HeroLaunchBanner — THE one animated hero banner (coded frames, no video).
 *
 * A port of the brag launch film's storyboard onto the sceneKit frame-clock:
 * scenes are pure functions of elapsed time `t`, the clock loops at DURATION,
 * so the banner loops seamlessly and never overlaps the page. It adapts to
 * the app theme (light/dark via dark: variants) and follows the brag creative
 * laws from brag-output/brag-plan.md:
 *   - hook slams in the first ~2.8s, wipes into the real UI,
 *   - proof beats carry real product copy only (no invented people/data),
 *   - punchline lockup holds, then the loop returns to the hook frame.
 *
 * Overlap safety: every scene is an absolutely-positioned layer inside ONE
 * aspect-ratio card; only one layer is visible at a time (crossfade ≤450ms),
 * text scales with clamp(), nothing escapes the card bounds, and satellites
 * are rendered inside the card instead of overhanging it.
 *
 * Motion safety: `prefers-reduced-motion` renders the static lockup (t frozen
 * at the punchline); the clock also pauses while the card is off-screen.
 */

const DURATION = 18_000;

/* Scene windows (ms) */
const HOOK_END = 2800;
const WIPE_END = 3350;
const CASE_END = 9700;
const POLL_END = 13_800;
/* 13_800 → DURATION = punchline lockup + loop-safe iris return */

/* Cursor keyframes: {x,y} in % of the card, moving during [start,end]. */
interface CursorMove { x: number; y: number; start: number; end: number }
const cursorAt = (t: number, moves: CursorMove[], from: CursorMove) => {
  let prev = from;
  for (const m of moves) {
    if (t <= m.start) return prev;
    if (t <= m.end) {
      const p = easeInOutCubic(phase(t, m.start, m.end));
      return { x: prev.x + (m.x - prev.x) * p, y: prev.y + (m.y - prev.y) * p };
    }
    prev = m;
  }
  return prev;
};

const TABS = ['Case Discussion', 'Consensus Poll', 'Specialty Circle'] as const;

const POLL_OPTIONS = [
  'Increase steroid frequency and review in 1 week',
  'Maintain clearance & re-evaluate in 3 weeks',
  'Escalate to cornea referral for scraping',
];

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
  const t = reduced ? 15_400 : tState; // reduced motion → hold the lockup

  /* ---- derived scene state (all pure in t) ---- */
  const hookP = phase(t, 250, 1100);
  const wipeP = easeInOutCubic(phase(t, HOOK_END, WIPE_END));
  const caseIn = easeOutBack(phase(t, WIPE_END - 150, WIPE_END + 620));
  const caseOut = phase(t, CASE_END, CASE_END + 420);
  const pollIn = easeOutBack(phase(t, CASE_END, CASE_END + 640));
  const pollOut = phase(t, POLL_END, POLL_END + 420);
  const punchP = easeOutCubic(phase(t, POLL_END, POLL_END + 950));
  const irisGhost = phase(t, POLL_END + 900, POLL_END + 2600);
  const readout = typedText(t, 700, 1900, 'ANTERIOR OCT · CENTRAL CLEARANCE 240 µm');

  const metricA = tickNumber(t, 4400, 5300, 0, 240);
  const metricB = tickNumber(t, 4700, 5600, 0, 45);
  const metricC = tickNumber(t, 5000, 5900, 0, 165) / 10;

  const consultTab = phase(t, 5600, 6300) >= 1;
  const cursorMoves: CursorMove[] = [
    { x: 68, y: 23.5, start: 5600, end: 6250 },   // → "Peer Consults" tab
    { x: 30, y: 30, start: 6250, end: 6800 },     // → recommendation card
    { x: 46.5, y: 62.5, start: 11_000, end: 11_900 }, // → poll option B
  ];
  const cursorFrom: CursorMove = { x: 54, y: 76, start: 0, end: 0 };
  const cursor = cursorAt(t, cursorMoves, cursorFrom);
  const cursorVisible = (t >= 5400 && t < 7200) || (t >= 10_800 && t < 13_200);
  const voteRing = phase(t, 11_900, 12_450);
  const yourVote = phase(t, 12_450, 12_900);

  const caption =
    t < WIPE_END ? 'One network for the entire eye care ecosystem.'
      : t < CASE_END ? 'Post the case. Verified peers weigh in — chairside.'
        : t < POLL_END ? 'Consensus polls settle the gray zones.'
          : 'FocusLinks — Where Eye Care Connects · focuslinks.in';

  const sceneAOpacity = 1 - wipeP;
  const sceneBOpacity = Math.min(phase(t, WIPE_END - 120, WIPE_END + 320), 1 - caseOut) * (t < POLL_END ? 1 : 0);
  const sceneCOpacity = Math.min(phase(t, CASE_END - 60, CASE_END + 300), 1 - pollOut) * (t >= CASE_END && t < POLL_END + 420 ? 1 : 0);
  const sceneDOpacity = punchP;

  return (
    <div
      ref={cardRef}
      className="relative w-full aspect-[4/5] sm:aspect-[16/11] lg:aspect-[16/12] rounded-3xl overflow-hidden border border-neutral-200/90 dark:border-neutral-800 bg-white dark:bg-[#101017] shadow-2xl shadow-blue-900/10 dark:shadow-black/60"
      aria-label="FocusLinks launch film — Where Eye Care Connects (animated)"
    >
      {/* ══════════ SCENE A · HOOK — iris, scan line, headline slam ══════════ */}
      <div className="absolute inset-0" style={{ opacity: sceneAOpacity, transform: `translateY(${-wipeP * 46}px)` }} aria-hidden={sceneAOpacity < 0.5}>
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
                style={{
                  width: '2.5px',
                  height: '46%',
                  transform: `translateX(-50%) rotate(${i * 30}deg)`,
                }}
              />
            ))}
            <div className="absolute inset-[26%] rounded-full bg-white dark:bg-[#101017] shadow-[0_0_60px_rgba(59,130,246,0.35)]" />
            <div className="absolute inset-[44%] rounded-full bg-gradient-to-br from-blue-600 to-indigo-700" />
            <div className="absolute inset-[47.5%] rounded-full bg-neutral-950" />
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

        {/* Mono readout (typed) */}
        <div className="absolute top-[6.5%] left-1/2 -translate-x-1/2 w-max max-w-[92%] px-3 py-1.5 rounded-lg bg-neutral-950/85 dark:bg-black/70 border border-sky-400/30 backdrop-blur-sm">
          <span className="font-mono text-[10px] sm:text-xs tracking-widest text-sky-300/90 whitespace-nowrap">
            {readout}
            <span className="inline-block w-[1px] h-[1em] align-middle bg-sky-300/80 animate-pulse ml-0.5" />
          </span>
        </div>

        {/* Badge + headline slam */}
        <div className="absolute bottom-[9%] left-0 right-0 px-[6%] text-center space-y-3">
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/90 dark:bg-[#16161f]/90 border border-neutral-200/80 dark:border-neutral-700/80 shadow-sm"
            style={{ opacity: easeOutCubic(phase(t, 250, 900)), transform: `translateY(${(1 - easeOutCubic(phase(t, 250, 900))) * 10}px)` }}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-[10px] sm:text-xs font-bold text-neutral-700 dark:text-neutral-200">One Network for the Entire Eye Care Ecosystem</span>
          </div>
          <h2 className="font-black tracking-tight text-neutral-900 dark:text-white leading-[1.04] text-[clamp(1.65rem,5.2vw,2.9rem)]">
            {['Where', 'Eye Care', 'Connects.'].map((word, i) => (
              <span
                key={word}
                className="inline-block mr-[0.28em] bg-gradient-to-br from-blue-600 via-indigo-600 to-sky-500 dark:from-blue-400 dark:via-indigo-300 dark:to-sky-400 bg-clip-text text-transparent"
                style={{
                  opacity: clampLocal(phase(t, 900 + i * 190, 1290 + i * 190)),
                  transform: `translateY(${(1 - easeOutBack(phase(t, 900 + i * 190, 1290 + i * 190))) * 26}px)`,
                }}
              >
                {word}
              </span>
            ))}
          </h2>
        </div>
      </div>

      {/* ══════════ SCENE B · CASE, LIVE — the real feed window ══════════ */}
      <div className="absolute inset-0" style={{ opacity: sceneBOpacity }} aria-hidden={sceneBOpacity < 0.5}>
        <div
          className="absolute inset-x-[5%] top-[7%] bottom-[14%] rounded-2xl bg-neutral-50 dark:bg-[#15151d] border border-neutral-200/90 dark:border-neutral-800 shadow-xl overflow-hidden"
          style={{ transform: `scale(${0.94 + 0.06 * caseIn}) translateY(${(1 - caseIn) * 18}px)` }}
        >
          {/* window chrome — wordmark hides on mobile so all three tabs fit */}
          <div className="px-2.5 sm:px-3 py-2.5 border-b border-neutral-200/80 dark:border-neutral-800/80 bg-white dark:bg-[#181822] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 shrink-0">
              <div className="h-6 w-6 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
                <Eye className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="hidden xs:inline sm:inline text-[11px] font-extrabold text-neutral-900 dark:text-white tracking-tight">FocusLinks</span>
            </div>
            <div className="flex items-center rounded-lg bg-neutral-100 dark:bg-neutral-800/80 p-0.5 overflow-hidden">
              {TABS.map((tab) => (
                <button
                  key={tab}
                  tabIndex={-1}
                  className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[8.5px] sm:text-[10.5px] font-bold whitespace-nowrap transition-colors ${
                    (tab === 'Case Discussion' && !consultTab) || (tab === 'Specialty Circle' && consultTab)
                      ? 'bg-white dark:bg-neutral-700 text-blue-600 dark:text-blue-300 shadow-sm'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  {tab}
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
                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-[11px] font-black flex items-center justify-center">FL</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">Founding Member</span>
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                  </div>
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">Case Discussion · de-identified slit-lamp finding</div>
                </div>
                <span className="ml-auto text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 whitespace-nowrap">✓ De-Identified</span>
              </div>
              <p className="mt-2.5 text-[11px] sm:text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                Anterior OCT attached — clearance reading attached below. Chairside second opinions welcome.
              </p>
              {/* metric chips ticking */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[
                  { v: metricA, unit: 'µm', tone: 'text-blue-600 dark:text-blue-300' },
                  { v: metricB, unit: 'µm', tone: 'text-indigo-600 dark:text-indigo-300' },
                  { v: metricC, unit: 'mm', tone: 'text-sky-600 dark:text-sky-300' },
                ].map((m, i) => (
                  <span key={i} className={`px-2 py-1 rounded-lg bg-blue-500/8 dark:bg-blue-400/10 border border-blue-500/20 font-mono text-[10px] sm:text-[11px] font-bold ${m.tone}`}>
                    {m.v}{m.unit}
                  </span>
                ))}
                <ScanLine className="h-4 w-4 text-sky-500/80 self-center" />
              </div>
            </div>

            {/* peer recommendation (slides after tab tap) */}
            <div
              className="rounded-xl bg-white dark:bg-[#1b1b24] border border-violet-500/30 dark:border-violet-400/30 p-3 relative overflow-hidden"
              style={enterStyleLocal(t, 6800, 7700)}
            >
              <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-gradient-to-b from-violet-500 to-blue-500" />
              <div className="flex items-center gap-2">
                <MessageSquare className="h-3.5 w-3.5 text-violet-500" />
                <span className="text-[10px] font-black uppercase tracking-wider text-violet-600 dark:text-violet-300">Peer recommendation</span>
                <span className="ml-auto text-[9px] font-bold text-neutral-400">2nd opinion · verified</span>
              </div>
              <p className="mt-1.5 text-[11px] sm:text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                Follows the consensus pathway for this presentation — monitor clearance, review at 3 weeks.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════ SCENE C · CONSENSUS POLL ══════════ */}
      <div className="absolute inset-0" style={{ opacity: sceneCOpacity }} aria-hidden={sceneCOpacity < 0.5}>
        <div
          className="absolute inset-x-[8%] top-[10%] bottom-[16%] rounded-2xl bg-neutral-50 dark:bg-[#15151d] border border-neutral-200/90 dark:border-neutral-800 shadow-xl p-4 sm:p-5 overflow-hidden"
          style={{ transform: `scale(${0.94 + 0.06 * pollIn}) translateY(${(1 - pollIn) * 18}px)` }}
        >
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-500" />
            <span className="text-xs font-black text-neutral-900 dark:text-white tracking-tight">Consensus Poll</span>
            <span className="ml-auto text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/25">live</span>
          </div>
          <p className="mt-2 text-sm sm:text-base font-bold text-neutral-800 dark:text-neutral-100 leading-snug">
            Anterior chamber clearance at 240 µm — next step?
          </p>
          <div className="mt-3 space-y-2">
            {POLL_OPTIONS.map((opt, i) => {
              const chosen = i === 1;
              const ringP = chosen ? voteRing : 0;
              return (
                <div
                  key={opt}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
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
                      className="ml-auto text-[9px] font-black text-blue-600 dark:text-blue-300 whitespace-nowrap"
                      style={{ opacity: yourVote, transform: `translateX(${(1 - yourVote) * 8}px)` }}
                    >
                      your vote
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-neutral-400 dark:text-neutral-500">
            <Users className="h-3.5 w-3.5" />
            <span>Every vote attributed to a verified member.</span>
          </div>
        </div>
      </div>

      {/* ══════════ SCENE D · PUNCHLINE LOCKUP ══════════ */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-[6%]" style={{ opacity: sceneDOpacity }} aria-hidden={sceneDOpacity < 0.5}>
        {/* iris ghost returns behind the lockup (loop-safe hand-off to scene A) */}
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{ opacity: irisGhost * 0.5 }}
        >
          <div
            className="w-[58%] max-w-[400px] aspect-square rounded-full"
            style={{
              transform: `rotate(${(t / DURATION) * 360}deg)`,
              background: 'conic-gradient(from 0deg, rgba(59,130,246,0.22), rgba(99,102,241,0.1), rgba(14,165,233,0.22), rgba(99,102,241,0.1), rgba(59,130,246,0.22))',
            }}
          />
        </div>
        <div
          className="relative h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25"
          style={{ transform: `scale(${0.8 + 0.2 * easeOutBack(punchP)})` }}
        >
          <Eye className="h-6 w-6 sm:h-7 sm:w-7 text-white" />
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#101017]" />
        </div>
        <div className="mt-3 font-black tracking-tight text-neutral-900 dark:text-white text-[clamp(1.5rem,4.6vw,2.5rem)]" style={{ opacity: punchP }}>
          focuslinks.in
        </div>
        <div className="mt-1.5 text-sm sm:text-base font-bold bg-gradient-to-r from-blue-600 to-sky-500 dark:from-blue-300 dark:to-sky-300 bg-clip-text text-transparent" style={{ opacity: punchP }}>
          Where Eye Care Connects
        </div>
        <div
          className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30"
          style={{ opacity: phase(t, POLL_END + 700, POLL_END + 1300) }}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">FL-1234-OD · Verified</span>
        </div>
        {onEnterApp && (
          <button
            onClick={() => onEnterApp('feed')}
            className="mt-5 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-transform active:scale-[0.98]"
            style={{ opacity: phase(t, POLL_END + 1200, POLL_END + 1700), transform: `translateY(${(1 - easeOutCubic(phase(t, POLL_END + 1200, POLL_END + 1700))) * 12}px)` }}
          >
            Enter FocusLinks
          </button>
        )}
      </div>

      {/* ══════════ floating satellites (INSIDE the card — no page overlap) ══════════ */}
      <div className="absolute top-[3%] right-[4%] hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1c1c26]/95 border border-neutral-200/90 dark:border-neutral-700 shadow-lg backdrop-blur-md text-[10px] font-bold text-neutral-700 dark:text-neutral-200" style={{ opacity: sceneBOpacity }}>
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        Chairside Peer Consults
      </div>
      <div className="absolute bottom-[17%] left-[4%] hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1c1c26]/95 border border-neutral-200/90 dark:border-neutral-700 shadow-lg backdrop-blur-md text-[10px] font-bold text-neutral-700 dark:text-neutral-200" style={{ opacity: sceneCOpacity }}>
        <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
        Verified Professionals
      </div>

      {/* cursor (during tap beats only) */}
      {cursorVisible && (
        <div
          className="absolute z-20 pointer-events-none"
          style={{ left: `${cursor.x}%`, top: `${cursor.y}%`, opacity: 0.9 }}
        >
          <div className="h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-blue-500 dark:border-blue-300 bg-white/70 dark:bg-black/50 shadow-md" />
        </div>
      )}

      {/* caption strip = the voiceover script */}
      <div className="absolute bottom-0 inset-x-0 px-4 py-2.5 bg-white/70 dark:bg-black/45 backdrop-blur-md border-t border-neutral-200/70 dark:border-neutral-800/70 flex items-center justify-between gap-3">
        <span className="text-[11px] sm:text-xs font-semibold text-neutral-600 dark:text-neutral-300 truncate">{caption}</span>
        <span className="shrink-0 flex items-center gap-1">
          {(['A', 'B', 'C', 'D'] as const).map((s, i) => {
            const active =
              (s === 'A' && t < WIPE_END) || (s === 'B' && t >= WIPE_END && t < CASE_END) ||
              (s === 'C' && t >= CASE_END && t < POLL_END) || (s === 'D' && t >= POLL_END);
            return <span key={s} className={`h-1.5 rounded-full transition-all duration-300 ${active ? 'w-4 bg-blue-500' : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'}`} aria-label={`Scene ${i + 1}`} />;
          })}
        </span>
      </div>
    </div>
  );
};

/* ---- tiny local helpers (kept private to this file) ---- */
function clampLocal(v: number) { return Math.min(Math.max(v, 0), 1); }
function enterStyleLocal(t: number, start: number, end: number, dist = 12) {
  const p = easeOutCubic(phase(t, start, end));
  return { opacity: p, transform: `translateY(${(1 - p) * dist}px)` };
}
