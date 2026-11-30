import { useSyncExternalStore } from 'react';

/** A value React can subscribe to from outside the tree (editor plugins, DOM listeners). */
export interface Store<T> {
  get(): T;
  set(next: T): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();

  return {
    get: () => value,
    set: (next) => {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

const pendingSaves = new Set<() => void>();
const flushSaves = () => pendingSaves.forEach((save) => save());

// The page may be discarded once it is hidden: save before that.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSaves();
  });
  window.addEventListener('pagehide', flushSaves);
}

/**
 * A store kept in sessionStorage. Android reloads a page when you switch apps —
 * to change keyboards, or to paste a report into a chat — and a test session
 * held only in memory is gone when you come back.
 */
export function createSessionStore<T>(key: string, initial: T): Store<T> {
  let start = initial;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved !== null) start = JSON.parse(saved) as T;
  } catch {
    // Storage blocked or unreadable: start fresh, in memory only.
  }

  const store = createStore(start);
  let timer = 0;
  const save = () => {
    window.clearTimeout(timer);
    pendingSaves.delete(save);
    try {
      sessionStorage.setItem(key, JSON.stringify(store.get()));
    } catch {
      // Quota or storage blocked: keep it in memory.
    }
  };

  return {
    ...store,
    set: (next) => {
      store.set(next);
      pendingSaves.add(save);
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 250);
    },
  };
}
