/**
 * Leaderboard selector over the file database (leaderboard/seed.json —
 * { entries: TopicLeaderboardEntry[] }).
 *
 * Reads through the DB client (hence async). seed.json ships empty in
 * production — boards populate as real member activity is recorded.
 */
import { getCollection } from './client';
import type { TopicLeaderboardEntry } from '../../types';

type LeaderboardPeriod = TopicLeaderboardEntry['period'];

interface LeaderboardSeed {
  entries?: TopicLeaderboardEntry[];
}

export async function getTopicLeaderboard(
  topicId: string,
  period?: LeaderboardPeriod
): Promise<TopicLeaderboardEntry[]> {
  const seed = await getCollection<LeaderboardSeed>('leaderboard/seed.json');
  return (seed.entries ?? []).filter(
    (entry) => entry.topicId === topicId && (!period || entry.period === period)
  );
}
