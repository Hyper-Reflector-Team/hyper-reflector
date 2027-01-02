import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ErrorText, Input, PageBody, Row, Section, Spinner, Stack, Tabs, Text } from "../../ui";
import { CountryPicker } from "../CountryPicker";
import { LoadMoreButton, RefreshButton } from "../ListActions";
import { PlayerCard } from "../PlayerCard";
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
      ? undefined
      : t("profilesPage.winsStatLine", { wins: stats?.totalWins ?? 0, games: stats?.totalGames ?? 0 });

  return (
    <PageBody>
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
          <Stack as="ul" gap="xs">
            {search.players.map((user) => (
              <PlayerCard
                key={user.uid ?? user.userName}
                user={user}
                elo={user.accountElo}
                onView={onOpenProfile}
              />
            ))}
          </Stack>
          {search.cursor && (
            <LoadMoreButton disabled={search.loadingMore} onClick={() => void search.loadMore()} />
          )}
        </Section>
      ) : (
        <Section
          title={t("playersPage.leaderboard")}
          accessory={
            <Row>
              {region === "other" && (
                <CountryPicker value={pickedCountry} onChange={setPickedCountry} onClear={() => setPickedCountry(null)} />
              )}
              <RefreshButton disabled={loading} onClick={() => void refresh()} />
            </Row>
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
          {board.entries.length === 0 &&
            (loading ? <Spinner /> : <Text as="p" size="sm" tone="muted">{t("profilesPage.noPlayersYet")}</Text>)}
          <Stack as="ol" gap="xs" aria-busy={loading} style={{ opacity: loading ? 0.6 : 1 }}>
            {board.entries.map((entry, i) => (
              <PlayerCard
                key={entry.user.uid ?? i}
                user={entry.user}
                place={i + 1}
                elo={entry.stats?.accountElo}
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
    </PageBody>
  );
}
