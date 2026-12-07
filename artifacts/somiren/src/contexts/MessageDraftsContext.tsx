import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from "react";
import { useWorkspaceAuth } from "./WorkspaceAuthContext";

/**
 * In-memory only store for message drafts (text + audio Blob references).
 * Never persisted to localStorage/sessionStorage: drafts vanish on reload or sign-out tab close.
 */
type DraftStore = {
  get: <T = any>(key: string) => T | undefined;
  set: (key: string, value: unknown) => void;
  clear: (key: string) => void;
};

const Ctx = createContext<DraftStore | null>(null);

export function MessageDraftsProvider({ children }: { children: ReactNode }) {
  const { profile } = useWorkspaceAuth();
  return <SessionDrafts key={profile?.id ?? "anonymous"}>{children}</SessionDrafts>;
}

function SessionDrafts({ children }: { children: ReactNode }) {
  const map = useRef(new Map<string, unknown>());
  const get = useCallback(<T,>(key: string) => map.current.get(key) as T | undefined, []);
  const set = useCallback((key: string, value: unknown) => { map.current.set(key, value); }, []);
  const clear = useCallback((key: string) => { map.current.delete(key); }, []);
  const value = useMemo(() => ({ get, set, clear }), [get, set, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMessageDrafts(): DraftStore {
  const store = useContext(Ctx);
  if (!store) throw new Error("Message drafts require an authenticated session provider");
  return store;
}
