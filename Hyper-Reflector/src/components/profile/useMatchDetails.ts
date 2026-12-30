import { useCallback, useState } from "react";
import api from "../../external-api/requests";
import { auth } from "../../utils/firebase";
import type { MatchDetail } from "./types";

/** Which match in a list is open, and its games once they have loaded. */
export function useMatchDetails() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, MatchDetail>>({});

  const toggle = async (matchId: string, playerUid: string) => {
    if (expandedId === matchId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(matchId);
    if (details[matchId]) return;
    setFetchingId(matchId);
    try {
      const result = await (api.getGlobalSet as any)(auth, playerUid, matchId);
      if (result?.globalSet) setDetails((prev) => ({ ...prev, [matchId]: result.globalSet as MatchDetail }));
    } finally {
      setFetchingId(null);
    }
  };

  const reset = useCallback(() => {
    setExpandedId(null);
    setDetails({});
  }, []);

  return { expandedId, fetchingId, details, toggle, reset };
}
