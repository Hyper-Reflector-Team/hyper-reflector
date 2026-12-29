import { useTheme } from "@emotion/react";
import { useTranslation } from "react-i18next";
import { Divider, Legend, Panel, Row, Stack, Text, Versus } from "../../ui";
import { MeterChart } from "../MeterChart";
import { UnconfirmedBadge } from "../UnconfirmedBadge";
import type { MatchDetail, MatchGame } from "./types";

const STAT_ROWS = [
  ["knockdowns", "timesKnockedDown"],
  ["fast-wakeups", "quickRises"],
  ["parries", "parries"],
  ["throws", "throws"],
  ["throw-whiffs", "throwWhiffs"],
  ["throw-techs", "throwTechs"],
  ["supers-used", "supersUsed"],
] as const;

function parseGameData(raw?: string): Record<string, unknown> | null {
  try {
    return JSON.parse(raw ?? "");
  } catch {
    return null;
  }
}

const toSamples = (value: unknown): number[] =>
  Array.isArray(value) ? value : typeof value === "number" ? [value] : [];

type GameStatsProps = { game: MatchGame; index: number; detail: MatchDetail };

export function GameStats({ game, index, detail }: GameStatsProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const data = parseGameData(game.matchData?.raw);
  const p1Won = game.result === "1";

  const valueOf = (player: 1 | 2, stat: string) => (data?.[`p${player}-${stat}`] ?? null) as number | null;
  const meter = [toSamples(valueOf(1, "meter-gained")), toSamples(valueOf(2, "meter-gained"))];
  const rows = STAT_ROWS.map(([stat, label]) => ({ stat, label, p1: valueOf(1, stat), p2: valueOf(2, stat) })).filter(
    ({ p1, p2 }) => p1 !== null || p2 !== null,
  );
  const showRows = rows.some(({ stat }) => stat === "knockdowns" || stat === "fast-wakeups");

  const superSuffix = (slot?: number) =>
    slot != null ? t("playerProfilePage.superArtSuffix", { num: slot + 1 }) : "";
  const p1Tone = p1Won ? "accent" : "muted";
  const p2Tone = p1Won ? "muted" : "accent";

  return (
    <Panel>
      <Stack pad="sm">
        <Row>
          <Text size="sm" tone="muted">{t("playerProfilePage.gameNumber", { num: game.game ?? index + 1 })}</Text>
          {game.unconfirmed && <UnconfirmedBadge />}
        </Row>
        <Versus
          left={
            <Text size="sm" tone={p1Tone}>
              {game.player1Char || t("playerProfilePage.unknownFallback")}{superSuffix(game.player1Super)}
            </Text>
          }
          right={
            <Text size="sm" tone={p2Tone}>
              {game.player2Char || t("playerProfilePage.unknownFallback")}{superSuffix(game.player2Super)}
            </Text>
          }
        >
          <Text size="sm" tone="muted">{t("playerProfilePage.vs")}</Text>
        </Versus>

        {meter.some((samples) => samples.length >= 2) && (
          <Stack gap="xs">
            <Text size="sm" tone="muted">{t("playerProfilePage.meterBuild")}</Text>
            <MeterChart
              p1Samples={meter[0]}
              p2Samples={meter[1]}
              p1Color={colors[p1Tone]}
              p2Color={colors[p2Tone]}
            />
            <Legend
              items={[
                {
                  label: `${detail.player1Name || t("playerProfilePage.p1Fallback")} (${valueOf(1, "total-meter-gained") ?? "—"})`,
                  color: colors[p1Tone],
                },
                {
                  label: `${detail.player2Name || t("playerProfilePage.p2Fallback")} (${valueOf(2, "total-meter-gained") ?? "—"})`,
                  color: colors[p2Tone],
                },
              ]}
            />
          </Stack>
        )}

        {showRows && (
          <>
            <Divider />
            {rows.map(({ stat, label, p1, p2 }) => (
              <Row key={stat} justify="space-between">
                <Text size="sm" tone="muted">{t(`playerProfilePage.${label}`)}</Text>
                <Row gap="xs">
                  <Text size="sm" tone={p1Tone}>{p1 ?? "—"}</Text>
                  <Text size="sm" tone="muted">·</Text>
                  <Text size="sm" tone={p2Tone}>{p2 ?? "—"}</Text>
                </Row>
              </Row>
            ))}
          </>
        )}
      </Stack>
    </Panel>
  );
}
