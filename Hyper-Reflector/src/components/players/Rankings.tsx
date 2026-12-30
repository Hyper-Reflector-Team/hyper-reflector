import { useState } from "react";
import { RefreshCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, ErrorText, Input, Page, Row, Section, Spinner, Stack, Tabs, Text } from "../../ui";
import { CountryPicker } from "../CountryPicker";
import { PlayerCard } from "../PlayerCard";
import { PLAYERS_PAGE_WIDTH } from "./pageWidth";
import { useLeaderboard, type LeaderboardEntry, type SortBy } from "./useLeaderboard";
import { usePlayerSearch } from "./usePlayerSearch";

type Region = "all" | "mine" | "other";

type RankingsProps = { ownCountry?: string; onOpenProfile: (uid: string) => void };

export function Rankings({ ownCountry, onOpenProfile }: RankingsProps) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("elo");
  const [region, setRegion] = useState<Region>("all");
  const [pickedCountry, setPickedCountry] = useState<string | null>(null);

  const country = (region === "mine" ? ownCountry : region === "other" ? pickedCountry : null) || null;
  const { board, loading, refresh, loadMore } = useLeaderboard(sortBy, country);
  const search = usePlayerSearch(text);

  const statLine = ({ stats }: LeaderboardEntry) =>
    board.sortBy === "elo"
      ? t("profilesPage.eloStatLine", { elo: stats?.accountElo ?? "—" })
      : t("profilesPage.winsStatLine", { wins: stats?.totalWins ?? 0, games: stats?.totalGames ?? 0 });

  return (
    <Page width={PLAYERS_PAGE_WIDTH}>
      <Input
        type="search"
        aria-label={t("profilesPage.searchPlaceholder")}
        placeholder={t("profilesPage.searchPlaceholder")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      {search.term ? (
        <Section
          title={search.searching ? t("playersPage.searching") : t("profilesPage.resultCount", { count: search.players.length })}
          accessory={
            <Button type="button" size="sm" variant="ghost" onClick={() => setText("")}>
              {t("profilesPage.clear")}
            </Button>
          }
        >
          {search.failed && <ErrorText>{t("profilesPage.searchError")}</ErrorText>}
          {!search.searching && !search.failed && search.players.length === 0 && (
            <Text as="p" size="sm" tone="muted">{t("profilesPage.noPlayersFound", { term: search.term })}</Text>
          )}
          <Stack as="ul">
            {search.players.map((user) => (
              <PlayerCard
                key={user.uid ?? user.userName}
                user={user}
                statLine={
                  user.accountElo !== undefined ? t("profilesPage.eloStatLine", { elo: user.accountElo }) : undefined
                }
                onView={onOpenProfile}
              />
            ))}
          </Stack>
          {search.cursor && (
            <Button type="button" size="sm" block disabled={search.loadingMore} onClick={() => void search.loadMore()}>
              {t("profilesPage.loadMore")}
            </Button>
          )}
        </Section>
      ) : (
        <Section
          title={t("playersPage.leaderboard")}
          accessory={
            <Button type="button" size="sm" variant="ghost" disabled={loading} onClick={() => void refresh()}>
              <RefreshCcw size={12} /> {t("profilesPage.refresh")}
            </Button>
          }
        >
          <Row wrap justify="space-between">
            <Tabs
              label={t("playersPage.sortBy")}
              size="sm"
              active={sortBy}
              onChange={setSortBy}
              items={[
                { id: "elo", label: t("playersPage.elo") },
                { id: "wins", label: t("profilesPage.mostWins") },
              ]}
            />
            <Row wrap>
              {region === "other" && (
                <CountryPicker value={pickedCountry} onChange={setPickedCountry} onClear={() => setPickedCountry(null)} />
              )}
              <Tabs
                label={t("playersPage.region")}
                size="sm"
                active={region}
                onChange={setRegion}
                items={[
                  { id: "all", label: t("profilesPage.filterAll") },
                  { id: "mine", label: t("profilesPage.filterMyRegion"), disabled: !ownCountry },
                  { id: "other", label: t("profilesPage.filterOtherRegion") },
                ]}
              />
            </Row>
          </Row>
          {board.entries.length === 0 &&
            (loading ? <Spinner size={18} /> : <Text as="p" size="sm" tone="muted">{t("profilesPage.noPlayersYet")}</Text>)}
          <Stack as="ol" aria-busy={loading} style={{ opacity: loading ? 0.6 : 1 }}>
            {board.entries.map((entry, i) => (
              <PlayerCard
                key={entry.user.uid ?? i}
                user={entry.user}
                rank={i + 1}
                statLine={statLine(entry)}
                onView={onOpenProfile}
              />
            ))}
          </Stack>
          {board.entries.length > 0 && (
            <Button type="button" size="sm" block disabled={!board.cursor || loading} onClick={() => void loadMore()}>
              {board.cursor ? t("profilesPage.loadMore") : t("profilesPage.endOfList")}
            </Button>
          )}
        </Section>
      )}
    </Page>
  );
}
