import {
  type Accessor,
  createContext,
  createMemo,
  type JSX,
  useContext,
} from "solid-js";
import { useIndexedDB } from "../hooks/utils/useIndexedDB";
import {
  addSession,
  type Session,
  sanitizeSession,
  visibleSessions,
} from "../utils/sessionHistory";

interface HistoryContextType {
  sessions: Accessor<Session[]>;
  allSessions: Accessor<Session[]>;
  status: Accessor<"loading" | "ready" | "error">;
  saveError: Accessor<boolean>;
  retry: () => Promise<void>;
  add: (session: Session) => void;
  clear: () => void;
}

const STORAGE_KEY = "sessionHistory";

const HistoryContext = createContext<HistoryContextType>();

/** Recorded heater sessions of all devices, kept in IndexedDB */
export const HistoryProvider = (props: { children: JSX.Element }) => {
  const [stored, setSessions, database] = useIndexedDB<Session[]>(
    STORAGE_KEY, [], (value) => Array.isArray(value) && value.every(
      (session) => session && typeof session.id === "string" &&
        Number.isFinite(session.startedAt) && Array.isArray(session.samples)
    )
  );
  const allSessions = createMemo(() =>
    stored().map(sanitizeSession).sort((a, b) => b.startedAt - a.startedAt)
  );
  const sessions = createMemo(() => visibleSessions(allSessions()));
  return (
    <HistoryContext.Provider
      value={{
        sessions,
        allSessions,
        ...database,
        add: (session) => setSessions((prev) => addSession(prev, session)),
        clear: () => { if (database.status() === "ready") setSessions([]); },
      }}
    >
      {props.children}
    </HistoryContext.Provider>
  );
};

export const useHistory = () => {
  const context = useContext(HistoryContext);
  if (!context)
    throw new Error("useHistory must be used within HistoryProvider");
  return context;
};
