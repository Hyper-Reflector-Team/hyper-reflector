import { CircleStop, Eye, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MatchStreams } from "../../hooks/useMatchStreams";
import type { OwnStreamState } from "../../hooks/useOwnMatchStream";
import { Badge, Button, Panel, Row, Text } from "../../ui";

const MESSAGES: Record<Exclude<OwnStreamState, "off">, string> = {
  ready: "stream.starting",
  closed: "stream.waiting",
  "full-screen": "stream.fullScreenPaused",
  stopped: "stream.ownStopped",
  "not-allowed": "stream.ownNotAllowed",
  failed: "stream.ownFailed",
};

/** Tells a player whether their match can be watched, and by how many. */
export function OwnStreamBar({ streams: { own, watch, liveMatches } }: { streams: MatchStreams }) {
  const { t } = useTranslation();
  const { state, matchId } = own;
  const isMine = state === "ready";
  const canWatchMock = own.isMock && isMine;
  const viewers = canWatchMock ? watch.watching?.viewers ?? 0 : matchId ? liveMatches[matchId] : undefined;
  const isLive = viewers !== undefined;
  if (!isLive && state === "off") return null;

  const canStart = state === "stopped" || state === "not-allowed" || state === "failed";
  return (
    <Panel role="status" style={{ flexShrink: 0, padding: "6px 12px" }}>
      <Row justify="space-between">
        <Row style={{ minWidth: 0 }}>
          {isLive && <Badge tone="bad">{t("stream.live")}</Badge>}
          {isLive && <Text size="sm">{t("stream.watchingCount", { count: viewers })}</Text>}
          {isLive && !isMine && <Text size="sm" tone="muted">{t("stream.byOpponent")}</Text>}
          {state !== "off" && !(isLive && isMine) && <Text size="sm" tone="muted">{t(MESSAGES[state])}</Text>}
        </Row>
        <Row>
          {canWatchMock && (
            <Button type="button" size="sm" onClick={() => watch.watch(matchId!, t("stream.mockTitle"))}>
              <Eye size={13} /> {t("stream.watchLive")}
            </Button>
          )}
          {isMine && (
            <Button type="button" size="sm" onClick={own.stop}><CircleStop size={13} /> {t("stream.stopOwn")}</Button>
          )}
          {canStart && (
            <Button type="button" size="sm" onClick={own.start}>
              <Play size={13} /> {t(state === "stopped" ? "stream.startAgain" : "stream.tryAgain")}
            </Button>
          )}
        </Row>
      </Row>
    </Panel>
  );
}
