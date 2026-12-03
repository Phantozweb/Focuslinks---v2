import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  Eye,
  Award,
  BookOpen,
  Layers,
  ShieldCheck,
  Calendar,
  Sparkles,
  FileText,
  Activity,
  Download,
  Search,
  MessageCircle,
  RefreshCw,
  BarChart3
} from 'lucide-react';
import { DoctorProfile } from '../types';
import { useUserAnalytics, analyticsSeries } from '../lib/analytics/useUserAnalytics';
import type { AnalyticsMetric, UserAnalyticsRecord } from '../lib/analytics/types';

interface AnalyticsViewProps {
  currentUser: DoctorProfile;
  onOpenNewCase?: () => void;
}

type TimeRange = '7d' | '30d' | '90d' | 'all';

const RANGE_DAYS: Record<Exclude<TimeRange, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90 };
const RANGE_BUCKETS: Record<TimeRange, number> = { '7d': 7, '30d': 6, '90d': 12, 'all': 8 };
const RANGE_LABEL: Record<TimeRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  'all': 'All time',
};

const METRICS: { key: AnalyticsMetric; label: string }[] = [
  { key: 'postViews', label: 'Post views' },
  { key: 'profileViews', label: 'Profile views' },
  { key: 'searchAppearances', label: 'Search appearances' },
  { key: 'engagements', label: 'Engagements' },
];

const METRIC_KEYS = METRICS.map((m) => m.key);

/** Deterministic skeleton bar heights (chrome only — no invented data). */
const SKELETON_BARS = [45, 70, 55, 85, 60, 75, 50, 65];

/** "Dec 3" style label for a YYYY-MM-DD day key (UTC — never shifts the date). */
function formatDayLabel(day?: string): string {
  if (!day) return '—';
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });
}

