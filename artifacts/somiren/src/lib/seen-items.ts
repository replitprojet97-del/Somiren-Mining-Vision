import { useCallback, useEffect, useState } from "react";

const EVENT_NAME = "somiren-seen-items-changed";

function storageKey(scope: string, userId: number | string | undefined): string {
  return `somiren_seen_${scope}_${userId ?? "anon"}`;
}

export function readSeenIds(scope: string, userId: number | string | undefined): Set<string> {
  if (typeof window === "undefined" || !userId) return new Set();
  try {
    const raw = window.localStorage.getItem(storageKey(scope, userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

export function markIdsSeen(scope: string, userId: number | string | undefined, ids: Array<string | number>): void {
  if (typeof window === "undefined" || !userId || !ids.length) return;
  try {
    const existing = readSeenIds(scope, userId);
    let changed = false;
    for (const id of ids) {
      const key = String(id);
      if (!existing.has(key)) {
        existing.add(key);
        changed = true;
      }
    }
    if (!changed) return;
    // Keep at most the latest 500 IDs
    const trimmed = [...existing].slice(-500);
    window.localStorage.setItem(storageKey(scope, userId), JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { scope, userId } }));
  } catch {
    // Ignore storage errors
  }
}

export function useSeenIds(scope: string, userId: number | string | undefined): Set<string> {
  const [seen, setSeen] = useState<Set<string>>(() => readSeenIds(scope, userId));

  const sync = useCallback(() => {
    setSeen(readSeenIds(scope, userId));
  }, [scope, userId]);

  useEffect(() => {
    sync();
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, [sync]);

  return seen;
}
