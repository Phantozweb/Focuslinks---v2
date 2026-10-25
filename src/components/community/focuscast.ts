import { BookOpen, Eye, Waves } from 'lucide-react';
import type { ComponentType } from 'react';

/**
 * Focus Cast — the real FocusLinks community audio library.
 * Catalog of narrated episodes streamed from the stromplayz/FocusCast repo.
 * Data file: /public/data/focuscast-catalog.json (fetched lazily).
 */

export interface FocusCastEpisode {
  id: string;
  seriesNo: number;
  series: string;
  seasonNo: number;
  season: string;
  episodeNo: number;
  title: string;
  description: string;
  keywords: string[];
  narration: string;
  url: string;
  durationMin: number;
  date: string;
}

export interface FocusCastCatalog {
  library: string;
  repo: string;
  updatedAt: string;
  episodeCount: number;
  episodes: FocusCastEpisode[];
}

/** Per-series artwork language (gradient tile + glyph), shared by rows and the player. */
export const SERIES_ARTWORK: Record<
  number,
  { gradient: string; icon: ComponentType<{ className?: string }>; chip: string }
> = {
  1: {
    gradient: 'from-blue-600 via-indigo-600 to-sky-500',
    icon: BookOpen,
    chip: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60'
  },
  2: {
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    icon: Eye,
    chip: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60'
  },
  3: {
    gradient: 'from-rose-500 via-red-400 to-orange-400',
    icon: Waves,
    chip: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60'
  }
};

export const artworkFor = (seriesNo: number) =>
  SERIES_ARTWORK[seriesNo] ?? SERIES_ARTWORK[1];

/** Canonical podcast code "S02E03" (season/season-episode; pair with the series name for context). */
export const epCode = (ep: { seasonNo: number; episodeNo: number }) =>
  `S${String(ep.seasonNo).padStart(2, '0')}E${String(ep.episodeNo).padStart(2, '0')}`;

/** Seconds → "24:19" or "1:02:07". */
export const fmtClock = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

/** Minutes → "31h 25m" / "30m". */
export const fmtHours = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h ${Math.round(min % 60)}m` : `${Math.round(min)}m`;

/** "Oct 2" style short date for episode meta. */
export const fmtDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
};

export interface SeriesEntry {
  seriesNo: number;
  series: string;
  episodeCount: number;
  minutes: number;
  seasons: { seasonNo: number; season: string; episodeCount: number; minutes: number }[];
}

/** Group a flat episode list into the series → seasons tree used by the browser rail. */
export const buildSeriesIndex = (episodes: FocusCastEpisode[]): SeriesEntry[] => {
  const map = new Map<number, SeriesEntry>();
  for (const ep of episodes) {
    let s = map.get(ep.seriesNo);
    if (!s) {
      s = { seriesNo: ep.seriesNo, series: ep.series, episodeCount: 0, minutes: 0, seasons: [] };
      map.set(ep.seriesNo, s);
    }
    s.episodeCount += 1;
    s.minutes += ep.durationMin;
    let t = s.seasons.find((x) => x.seasonNo === ep.seasonNo);
    if (!t) {
      t = { seasonNo: ep.seasonNo, season: ep.season, episodeCount: 0, minutes: 0 };
      s.seasons.push(t);
    }
    t.episodeCount += 1;
    t.minutes += ep.durationMin;
  }
  for (const s of map.values()) s.seasons.sort((a, b) => a.seasonNo - b.seasonNo);
  return [...map.values()].sort((a, b) => a.seriesNo - b.seriesNo);
};

/** Lazily fetch the catalog from /public (memoized — shared across views). */
let catalogPromise: Promise<FocusCastCatalog> | null = null;

export const getCatalog = (): Promise<FocusCastCatalog> => {
  if (!catalogPromise) {
    const base = import.meta.env.BASE_URL || '/';
    const url = `${base.endsWith('/') ? base : `${base}/`}data/focuscast-catalog.json`;
    catalogPromise = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error(`Catalog request failed (${res.status})`);
      return (await res.json()) as FocusCastCatalog;
    });
    catalogPromise.catch(() => {
      catalogPromise = null; // allow retry after a failure
    });
  }
  return catalogPromise;
};

/* ------------------------- listen-progress store ------------------------- */

export interface ListenProgress {
  pos: number;
  dur: number;
  at: number;
}

const PROGRESS_KEY = 'focuslinks-listen-progress-v1';

export const loadProgressMap = (): Record<string, ListenProgress> => {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ListenProgress>) : {};
  } catch {
    return {};
  }
};

export const saveProgressEntry = (id: string, pos: number, dur: number) => {
  try {
    const map = loadProgressMap();
    map[id] = { pos, dur, at: Date.now() };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable — ignore */
  }
};
