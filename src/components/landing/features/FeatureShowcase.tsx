import React, { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Clapperboard } from 'lucide-react';
import { StageFrame } from './scenes/chrome';
import { SPOT_ACCENT } from './scenes/chrome';
import { PlatformScene, PLATFORM_FILM_DURATION } from './scenes/PlatformScene';

interface FeatureShowcaseProps {
  onEnterApp: (destination?: 'feed' | 'consults' | 'qa' | 'gallery' | 'groups' | 'doctors') => void;
}

/**
 * THE FILM — one continuous take. No autoplay carousel, no spot switching:
 * a single scripted film performed by the real interface with live data,
 * looping on a fixed 1280×720 canvas. The stage never changes size, so the
 * page stays exactly where it is — nothing jumps, nothing shifts.
 */

/* ---------- animated Connect / Learn / Grow headline ---------- */

const WORDS = [
  { text: 'Connect', grad: 'from-blue-600 via-blue-500 to-indigo-500', bar: 'bg-blue-500' },
  { text: 'Learn', grad: 'from-violet-600 via-violet-500 to-fuchsia-500', bar: 'bg-violet-500' },
  { text: 'Grow', grad: 'from-emerald-600 via-emerald-500 to-teal-500', bar: 'bg-emerald-500' },
] as const;

const AnimatedTriad: React.FC = () => {
  const [idx, setIdx] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % WORDS.length), 2400);
    return () => clearInterval(id);
  }, [reduced]);

  const word = WORDS[idx];

  return (
    <span className="relative inline-block align-baseline">
      <motion.span
        key={word.text}
        initial={reduced ? false : { y: '60%', opacity: 0, filter: 'blur(4px)' }}
        animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className={`inline-block bg-gradient-to-r ${word.grad} bg-clip-text text-transparent pb-1`}
      >
        {word.text}
      </motion.span>
      {/* sweeping underline */}
      <motion.span
        key={`bar-${word.text}`}
        initial={reduced ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className={`absolute left-0 right-0 -bottom-0.5 h-[3px] rounded-full origin-left ${word.bar}`}
      />
    </span>
  );
};

/* ---------- the film ---------- */

export const FeatureShowcase: React.FC<FeatureShowcaseProps> = ({ onEnterApp }) => {
  const [elapsed, setElapsed] = useState(0);
  const [inView, setInView] = useState(true);

  const elapsedRef = useRef(0);
  const sectionRef = useRef<HTMLElement | null>(null);
  const reduced = useReducedMotion();

  const accentHex = SPOT_ACCENT.blue.hex;

  // pause when off-screen so the film never burns CPU in the background
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // reduced motion: hold a fully-populated "poster" frame, no autoplay
  useEffect(() => {
    if (reduced) {
      elapsedRef.current = PLATFORM_FILM_DURATION * 0.72;
      setElapsed(elapsedRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  // master clock — one film, looping in place
  useEffect(() => {
    if (!inView || reduced) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(Math.max(now - last, 0), 80);
      last = now;
      elapsedRef.current += delta;
      if (elapsedRef.current >= PLATFORM_FILM_DURATION) {
        elapsedRef.current = 0;
      }
      setElapsed(elapsedRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced]);

  return (
    <section
      ref={sectionRef}
      id="features"
      className="py-16 sm:py-24 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 font-['Plus_Jakarta_Sans',sans-serif]"
    >
      {/* header */}
      <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-200 uppercase tracking-[0.22em] bg-neutral-100 dark:bg-white/[0.06] px-3.5 py-1.5 rounded-full border border-neutral-200/80 dark:border-white/10">
          <Clapperboard className="h-3.5 w-3.5 text-neutral-500 dark:text-neutral-400" />
          The Film
        </span>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-neutral-900 dark:text-white tracking-tight mt-4 leading-tight">
          The platform, in one take — built for eye care to <AnimatedTriad />
        </h2>
        <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 mt-4">
          One continuous film performed by the real interface with live data. It plays like a
          video because every frame is coded.
        </p>
      </div>

      {/* ======== cinema frame — pure embedded film, zero controls ======== */}
      <div className="rounded-[1.75rem] sm:rounded-[2rem] bg-[#0a0a0f] border border-neutral-800/80 shadow-2xl shadow-neutral-900/30 dark:shadow-none p-2 sm:p-4">
        <div className="rounded-[1.35rem] sm:rounded-2xl overflow-hidden">
          <StageFrame>
            <PlatformScene t={elapsed} />
          </StageFrame>
        </div>

        {/* now-playing strip — stable title bar, never changes with the film */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-2 sm:px-3 pt-3.5 pb-1">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
            </span>
            <span className="text-[10px] font-black uppercase tracking-[0.22em] text-white shrink-0">
              Now Playing
            </span>
            <span className="h-3.5 w-px bg-white/15 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-[0.18em] text-blue-400 shrink-0">
              FocusLinks
            </span>
            <span className="text-[10.5px] font-medium text-neutral-500 truncate min-w-0">
              — one network for the entire eye care ecosystem
            </span>
          </div>
          <button
            onClick={() => onEnterApp('feed')}
            style={{ boxShadow: `0 8px 24px -8px ${accentHex}66` }}
            className="px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-2 transition-all hover:scale-[1.02] cursor-pointer shrink-0 self-start sm:self-auto bg-blue-600 hover:bg-blue-500"
          >
            Enter FocusLinks
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
