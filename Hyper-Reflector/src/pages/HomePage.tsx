import { useEffect, useMemo, useState } from "react";
import { useTheme } from "@emotion/react";
import styled from "@emotion/styled";
import { useTranslation } from "react-i18next";
import api from "../external-api/requests";
import { auth } from "../utils/firebase";
import { SuperArtDonut, SuperArtLegend } from "../components/stats/SuperArtDonut";
import { normalizeSuperChoices, type CharacterStats, type SuperArtStats } from "../components/stats/superArts";
import type { V2User } from "../types";
import {
  Centered, Donut, ErrorText, Grid, Heading, Legend, Page, Section, Spinner, Stack, StatCard, Text,
} from "../ui";

// ── Types ──────────────────────────────────────────────────────────────────────

type GlobalStats = {
  globalNumberOfMatches?: number;
  globalWinCount?: Record<string, number>;
  globalCharacterChoice?: Record<string, CharacterStats>;
};

// ── Constants ──────────────────────────────────────────────────────────────────

const CHARACTER_ROSTER = [
  "Alex",
  "Ryu",
  "Yun",
  "Dudley",
  "Necro",
  "Hugo",
  "Ibuki",
  "Elena",
  "Oro",
  "Yang",
  "Ken",
  "Sean",
  "Urien",
  "Gouki",
  "Chun-Li",
  "Makoto",
  "Q",
  "Twelve",
  "Remy",
];

// ── Pick rates ─────────────────────────────────────────────────────────────────

const PickTable = styled.table`
  width: 100%;
  border-collapse: collapse;

  th {
    position: sticky;
    top: 0;
    padding: 0 0 4px;
    background: ${({ theme }) => theme.colors.panel};
    color: ${({ theme }) => theme.colors.muted};
    font-size: ${({ theme }) => theme.font.size.sm};
    font-weight: ${({ theme }) => theme.font.weight.normal};
    text-align: left;
  }

  td { padding: 3px 0; }

  th:not(:first-of-type), td:not(:first-of-type) {
    width: 72px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
`;

const Bar = styled.div`
  height: 6px;
  border-radius: 3px;
  background: ${({ theme }) => theme.colors.raised};

  div {
    height: 100%;
    border-radius: inherit;
    background: ${({ theme }) => theme.colors.accent};
  }
`;

function PickRates({ entries }: { entries: [string, CharacterStats][] }) {
  const { t } = useTranslation();
  const totalPicks = entries.reduce((sum, [, stats]) => sum + (stats?.picks || 0), 0);
  if (totalPicks === 0) return <Text tone="muted">{t("homePage.noPickDataYet")}</Text>;

  return (
    <Stack scroll style={{ maxHeight: 320, paddingRight: 8 }}>
      <PickTable>
        <thead>
          <tr>
            <th>{t("homePage.characterColumn")}</th>
            <th>{t("homePage.matchesColumn")}</th>
            <th>{t("homePage.pickPercentColumn")}</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([name, stats]) => {
            const picks = stats?.picks || 0;
            const percent = (picks / totalPicks) * 100;
            return (
              <tr key={name}>
                <td>
                  <Text size="sm">{name}</Text>
                  <Bar><div style={{ width: `${percent}%` }} /></Bar>
                </td>
                <td><Text size="sm" tone="muted">{picks.toLocaleString()}</Text></td>
                <td><Text size="sm" tone="muted">{percent.toFixed(1)}%</Text></td>
              </tr>
            );
          })}
        </tbody>
      </PickTable>
    </Stack>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

type HomePageProps = {
  currentUser: V2User | null;
};

export function HomePage({ currentUser }: HomePageProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [globalStats, setGlobalStats] = useState<GlobalStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser?.uid) {
      setGlobalStats(null);
      return;
    }
    let mounted = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const result = (await api.getGlobalStats(auth, currentUser.uid)) as
          | { globalStatSet?: GlobalStats }
          | undefined;
        if (!mounted) return;
        setGlobalStats(result?.globalStatSet ?? null);
        if (!result?.globalStatSet)
          setError(t("homePage.statsNotAvailable"));
      } catch {
        if (mounted) {
          setGlobalStats(null);
          setError(t("homePage.unableToLoadStats"));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [currentUser?.uid]);

  const rosterStats = useMemo(() => {
    const base = Object.fromEntries(
      CHARACTER_ROSTER.map((n) => [
        n,
        { picks: 0, superChoice: [] as SuperArtStats[] },
      ]),
    );
    if (globalStats?.globalCharacterChoice) {
      for (const [name, stats] of Object.entries(
        globalStats.globalCharacterChoice,
      )) {
        base[name] = {
          picks: stats?.picks || 0,
          superChoice: normalizeSuperChoices(stats?.superChoice),
        };
      }
    }
    return base as Record<string, CharacterStats>;
  }, [globalStats?.globalCharacterChoice]);

  const characterEntries = useMemo(
    () =>
      Object.entries(rosterStats).sort(
        (a, b) => (b[1]?.picks || 0) - (a[1]?.picks || 0),
      ),
    [rosterStats],
  );

  const mostPlayed = characterEntries[0]?.[0];

  if (!currentUser) return <Centered><Text tone="muted">{t("homePage.signInToView")}</Text></Centered>;

  const wins = [
    { name: t("homePage.player1"), value: globalStats?.globalWinCount?.["1"] || 0, color: colors.accent },
    { name: t("homePage.player2"), value: globalStats?.globalWinCount?.["2"] || 0, color: colors.nameOther },
  ];

  return (
    <Page width={1040}>
      <Stack gap="none">
        <Heading as="h1">{t("homePage.title")}</Heading>
        <Text size="sm" tone="muted">{t("homePage.subtitle")}</Text>
      </Stack>
      <ErrorText>{error}</ErrorText>

      {loading ? (
        <Stack align="center" gap="none" style={{ padding: 64 }}>
          <Spinner size={32} />
          <Text tone="muted">{t("homePage.crunchingData")}</Text>
        </Stack>
      ) : (
        <>
          <Grid columns="1fr 1fr">
            <StatCard
              label={t("homePage.totalMatches")}
              value={(globalStats?.globalNumberOfMatches || 0).toLocaleString()}
            />
            <StatCard label={t("homePage.mostPlayed")} value={mostPlayed || "—"} />
          </Grid>

          <Grid minWidth="420px">
            <Section title={t("homePage.playerWinSpread")}>
              {wins.some((d) => d.value > 0) ? (
                <Donut data={wins} size={256} labelled />
              ) : (
                <Text tone="muted">{t("homePage.noWinsRecorded")}</Text>
              )}
              <Stack align="center">
                <Legend items={wins.map(({ name, color }) => ({ label: name, color }))} />
              </Stack>
            </Section>
            <Section title={t("homePage.characterPickRates")}>
              <PickRates entries={characterEntries} />
            </Section>
          </Grid>

          <Section title={t("homePage.superArtUsage")} accessory={<SuperArtLegend />}>
            <Grid minWidth="104px" gap="lg">
              {characterEntries.map(([name, stats]) => <SuperArtDonut key={name} name={name} stats={stats} />)}
            </Grid>
          </Section>
        </>
      )}
    </Page>
  );
}
