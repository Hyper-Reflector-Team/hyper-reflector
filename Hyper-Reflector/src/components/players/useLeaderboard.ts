import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../external-api/requests";
import { auth } from "../../utils/firebase";
import type { PlayerSummary } from "../PlayerCard";

export type SortBy = "elo" | "wins";

export type LeaderboardEntry = {
  user: PlayerSummary;
  stats?: { accountElo?: number; totalWins?: number; totalGames?: number };
};

type Board = { sortBy: SortBy; entries: LeaderboardEntry[]; cursor: string | null };

export function useLeaderboard(sortBy: SortBy, country: string | null) {
  /** Stays on screen until the next one has loaded. */
  const [board, setBoard] = useState<Board>({ sortBy, entries: [], cursor: null });
  const [loading, setLoading] = useState(true);
  const latestRequest = useRef(0);

  const load = useCallback(
    async (cursor: string | null) => {
      const request = ++latestRequest.current;
      setLoading(true);
      const res = await api.getLeaderboard(auth, { sortBy, country, cursor });
      // The filter may have changed while this was loading.
      if (request !== latestRequest.current) return;
      const loaded = (res?.entries ?? []) as LeaderboardEntry[];
      setBoard((prev) => {
        const kept = cursor ? prev.entries : [];
        const known = new Set(kept.map((entry) => entry.user.uid));
        return {
          sortBy,
          entries: [...kept, ...loaded.filter((entry) => !known.has(entry.user.uid))],
          cursor: res?.nextCursor ?? null,
        };
      });
      setLoading(false);
    },
    [sortBy, country],
  );

  useEffect(() => {
    void load(null);
  }, [load]);

  return { board, loading, refresh: () => load(null), loadMore: () => load(board.cursor) };
}
