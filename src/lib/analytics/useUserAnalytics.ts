/**
 * Read hook for a user's own analytics record (Batch A).
 * CONTRACT: useUserAnalytics(profileId | null) → { record, loading, error, refreshedAt }.
 * Data comes from the DB collection analytics/usr_<sha8(id)>.json via useCollection.
 */

import { useEffect, useState } from 'react';
import { useCollection } from '../db/useCollection';
import { analyticsCollectionPath } from './types';
import type { UserAnalyticsRecord } from './types';

export interface UseUserAnalyticsResult {
  record: UserAnalyticsRecord | null;
  loading: boolean;
  error: Error | null;
}

export function useUserAnalytics(profileId: string | null): UseUserAnalyticsResult {
  const [path, setPath] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!profileId) {
      setPath(null);
      return;
    }
    analyticsCollectionPath(profileId).then((p) => {
      if (!cancelled) setPath(p);
    });
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const state = useCollection<UserAnalyticsRecord>(path);

  if (!profileId || !path) {
    return { record: null, loading: false, error: null };
  }
  return { record: state.data, loading: state.loading, error: state.error };
}

/**
 * Aggregate helper for UI: last N days (oldest → newest) with zero-filled gaps.
 */
export function analyticsSeries(
  record: UserAnalyticsRecord | null,
  days: number,
  metric: keyof UserAnalyticsRecord['totals'],
): { day: string; value: number }[] {
  if (!record) return [];
  const out: { day: string; value: number }[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    out.push({ day: d, value: record.days[d]?.[metric] ?? 0 });
  }
  return out;
}
