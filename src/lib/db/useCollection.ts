/**
 * React hooks over the FocusLinks-DBv2 client.
 */
import { useEffect, useState } from 'react';
import { getCollection, getManifest, type DbSource } from './client';
import type { DbManifest } from './config';

export interface DbState<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
}

/** Load any collection file: `useCollection<DirectoryMembers>('directory/members.json')`.
 *  Pass `null` to idle (no fetch) — useful when the path resolves asynchronously. */
export function useCollection<T = unknown>(relPath: string | null): DbState<T> {
  const [state, setState] = useState<DbState<T>>({ data: null, loading: Boolean(relPath), error: null });

  useEffect(() => {
    if (!relPath) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    getCollection<T>(relPath)
      .then((data) => {
        if (alive) setState({ data, loading: false, error: null });
      })
      .catch((e: Error) => {
        if (alive) setState({ data: null, loading: false, error: e });
      });
    return () => {
      alive = false;
    };
  }, [relPath]);

  return state;
}

/** The DB manifest + which source served it (remote vs bundled mirror). */
export function useDbManifest(): DbState<{ manifest: DbManifest; source: DbSource }> {
  const [state, setState] = useState<DbState<{ manifest: DbManifest; source: DbSource }>>({
    data: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let alive = true;
    getManifest()
      .then((data) => {
        if (alive) setState({ data, loading: false, error: null });
      })
      .catch((e: Error) => {
        if (alive) setState({ data: null, loading: false, error: e });
      });
    return () => {
      alive = false;
    };
  }, []);

  return state;
}
