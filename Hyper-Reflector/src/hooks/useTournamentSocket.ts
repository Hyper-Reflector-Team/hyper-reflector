import { useEffect } from "react";

export type TournamentSocketTransport = {
  connected: boolean;
  tournamentChangeSignals: Record<string, number>;
  sendTournamentSubscribe: (tournamentId: string) => void;
  sendTournamentUnsubscribe: (tournamentId: string) => void;
};

/** How many parts of the app follow each tournament. The server only knows whether this player does. */
const followers = new Map<string, number>();

/**
 * Asks the server to report changes to one tournament. The returned value is different after every change,
 * and after reconnecting, so load the tournament again whenever it is.
 */
export function useTournamentSocket(tournamentId: string | null, transport?: TournamentSocketTransport): string {
  const connected = transport?.connected ?? false;

  useEffect(() => {
    if (!tournamentId || !connected) return;
    transport?.sendTournamentSubscribe(tournamentId);
    followers.set(tournamentId, (followers.get(tournamentId) ?? 0) + 1);
    return () => {
      const left = followers.get(tournamentId)! - 1;
      if (left > 0) return void followers.set(tournamentId, left);
      followers.delete(tournamentId);
      transport?.sendTournamentUnsubscribe(tournamentId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId, connected]);

  const lastChange = tournamentId ? transport?.tournamentChangeSignals[tournamentId] : undefined;
  return `${connected}:${lastChange ?? 0}`;
}
