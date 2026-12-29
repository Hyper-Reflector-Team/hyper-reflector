import { useEffect } from "react";

export type TournamentSocketTransport = {
  connected: boolean;
  tournamentChangeSignals: Record<string, number>;
  sendTournamentSubscribe: (tournamentId: string) => void;
  sendTournamentUnsubscribe: (tournamentId: string) => void;
};

/**
 * Asks the server to report changes to one tournament. The returned value is different after every change,
 * and after reconnecting, so load the tournament again whenever it is.
 */
export function useTournamentSocket(tournamentId: string | null, transport?: TournamentSocketTransport): string {
  const connected = transport?.connected ?? false;

  useEffect(() => {
    if (!tournamentId || !connected) return;
    transport?.sendTournamentSubscribe(tournamentId);
    return () => transport?.sendTournamentUnsubscribe(tournamentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId, connected]);

  const lastChange = tournamentId ? transport?.tournamentChangeSignals[tournamentId] : undefined;
  return `${connected}:${lastChange ?? 0}`;
}
