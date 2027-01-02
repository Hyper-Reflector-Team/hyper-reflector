import { useEffect, useRef, useState } from "react";
import styled from "@emotion/styled";
import { PanelLeftOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSettingsStore } from "../../state/store";
import { onStreamView, sendStreamReport, type StreamView } from "../../stream/streamWindow";
import { receiveStream, type Viewer } from "../../stream/viewer";
import { Button, Centered, Grid, Row, Spinner, Text, UiProvider } from "../../ui";
import { SpectatorChat } from "./SpectatorChat";
import { StreamPlayer } from "./StreamPlayer";
import { ViewerCount } from "./ViewerCount";

const Stage = styled.div`
  position: relative;
  min-width: 0;

  /* Over the picture it only shows on hover, like the sound controls. */
  &:has(video):not(:hover):not(:focus-within) > .show-chat { opacity: 0; }
`;

const ShowChat = styled(Button)`
  position: absolute;
  top: ${({ theme }) => theme.space.sm};
  left: ${({ theme }) => theme.space.sm};
  transition: opacity 0.15s;
`;

const REFUSALS: Record<string, string> = {
  "not-streamed": "stream.ended",
  full: "stream.refusedFull",
  busy: "stream.refusedBusy",
  "limit-reached": "stream.refusedLimit",
  private: "stream.refusedPrivate",
  replaced: "stream.refusedReplaced",
  "network-full": "stream.refusedNetworkFull",
  "too-many-tries": "stream.refusedTooMany",
  "no-connection": "stream.refusedNoConnection",
};

function messageFor({ status, reason = "" }: StreamView) {
  if (status === "ended") return "stream.ended";
  if (status === "refused") return REFUSALS[reason] ?? "stream.refusedUnavailable";
  return status === "paused" ? "stream.reconnecting" : "stream.connecting";
}

function useStreamView() {
  const [view, setView] = useState<StreamView | null>(null);
  useEffect(() => {
    const stop = onStreamView(setView);
    void sendStreamReport({ type: "ready" });
    return stop;
  }, []);
  return view;
}

function useConnection(connection?: number, answer?: string) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const viewer = useRef<Viewer | null>(null);

  useEffect(() => {
    if (connection === undefined) return;
    const current = receiveStream({
      onOffer: (sdp) => void sendStreamReport({ type: "offer", connection, sdp }),
      onStream: (received) => {
        setStream(received);
        void sendStreamReport({ type: "connected", connection });
      },
      onFailed: () => void sendStreamReport({ type: "failed", connection }),
    });
    viewer.current = current;
    return () => {
      current.stop();
      viewer.current = null;
      setStream(null);
    };
  }, [connection]);

  useEffect(() => {
    if (answer) void viewer.current?.accept(answer);
  }, [connection, answer]);

  return stream;
}

/** The page inside the separate window that shows a live match. */
export function StreamWindow() {
  const { t } = useTranslation();
  const view = useStreamView();
  const stream = useConnection(view?.connection, view?.answer);
  const chatHidden = useSettingsStore((state) => state.streamChatHidden);
  const setChatHidden = useSettingsStore((state) => state.setStreamChatHidden);
  const isBusy = !view || view.status === "connecting" || view.status === "paused";

  return (
    <UiProvider>
      <Grid columns={chatHidden ? "1fr" : "minmax(180px, 26%) 1fr"} gap="none" style={{ height: "100%", gridTemplateRows: "minmax(0, 1fr)" }}>
        {!chatHidden && <SpectatorChat view={view} onHide={() => setChatHidden(true)} />}
        <Stage>
          {view && stream ? (
            <StreamPlayer stream={stream} startMuted={view.startMuted} fill />
          ) : (
            <Centered>
              <Row role="status" justify="center">
                {isBusy && <Spinner size={16} />}
                <Text tone="muted" style={{ textAlign: "center" }}>{t(view ? messageFor(view) : "stream.connecting")}</Text>
              </Row>
            </Centered>
          )}
          {chatHidden && (
            <ShowChat type="button" size="sm" className="show-chat" aria-label={t("stream.showChat")} title={t("stream.showChat")} onClick={() => setChatHidden(false)}>
              <PanelLeftOpen size={14} />
              <ViewerCount count={view?.viewers} />
            </ShowChat>
          )}
        </Stage>
      </Grid>
    </UiProvider>
  );
}
