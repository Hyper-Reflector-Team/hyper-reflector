import { useEffect, useState } from "react";
import api from "../../external-api/requests";
import { auth } from "../../utils/firebase";
import type { PlayerSummary } from "../PlayerCard";

const TYPING_PAUSE_MS = 350;

type Results = { term: string; players: PlayerSummary[]; cursor: string | null; failed: boolean };

const NO_RESULTS: Results = { term: "", players: [], cursor: null, failed: false };

export function usePlayerSearch(text: string) {
  const term = text.trim();
  const [results, setResults] = useState(NO_RESULTS);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = async (cursor: string | null) => {
    try {
      const res = await api.searchUsers(auth, term, cursor);
      return { players: (res?.users ?? []) as PlayerSummary[], cursor: (res?.nextCursor ?? null) as string | null, failed: false };
    } catch {
      return { players: [], cursor: null, failed: true };
    }
  };

  useEffect(() => {
    if (!term) {
      setResults(NO_RESULTS);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      const found = await load(null);
      if (current) setResults({ term, ...found });
    }, TYPING_PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const loadMore = async () => {
    setLoadingMore(true);
    const found = await load(results.cursor);
    setLoadingMore(false);
    setResults((prev) => (prev.term === term ? { term, ...found, players: [...prev.players, ...found.players] } : prev));
  };

  return { ...results, term, searching: results.term !== term, loadingMore, loadMore };
}
