import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadProgressMap,
  saveProgressEntry,
  type FocusCastEpisode
} from './focuscast';

const RATES = [1, 1.25, 1.5, 2] as const;

export interface PodcastPlayer {
  current: FocusCastEpisode | null;
  playing: boolean;
  loading: boolean;
  failed: boolean;
  time: number;
  duration: number;
  rate: number;
  toggleEpisode: (ep: FocusCastEpisode) => void;
  pause: () => void;
  resume: () => void;
  seek: (sec: number) => void;
  skip: (deltaSec: number) => void;
  cycleRate: () => void;
  stop: () => void;
}

/**
 * Owns the single <audio> element for the Focus Cast library.
 * - Persists listen position to localStorage (resume where you left off).
 * - Streams real MP3s from the FocusCast repo (no CORS needed for media elements).
 * - Exposes MediaSession metadata so OS media keys / lockscreen work.
 */
export const usePodcastPlayer = (): PodcastPlayer => {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [current, setCurrent] = useState<FocusCastEpisode | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<number>(1);

  const pendingSeekRef = useRef<number | null>(null);
  const lastSaveRef = useRef(0);

  /* keep a ref-copy of current for stable listeners */
  const currentRef = useRef<FocusCastEpisode | null>(null);
  currentRef.current = current;

  /** Lazily create the single <audio> element — never during render. */
  const getAudio = useCallback((): HTMLAudioElement | null => {
    if (!audioRef.current && typeof Audio !== 'undefined') {
      const el = new Audio();
      el.preload = 'none';
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  /* wire element listeners once (element is created inside this effect) */
  useEffect(() => {
    const audio = getAudio();
    if (!audio) return;

    const onTime = () => setTime(audio.currentTime);
    const onMeta = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      if (pendingSeekRef.current != null) {
        const raw = pendingSeekRef.current;
        pendingSeekRef.current = null;
        if (Number.isFinite(raw) && Number.isFinite(audio.duration)) {
          const target = Math.min(raw, Math.max(0, audio.duration - 3));
          if (target > 0) audio.currentTime = target;
        }
      }
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onWaiting = () => setLoading(true);
    const onReady = () => setLoading(false);
    const onEnded = () => {
      setPlaying(false);
      setLoading(false);
      // Read the episode through the ref — the listener is registered once,
      // so `current` from the first render would be stale here.
      const ep = currentRef.current;
      const d = Number.isFinite(audio.duration) ? audio.duration : 0;
      if (ep) saveProgressEntry(ep.id, d, d);
    };
    const onError = () => {
      setLoading(false);
      setPlaying(false);
      setFailed(true);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onReady);
    audio.addEventListener('canplay', onReady);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onReady);
      audio.removeEventListener('canplay', onReady);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getAudio]);

  /* progress save inside onTime uses currentRef (fresh), patch: attach separate interval-free listener */
  useEffect(() => {
    const audio = getAudio();
    if (!audio) return;
    const onTime = () => {
      const ep = currentRef.current;
      if (!ep) return;
      const now = Date.now();
      if (now - lastSaveRef.current > 5000 && audio.duration > 0) {
        lastSaveRef.current = now;
        saveProgressEntry(ep.id, audio.currentTime, audio.duration);
      }
    };
    audio.addEventListener('timeupdate', onTime);
    return () => audio.removeEventListener('timeupdate', onTime);
  }, [getAudio]);

  const toggleEpisode = useCallback((ep: FocusCastEpisode) => {
    const audio = getAudio();
    if (!audio) return;
    setFailed(false);

    if (currentRef.current?.id === ep.id) {
      if (audio.paused) audio.play().catch(() => undefined);
      else audio.pause();
      return;
    }

    // switch episode — restore saved position if meaningful
    const saved = loadProgressMap()[ep.id];
    pendingSeekRef.current = saved && saved.pos > 20 ? saved.pos : 0;
    lastSaveRef.current = Date.now();

    audio.pause();
    audio.src = ep.url;
    audio.playbackRate = rate;
    setTime(0);
    setDuration(0);
    setCurrent(ep);
    setLoading(true);
    audio.load();
    audio.play().catch(() => setLoading(false));

    // OS-level media session polish
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: ep.title,
          artist: `Focus Cast · ${ep.series}`,
          album: `${ep.season} · Episode ${ep.episodeNo}`
        });
      }
    } catch {
      /* media session unsupported */
    }
  }, [rate, getAudio]);

  const pause = useCallback(() => audioRef.current?.pause(), []);

  const resume = useCallback(() => {
    const audio = audioRef.current;
    if (audio && currentRef.current && audio.paused) audio.play().catch(() => undefined);
  }, []);

  const seek = useCallback((sec: number) => {
    const audio = audioRef.current;
    if (!audio || !currentRef.current) return;
    const clamped = Math.max(0, Math.min(sec, audio.duration || sec));
    audio.currentTime = clamped;
    setTime(clamped);
  }, []);

  const skip = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (!audio || !currentRef.current) return;
    const next = Math.max(0, Math.min(audio.currentTime + delta, audio.duration || Infinity));
    audio.currentTime = next;
    setTime(next);
  }, []);

  const cycleRate = useCallback(() => {
    setRate((prev) => {
      const next = RATES[(RATES.indexOf(prev as (typeof RATES)[number]) + 1) % RATES.length] ?? 1;
      if (audioRef.current) audioRef.current.playbackRate = next;
      return next;
    });
  }, []);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const ep = currentRef.current;
    if (ep && audio.duration > 0) saveProgressEntry(ep.id, audio.currentTime, audio.duration);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    currentRef.current = null;
    setCurrent(null);
    setTime(0);
    setDuration(0);
    setPlaying(false);
    setLoading(false);
    setFailed(false);
  }, []);

  /* media session action handlers (best effort) */
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => resume());
      navigator.mediaSession.setActionHandler('pause', () => pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => skip(-15));
      navigator.mediaSession.setActionHandler('seekforward', () => skip(15));
    } catch {
      /* not supported */
    }
  }, [pause, resume, skip]);

  return {
    current,
    playing,
    loading,
    failed,
    time,
    duration,
    rate,
    toggleEpisode,
    pause,
    resume,
    seek,
    skip,
    cycleRate,
    stop
  };
};
