import { useEffect, useState } from "react";
import { captureEmulator, type NoPicture, type StreamQuality } from "../../stream/capture";
import { startLoopback, type StreamStats } from "../../stream/loopback";

const STATS_EVERY_MS = 1000;

/** While a quality is set, streams every emulator that opens. Set it to null to stop. */
export function useStreamTest(quality: StreamQuality | null) {
  const [received, setReceived] = useState<MediaStream | null>(null);
  const [stats, setStats] = useState<StreamStats | null>(null);
  const [noPicture, setNoPicture] = useState<NoPicture>("closed");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!quality) return;
    let closeConnection = () => {};
    const fail = (err: unknown) => setError(err instanceof Error ? err.message : String(err));

    const pause = (reason: NoPicture) => {
      closeConnection();
      setNoPicture(reason);
    };

    const connect = (stream: MediaStream) => {
      let closed = false;
      let timer: number | undefined;
      closeConnection = () => {
        closed = true;
        clearInterval(timer);
        setReceived(null);
        setStats(null);
      };
      startLoopback(stream, quality).then((loopback) => {
        if (closed) return loopback.stop();
        const close = closeConnection;
        closeConnection = () => {
          close();
          loopback.stop();
        };
        setReceived(loopback.received);
        timer = window.setInterval(async () => {
          const next = await loopback.readStats().catch(() => null);
          if (next && !closed) setStats(next);
        }, STATS_EVERY_MS);
      }).catch((err) => {
        if (!closed) fail(err);
      });
    };

    setError(null);
    return captureEmulator(quality, { onOpen: connect, onNoPicture: pause, onError: fail });
  }, [quality]);

  return { received, stats, noPicture, error };
}
