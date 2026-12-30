import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../external-api/requests";
import { auth } from "../../utils/firebase";
import type { PlayerMatch } from "../profile/types";

const TYPING_PAUSE_MS = 350;

type Results = { term: string; matches: PlayerMatch[]; cursor: number | null; failed: boolean };

export function useReplays(text: string) {
  const term = text.trim();
  /** Stays on screen until the next list has loaded. */
  const [results, setResults] = useState<Results>({ term: "", matches: [], cursor: null, failed: false });
  const [loading, setLoading] = useState(true);
  const latestRequest = useRef(0);

  const load = useCallback(
    async (cursor: number | null) => {
      const request = ++latestRequest.current;
      setLoading(true);
      const found = await api.getReplays(auth, { query: term, cursor }).catch(() => null);
      // The search may have changed while this was loading.
      if (request !== latestRequest.current) return;
      setResults((prev) => {
        const kept = cursor ? prev.matches : [];
        if (!found) return { term, matches: kept, cursor, failed: true };
        return { term, matches: [...kept, ...found.matches], cursor: found.nextCursor, failed: false };
      });
      setLoading(false);
    },
    [term],
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(null), term ? TYPING_PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [load, term]);

  return { ...results, loading, refresh: () => load(null), loadMore: () => load(results.cursor) };
}
