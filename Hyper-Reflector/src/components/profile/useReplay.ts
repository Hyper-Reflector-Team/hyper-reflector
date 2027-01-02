import { useState } from "react";
import { downloadReplay, watchReplay } from "../../match/replays";
import type { MatchReplayInfo } from "./types";

/** Watching and downloading one replay, and how that went. */
export function useReplay(replay?: MatchReplayInfo) {
  const [busy, setBusy] = useState(false);
  const [views, setViews] = useState(replay?.views ?? 0);
  const [savedTo, setSavedTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: typeof watchReplay, showPath: boolean) => {
    if (!replay) return;
    setBusy(true);
    setError(null);
    setSavedTo(null);
    try {
      const saved = await action(replay.id);
      setViews(saved.views);
      if (showPath) setSavedTo(saved.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    views,
    savedTo,
    error,
    watch: () => void run(watchReplay, false),
    download: () => void run(downloadReplay, true),
  };
}
