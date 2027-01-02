import { Download, Eye, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatBytes } from "../../utils/formatBytes";
import { Button, IconButton, Row, Text } from "../../ui";
import type { MatchReplayInfo } from "./types";
import type { useReplay } from "./useReplay";

type ReplayActionsProps = { replay: MatchReplayInfo; state: ReturnType<typeof useReplay> };

export function ReplayActions({ replay, state: { busy, views, watch, download } }: ReplayActionsProps) {
  const { t } = useTranslation();
  const viewsLabel = t("replays.viewCount", { count: views });
  return (
    <>
      <Button type="button" size="sm" disabled={busy} onClick={watch}>
        <Play size={12} /> {t("replays.watch")}
      </Button>
      <IconButton
        type="button"
        size="sm"
        title={t("replays.download")}
        aria-label={t("replays.download")}
        disabled={busy}
        onClick={download}
      >
        <Download size={13} />
      </IconButton>
      <Text size="xs" tone="muted" style={{ flex: 1 }}>{replay.size !== undefined && formatBytes(replay.size)}</Text>
      <Row gap="xs" title={viewsLabel}>
        <Eye size={12} aria-hidden />
        <Text size="xs" tone="muted" aria-label={viewsLabel}>{views}</Text>
      </Row>
    </>
  );
}
