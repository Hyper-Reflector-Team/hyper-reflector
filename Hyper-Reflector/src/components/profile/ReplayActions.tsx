import { useState } from "react";
import { Download, Eye, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { downloadReplay, watchReplay } from "../../match/replays";
import { formatBytes } from "../../utils/formatBytes";
import { Button, ErrorText, Row, Stack, Text } from "../../ui";
import type { MatchReplayInfo } from "./types";

export function ReplayActions({ replay }: { replay: MatchReplayInfo }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [views, setViews] = useState(replay.views);
  const [savedTo, setSavedTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: typeof watchReplay, showPath: boolean) => {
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

  return (
    <Stack gap="xs">
      <Row justify="space-between">
        <Row>
          <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => void run(watchReplay, false)}>
            <Play size={12} /> {t("replays.watch")}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={() => void run(downloadReplay, true)}>
            <Download size={12} /> {t("replays.download")}
          </Button>
          {replay.size !== undefined && <Text size="sm" tone="muted">{formatBytes(replay.size)}</Text>}
        </Row>
        <Row gap="xs">
          <Eye size={12} aria-hidden />
          <Text size="sm" tone="muted">{t("replays.viewCount", { count: views })}</Text>
        </Row>
      </Row>
      {savedTo && <Text as="p" size="sm" tone="muted">{t("replays.savedTo", { path: savedTo })}</Text>}
      {error && <ErrorText>{t("replays.failed", { reason: error })}</ErrorText>}
    </Stack>
  );
}
