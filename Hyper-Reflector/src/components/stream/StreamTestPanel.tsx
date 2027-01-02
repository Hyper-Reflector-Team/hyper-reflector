import { useState } from "react";
import { CircleStop, MonitorPlay, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { StreamQuality } from "../../stream/capture";
import { Button, ErrorText, Grid, Row, Section, Spinner, StatCard, Tabs, Text } from "../../ui";
import { isTauriEnv } from "../../utils/pathSettings";
import { StreamPlayer } from "./StreamPlayer";
import { useStreamTest } from "./useStreamTest";

const QUALITIES = {
  low: { height: 480, kbps: 1000 },
  medium: { height: 480, kbps: 1500 },
  high: { height: 720, kbps: 2500 },
} satisfies Record<string, StreamQuality>;

type QualityId = keyof typeof QUALITIES;

export function StreamTestPanel() {
  const { t } = useTranslation();
  const [quality, setQuality] = useState<QualityId>("low");
  const [isOn, setIsOn] = useState(false);
  const { received, stats, noPicture, error } = useStreamTest(isOn ? QUALITIES[quality] : null);

  return (
    <Section title={t("stream.testTitle")} icon={MonitorPlay}>
      <Text as="p" size="sm" tone="muted">{t("stream.testHint")}</Text>
      <Row wrap justify="space-between">
        <Tabs
          label={t("stream.quality")}
          size="sm"
          active={quality}
          onChange={setQuality}
          items={(Object.keys(QUALITIES) as QualityId[]).map((id) => ({
            id,
            label: t("stream.qualityOption", { height: QUALITIES[id].height, mbps: QUALITIES[id].kbps / 1000 }),
            disabled: isOn,
          }))}
        />
        <Button type="button" variant="primary" disabled={!isTauriEnv()} onClick={() => setIsOn(!isOn)}>
          {isOn ? <CircleStop size={13} /> : <Play size={13} />}
          {t(isOn ? "stream.stop" : "stream.start")}
        </Button>
      </Row>
      {error && <ErrorText>{t("stream.failed", { reason: error })}</ErrorText>}
      {isOn && !received && !error && (
        <Row><Spinner size={14} /><Text size="sm" tone="muted">{t(noPicture === "full-screen" ? "stream.fullScreenPaused" : "stream.waiting")}</Text></Row>
      )}
      {received && (
        <>
          {/* Starts muted, because the emulator is playing the same sound. */}
          <StreamPlayer stream={received} startMuted />
          <Grid columns="repeat(auto-fit, minmax(110px, 1fr))">
            <StatCard label={t("stream.fps")} value={stats?.fps ?? "—"} />
            <StatCard label={t("stream.size")} value={stats ? `${stats.width}×${stats.height}` : "—"} />
            <StatCard label={t("stream.upload")} value={stats ? `${(stats.kbps / 1000).toFixed(1)} Mbps` : "—"} />
            <StatCard label={t("stream.sound")} value={stats ? t(stats.hasSound ? "stream.soundOn" : "stream.soundOff") : "—"} />
            <StatCard label={t("stream.encodeTime")} value={stats ? `${stats.encodeMs.toFixed(1)} ms` : "—"} />
          </Grid>
          {stats && stats.limitedBy !== "none" && (
            <Text as="p" size="sm" tone="muted">
              {t("stream.limitedBy", { reason: stats.limitedBy })}
            </Text>
          )}
        </>
      )}
    </Section>
  );
}
