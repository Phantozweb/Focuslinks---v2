/**
 * Leaderboard selector over the file database (leaderboard/seed.json —
 * { entries: TopicLeaderboardEntry[] }).
 *
 * Same signature as the retired mock module (data/mockLeaderboardData.ts),
 * but async because it reads through the DB client.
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