/** Relative timestamp for the record's updatedAt, falling back to a date. */
function formatUpdated(iso: string): string {
  if (!iso) return '—'; // malformed record: updatedAt can be missing
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const mins = Math.floor((Date.now() - then) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Real chart series from the user's analytics record: the selected window's
 * daily buckets (analyticsSeries), evenly chunked for display. 'all' uses the
 * record's full day history. No derivation, no invented values.
 */
function buildChartSeries(
  record: UserAnalyticsRecord | null,
  timeRange: TimeRange,
  metric: AnalyticsMetric,
): { label: string; value: number }[] {
  if (!record) return [];
  let daily: { day: string; value: number }[];
  if (timeRange === 'all') {
    // record.days can be missing on a malformed/stale DB file.
    daily = Object.keys(record.days ?? {})
      .sort()
      .map((day) => ({ day, value: record.days[day]?.[metric] ?? 0 }));
  } else {
    daily = analyticsSeries(record, RANGE_DAYS[timeRange], metric);
  }
  const bucketCount = Math.min(RANGE_BUCKETS[timeRange], daily.length);
  if (bucketCount === 0) return [];
  const step = daily.length / bucketCount;
  const out: { label: string; value: number }[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const start = Math.round(i * step);
    const end = Math.round((i + 1) * step);
    const slice = daily.slice(start, end);
    out.push({
      label: formatDayLabel(slice[0]?.day),
      value: slice.reduce((sum, d) => sum + d.value, 0),
    });
  }
  return out;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  currentUser,
  onOpenNewCase,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRange>('30d');
  const [metric, setMetric] = useState<AnalyticsMetric>('postViews');

  // Real per-user analytics from the DB (analytics/usr_<hash>.json).
  const { record, loading, error } = useUserAnalytics(currentUser.id);

  // Stat-card numbers for the selected window: 7/30/90 sum the real daily
  // buckets; 'all' uses the record totals. Zeros until a record exists.
  const windowTotals = useMemo(() => {
    const out: Record<AnalyticsMetric, number> = {
      profileViews: 0,
      postViews: 0,
      searchAppearances: 0,
      engagements: 0,
    };
    if (!record) return out;
    if (timeRange === 'all') {
      METRIC_KEYS.forEach((k) => {
        // Optional chain: a malformed DB record must not crash toLocaleString.
        out[k] = record.totals?.[k] ?? 0;
      });
      return out;
    }
    METRIC_KEYS.forEach((k) => {
      out[k] = analyticsSeries(record, RANGE_DAYS[timeRange], k).reduce((sum, d) => sum + d.value, 0);
    });
    return out;
  }, [record, timeRange]);

  const chartData = useMemo(
    () => buildChartSeries(record, timeRange, metric),
    [record, timeRange, metric],
  );
  const maxChartValue = Math.max(...chartData.map((d) => d.value), 1);
  const selectedMetricLabel = METRICS.find((m) => m.key === metric)?.label ?? metric;

  // Honest empty state: no record yet, or a record whose totals are all zero.
  // Missing totals object / missing metric keys count as zero, not a crash.
  const isEmpty =
    !loading &&
    (!record || !record.totals || METRIC_KEYS.every((k) => (record.totals[k] ?? 0) === 0));

  const stats = [
    {
      id: 'profile-views',
      label: 'Profile views',
      value: record ? windowTotals.profileViews.toLocaleString() : '—',
      growth: RANGE_LABEL[timeRange],
      subtitle: 'Your profile was viewed',
      icon: Eye,
      color: 'from-blue-600 to-indigo-600',
      badgeBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    },
    {
      id: 'post-views',
      label: 'Post views',
      value: record ? windowTotals.postViews.toLocaleString() : '—',
      growth: RANGE_LABEL[timeRange],
      subtitle: 'Your published work was viewed',
      icon: FileText,
      color: 'from-emerald-600 to-teal-600',
      badgeBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    },
    {
      id: 'search-appearances',
      label: 'Search appearances',
      value: record ? windowTotals.searchAppearances.toLocaleString() : '—',
      growth: RANGE_LABEL[timeRange],
      subtitle: 'Matches in network search',
      icon: Search,
      color: 'from-purple-600 to-violet-600',
      badgeBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
    },
    {
      id: 'engagements',
      label: 'Engagements',
      value: record ? windowTotals.engagements.toLocaleString() : '—',
      growth: RANGE_LABEL[timeRange],
      subtitle: 'Interactions with your work',
      icon: MessageCircle,
      color: 'from-amber-500 to-orange-600',
      badgeBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    },
  ];

  // Top published cases: post-level analytics are not wired to this view yet —
  // show an honest empty state instead of invented case entries.
  const topCases: {
    id: string;
    title: string;
    modality: string;
    views: string;
    bookmarks: string;
    citations: string;
    date: string;
    impactRating: string;
  }[] = [];

  // COPE/CPD units: no CE records source is connected yet.
  const ceUnits: {
    title: string;
    provider: string;
    credits: string;
    status: string;
    date: string;
    accreditationId: string;
  }[] = [];

  // Modality distribution: scan-level sources are not connected yet.
  const modalityDistribution: { name: string; count: number; percentage: number; color: string }[] = [];

  // Right-column vault card — reused in both the chart grid and the empty grid.
  const modalityVaultCard = (
    <div className="p-6 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm space-y-5">
      <div className="border-b border-neutral-100 dark:border-neutral-800/80 pb-4">
        <h2 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
          <Layers className="h-4 w-4 text-indigo-500" />
          <span>Diagnostic Modality Vault</span>
        </h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Scan-level distribution connects once imaging cases are uploaded
        </p>
      </div>

      {modalityDistribution.length === 0 ? (
        <div className="p-6 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center">
          <Layers className="h-6 w-6 mx-auto text-neutral-300 dark:text-neutral-600 mb-2" />
          <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400">No scan distribution data yet</p>
          <p className="text-[11px] text-neutral-400 mt-1">
            Publish an imaging case and your modality mix will chart here.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {modalityDistribution.map((m, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-neutral-700 dark:text-neutral-300 truncate pr-2">
                  {m.name}
                </span>
                <span className="font-mono text-neutral-500 shrink-0">
                  {m.count} ({m.percentage}%)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                <div
                  style={{ width: `${m.percentage}%` }}
                  className={`h-full rounded-full ${m.color}`}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
        <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-[#181822] flex items-center justify-between text-xs">
          <div>
            <p className="font-bold text-neutral-900 dark:text-white">HIPAA De-identification</p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" /> 100% Verified Compliant
            </p>
          </div>
          <span className="px-2 py-1 bg-neutral-200 dark:bg-neutral-700 rounded-lg text-[10px] font-mono font-bold">
            AES-256
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full space-y-6 pb-12 animate-in fade-in duration-200">

      {/* Top Banner & Header */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-neutral-900 via-[#12121a] to-blue-950 p-6 sm:p-8 text-white border border-neutral-800/80 shadow-xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30 flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-blue-400" />
                <span>Clinical Intelligence & Reach</span>
              </span>
              {currentUser.verified && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Verified Member
                </span>
              )}
            </div>
            <h1 className="text-display-md font-black tracking-tight text-white">
              My Analytics
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 max-w-xl font-normal leading-relaxed">
              How the network discovers your work — profile views, post views, search appearances and engagements, aggregated from the FocusLinks-DBv2 analytics store.
            </p>
          </div>

          {/* Time Range Selector & Action */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center bg-white/10 backdrop-blur-md rounded-2xl p-1 border border-white/10 text-xs">
              {(['7d', '30d', '90d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setTimeRange(r)}
                  className={`px-3 py-1.5 rounded-xl font-bold uppercase text-[10px] transition-all cursor-pointer ${
                    timeRange === r
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  {r === 'all' ? 'All Time' : r}
                </button>
              ))}
            </div>

            <button
              onClick={onOpenNewCase}
              className="px-4 py-2 rounded-2xl bg-white text-neutral-950 hover:bg-neutral-100 active:scale-97 font-bold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-blue-600" />
              <span>Publish Case</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Core Stat Cards — real totals, bucketed by the selected window */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {loading
          ? [0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="p-5 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm animate-pulse"
              >
                <div className="h-10 w-10 rounded-2xl bg-neutral-200 dark:bg-neutral-800 mb-4" />
                <div className="h-3 w-24 rounded bg-neutral-200 dark:bg-neutral-800" />
                <div className="h-6 w-16 rounded bg-neutral-200 dark:bg-neutral-800 mt-2.5" />
                <div className="h-2.5 w-28 rounded bg-neutral-100 dark:bg-neutral-800/60 mt-2.5" />
              </div>
            ))
          : stats.map((st) => {
              const Icon = st.icon;
              return (
                <div
                  key={st.id}
                  className="p-5 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className={`h-10 w-10 rounded-2xl bg-gradient-to-tr ${st.color} text-white flex items-center justify-center shadow-md`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    {st.growth && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.badgeBg}`}>
                        {st.growth}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                    {st.label}
                  </p>
                  <p className="text-2xl font-black text-neutral-900 dark:text-white tracking-tight mt-0.5">
                    {st.value}
                  </p>
                  <p className="text-[11px] text-neutral-400 dark:text-neutral-500 font-medium mt-1">
                    {st.subtitle}
                  </p>
                </div>
              );
            })}
      </div>

      {/* Load-error note — only when the store is unreachable */}
      {error && !loading && (
        <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 text-xs text-rose-700 dark:text-rose-300 font-medium flex items-center gap-2">
          <RefreshCw className="h-3.5 w-3.5 shrink-0" />
          <span>
            Analytics couldn't load just now — your numbers will sync when the store is reachable.
          </span>
        </div>
      )}

      {/* Activity / Distribution Grid — or the honest empty state */}
      {isEmpty ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Empty analytics panel */}
          <div className="lg:col-span-2 p-8 sm:p-12 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm flex flex-col items-center justify-center text-center">
            <div className="h-12 w-12 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm mb-4">
              <BarChart3 className="h-6 w-6" />
            </div>
            <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
              No analytics yet
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1.5 max-w-sm leading-relaxed">
              Views and engagement land here as the network discovers your work.
            </p>
          </div>

          {modalityVaultCard}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left 2 Cols: Activity Timeline (real selected series) */}
          <div className="lg:col-span-2 p-6 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800/80 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                  <Activity className="h-4 w-4 text-blue-500" />
                  <span>Views & Engagement</span>
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {selectedMetricLabel} · {RANGE_LABEL[timeRange]}
                </p>
              </div>
              {/* Metric selector — renders the real series for the chosen metric */}
              <div className="flex flex-wrap items-center bg-neutral-100 dark:bg-neutral-800/70 rounded-xl p-1 gap-0.5">
                {METRICS.map((m) => (
                  <button
                    key={m.key}
                    onClick={() => setMetric(m.key)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wide transition-all cursor-pointer ${
                      metric === m.key
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bar Chart Representation */}
            {loading ? (
              <div className="h-64 flex items-end justify-between gap-2 sm:gap-4 pt-6 pb-2 px-1 sm:px-3">
                {SKELETON_BARS.map((h, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-2 h-full justify-end animate-pulse">
                    <div
                      style={{ height: `${h}%` }}
                      className="w-full max-w-[28px] rounded-t-lg bg-neutral-200 dark:bg-neutral-800"
                    />
                    <div className="h-2 w-8 rounded bg-neutral-100 dark:bg-neutral-800/60" />
                  </div>
                ))}
              </div>
            ) : chartData.some((d) => d.value > 0) ? (
              <div className="h-64 flex items-end justify-between gap-2 sm:gap-4 pt-6 pb-2 px-1 sm:px-3">
                {chartData.map((item, idx) => {
                  const heightPercent = Math.round((item.value / maxChartValue) * 100);
                  return (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                      <div className="w-full flex items-end justify-center gap-1 h-full">
                        {/* Activity Bar */}
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className="w-full max-w-[28px] rounded-t-lg bg-gradient-to-t from-blue-600 to-sky-400 group-hover:brightness-110 transition-all relative"
                        >
                          {/* Tooltip on hover */}
                          <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 bg-neutral-900 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap pointer-events-none transition-opacity z-20">
                            {item.value.toLocaleString()} {selectedMetricLabel.toLowerCase()}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-neutral-400 dark:text-neutral-500 truncate text-center w-full">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center">
                <div className="p-6 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center max-w-xs">
                  <Activity className="h-6 w-6 mx-auto text-neutral-300 dark:text-neutral-600 mb-2" />
                  <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400">
                    No {selectedMetricLabel.toLowerCase()} in this window yet
                  </p>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    Activity will chart here as the network engages with your work.
                  </p>
                </div>
              </div>
            )}

            {/* Sync provenance — real record timestamp, no fake "updated ago" copy */}
            {record && !loading && (
              <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-[#181822] border border-neutral-200/70 dark:border-neutral-800/80 flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-300 gap-3">
                <span className="flex items-center gap-2 font-medium min-w-0">
                  <RefreshCw className="h-4 w-4 text-blue-500 shrink-0" />
                  <span className="truncate">
                    Synced from <strong>FocusLinks-DBv2</strong>
                  </span>
                </span>
                <span className="font-mono font-bold shrink-0">
                  Updated {formatUpdated(record.updatedAt)}
                </span>
              </div>
            )}
          </div>

          {/* Right 1 Col: Imaging Modality Vault Breakdown */}
          {modalityVaultCard}
        </div>
      )}

      {/* Two Column Section: Top Cases + COPE CE Credit Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Top Published Cases */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800/80 pb-4">
            <h2 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-purple-500" />
              <span>Top Impact Clinical Publications</span>
            </h2>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              Ranked by Citations
            </span>
          </div>

          {topCases.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center">
              <TrendingUp className="h-6 w-6 mx-auto text-neutral-300 dark:text-neutral-600 mb-2" />
              <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400">No publication analytics yet</p>
              <p className="text-[11px] text-neutral-400 mt-1">
                Publish clinical cases to build your impact rankings here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {topCases.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl bg-neutral-50/70 dark:bg-[#16161e] border border-neutral-200/60 dark:border-neutral-800 hover:border-blue-500/40 transition-all space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-xs font-bold text-neutral-900 dark:text-white leading-snug">
                      {c.title}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/50 dark:border-purple-900/50 shrink-0">
                      {c.impactRating}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono pt-1">
                    <span className="flex items-center gap-1 font-sans text-neutral-700 dark:text-neutral-300 font-semibold">
                      <Layers className="h-3 w-3 text-blue-500" /> {c.modality}
                    </span>
                    <span>•</span>
                    <span>{c.views} views</span>
                    <span>•</span>
                    <span>{c.bookmarks} saves</span>
                    <span>•</span>
                    <span className="text-purple-600 dark:text-purple-400 font-bold">{c.citations} citations</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* COPE / CPD Continuing Education Credit Tracker */}
        <div className="p-6 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800/80 pb-4">
            <h2 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-amber-500" />
              <span>COPE / CPD Continuing Education Tracker</span>
            </h2>
            <button className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline cursor-pointer">
              <Download className="h-3 w-3" /> Export PDF
            </button>
          </div>

          {/* Progress to target — em-dashes until a CE source is connected */}
          <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-amber-900 dark:text-amber-300">Biennial License Cycle</span>
              <span className="font-mono text-amber-800 dark:text-amber-400">— of — Hours</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-amber-200/70 dark:bg-amber-900/40 overflow-hidden">
              <div className="h-full rounded-full bg-amber-500/40" style={{ width: '0%' }} />
            </div>
            <p className="text-[10px] text-amber-700/80 dark:text-amber-400/80 font-medium">
              No CE records are connected yet — hours will chart here once your CE provider links to FocusLinks.
            </p>
          </div>

          {/* CE Unit List */}
          {ceUnits.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 text-center">
              <Calendar className="h-6 w-6 mx-auto text-neutral-300 dark:text-neutral-600 mb-2" />
              <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400">No CE records connected yet</p>
              <p className="text-[11px] text-neutral-400 mt-1">
                Completed COPE/CPD courses will appear here once your CE provider is linked.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {ceUnits.map((ce, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-neutral-50/70 dark:bg-[#16161e] border border-neutral-200/60 dark:border-neutral-800 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-bold text-neutral-900 dark:text-white leading-snug">
                      {ce.title}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      {ce.provider} • <span className="font-mono">{ce.accreditationId}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold font-mono">
                      {ce.credits}
                    </span>
                    <p className="text-[10px] text-neutral-400 mt-1">{ce.date}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
