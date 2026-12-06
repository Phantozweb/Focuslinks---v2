/**
 * Shared persisted connections store — the directory's Connect toggle and the
 * feed's "Following Professionals" stream read the same truth, keyed per
 * acting user until the network graph ships server-side.
 */
const CONNECTIONS_STORE_KEY = 'focuslinks-connections-v1';

export function readConnectionsStore(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(CONNECTIONS_STORE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function writeConnectionsStore(store: Record<string, string[]>): void {
  try {
    localStorage.setItem(CONNECTIONS_STORE_KEY, JSON.stringify(store));
  } catch {
    /* storage unavailable — the session state still stands */
  }
}
