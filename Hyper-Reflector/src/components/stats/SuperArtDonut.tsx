import { useTranslation } from "react-i18next";
import { Donut, Legend, Stack, Text } from "../../ui";
import { normalizeSuperChoices, SUPER_ART_COLORS, SUPER_ART_SLOTS, type CharacterStats } from "./superArts";

export function SuperArtLegend() {
  const { t } = useTranslation();
  return (
    <Legend
      items={SUPER_ART_SLOTS.map((i) => ({
        label: t("homePage.superArtSlotCompact", { num: i + 1 }),
        color: SUPER_ART_COLORS[i],
      }))}
    />
  );
}

type SuperArtDonutProps = { name: string; stats: CharacterStats; size?: number; showPicks?: boolean };

export function SuperArtDonut({ name, stats, size = 96, showPicks }: SuperArtDonutProps) {
  const { t } = useTranslation();
  const choices = normalizeSuperChoices(stats.superChoice);
  const data = SUPER_ART_SLOTS.map((i) => ({
    name: t("homePage.superArtSlot", { num: i + 1 }),
    value: (choices[i]?.wins || 0) + (choices[i]?.losses || 0),
    color: SUPER_ART_COLORS[i],
  }));

  return (
    <Stack align="center" gap="xs">
      <Text size="sm" bold>{name}</Text>
      {data.some((d) => d.value > 0) ? <Donut data={data} size={size} /> : <Text tone="muted">—</Text>}
      {showPicks && (
        <Text size="sm" tone="muted">{t("playerProfilePage.picksCount", { count: stats.picks || 0 })}</Text>
      )}
    </Stack>
  );
}
