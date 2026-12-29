import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Award, RefreshCcw, Search, Trophy, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "../external-api/requests";
import { auth } from "../utils/firebase";
import type { V2User } from "../types";
import { CountryPicker } from "../components/CountryPicker";
import { PlayerCard, type PlayerSummary } from "../components/PlayerCard";
import {
  Button, Centered, ErrorText, Grid, Heading, Input, Page, Row, Section, Spinner, Stack, Tabs, Text,
} from "../ui";

// ── Types ──────────────────────────────────────────────────────────────────────

type RegionFilter = { type: "all" | "mine" | "other"; code: string | null };

type LeaderboardEntry = {
  user: PlayerSummary;
  stats?: { accountElo?: number; totalWins?: number; totalGames?: number };
};

type LeaderboardState = {
  entries: LeaderboardEntry[];
  cursor: string | null;
  loading: boolean;
};

type LeaderboardMap = { elo: LeaderboardState; wins: LeaderboardState };

const INIT_BOARD: LeaderboardState = {
  entries: [],
  cursor: null,
  loading: false,
};

// ── Main component ─────────────────────────────────────────────────────────────

type ProfilesPageProps = {
  currentUser: V2User | null;
  onViewProfile: (uid: string) => void;
};

export function ProfilesPage({
  currentUser,
  onViewProfile,
}: ProfilesPageProps) {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<PlayerSummary[]>([]);
  const [searchCursor, setSearchCursor] = useState<string | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [boards, setBoards] = useState<LeaderboardMap>({
    elo: INIT_BOARD,
    wins: INIT_BOARD,
  });

  const [regionFilters, setRegionFilters] = useState<{ elo: RegionFilter; wins: RegionFilter }>({
    elo: { type: "all", code: null },
    wins: { type: "all", code: null },
  });

  const trimmed = useMemo(() => searchTerm.trim(), [searchTerm]);

  // Cursor is passed explicitly so this callback is stable (no closing over state)
  const performSearch = useCallback(
    async (term: string, reset: boolean, cursor: string | null) => {
      if (!auth.currentUser || !term) return;
      setSearchLoading(true);
      setSearchError(null);
      try {
        const res = await api.searchUsers(auth, term, reset ? null : cursor);
        const users = (res?.users ?? []) as PlayerSummary[];
        setSearchResults((prev) => (reset ? users : [...prev, ...users]));
        setSearchCursor(res?.nextCursor ?? null);
      } catch {
        setSearchError(t("profilesPage.searchError"));
      } finally {
        setSearchLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!trimmed) {
      setSearchResults([]);
      setSearchCursor(null);
      setSearchError(null);
      return;
    }
    const timeoutId = setTimeout(() => void performSearch(trimmed, true, null), 350);
    return () => clearTimeout(timeoutId);
  }, [trimmed, performSearch]);

  const countryFor = ({ type, code }: RegionFilter) =>
    (type === "mine" ? currentUser?.countryCode : type === "other" ? code : null) || null;
  const boardCountries = { elo: countryFor(regionFilters.elo), wins: countryFor(regionFilters.wins) };
  const latestRequest = useRef({ elo: 0, wins: 0 });

  const fetchBoard = useCallback(
    async (kind: "elo" | "wins", country: string | null, cursor: string | null) => {
      if (!auth.currentUser) return;
      const request = ++latestRequest.current[kind];
      setBoards((prev) => ({
        ...prev,
        [kind]: cursor ? { ...prev[kind], loading: true } : { ...INIT_BOARD, loading: true },
      }));
      const res = await api.getLeaderboard(auth, { sortBy: kind, country, cursor });
      // The filter may have changed while this was loading.
      if (request !== latestRequest.current[kind]) return;
      const loaded = (res?.entries ?? []) as LeaderboardEntry[];
      setBoards((prev) => {
        const known = new Set(prev[kind].entries.map((entry) => entry.user.uid));
        return {
          ...prev,
          [kind]: {
            entries: [...prev[kind].entries, ...loaded.filter((entry) => !known.has(entry.user.uid))],
            cursor: res?.nextCursor ?? null,
            loading: false,
          },
        };
      });
    },
    [],
  );

  useEffect(() => {
    if (currentUser?.uid) void fetchBoard("elo", boardCountries.elo, null);
  }, [currentUser?.uid, boardCountries.elo, fetchBoard]);

  useEffect(() => {
    if (currentUser?.uid) void fetchBoard("wins", boardCountries.wins, null);
  }, [currentUser?.uid, boardCountries.wins, fetchBoard]);

  if (!currentUser) return <Centered><Text tone="muted">{t("profilesPage.signInToBrowse")}</Text></Centered>;

  const renderBoard = (kind: "elo" | "wins", icon: LucideIcon, title: string, desc: string) => {
    const board = boards[kind];
    const filter = regionFilters[kind];
    const setFilter = (type: RegionFilter["type"], code: string | null = null) =>
      setRegionFilters((prev) => ({ ...prev, [kind]: { type, code } }));

    return (
      <Section
        title={title}
        icon={icon}
        accessory={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void fetchBoard(kind, boardCountries[kind], null)}
          >
            <RefreshCcw size={12} /> {t("profilesPage.refresh")}
          </Button>
        }
      >
        <Text as="p" size="sm" tone="muted">{desc}</Text>
        <Row wrap>
          <Tabs
            label={title}
            size="sm"
            active={filter.type}
            onChange={(type) => setFilter(type)}
            items={[
              { id: "all", label: t("profilesPage.filterAll") },
              { id: "mine", label: t("profilesPage.filterMyRegion") },
              { id: "other", label: t("profilesPage.filterOtherRegion") },
            ]}
          />
          {filter.type === "other" && (
            <CountryPicker
              value={filter.code}
              onChange={(code) => setFilter("other", code)}
              onClear={() => setFilter("other", null)}
            />
          )}
        </Row>
        {board.entries.length === 0 && !board.loading && (
          <Text as="p" size="sm" tone="muted">{t("profilesPage.noPlayersYet")}</Text>
        )}
        <Stack as="ol">
          {board.entries.map((entry, i) => (
            <PlayerCard
              key={`${kind}-${entry.user.uid ?? i}`}
              user={entry.user}
              rank={i + 1}
              statLine={
                kind === "elo"
                  ? t("profilesPage.eloStatLine", { elo: entry.stats?.accountElo ?? "—" })
                  : t("profilesPage.winsStatLine", {
                      wins: entry.stats?.totalWins ?? 0,
                      games: entry.stats?.totalGames ?? 0,
                    })
              }
              onView={onViewProfile}
            />
          ))}
        </Stack>
        {board.loading && <Spinner size={18} />}
        {board.entries.length > 0 && (
          <Button
            type="button"
            size="sm"
            block
            disabled={!board.cursor || board.loading}
            onClick={() => void fetchBoard(kind, boardCountries[kind], board.cursor)}
          >
            {board.cursor ? t("profilesPage.loadMore") : t("profilesPage.endOfList")}
          </Button>
        )}
      </Section>
    );
  };

  return (
    <Page width={1040}>
      <Stack gap="none">
        <Heading as="h1">{t("profilesPage.title")}</Heading>
        <Text size="sm" tone="muted">{t("profilesPage.subtitle")}</Text>
      </Stack>

      <Stack>
        <Row>
          <Search size={16} />
          <Input
            type="text"
            aria-label={t("profilesPage.searchPlaceholder")}
            placeholder={t("profilesPage.searchPlaceholder")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </Row>
        <ErrorText>{searchError}</ErrorText>
        {trimmed && (
          <Section
            title={t("profilesPage.resultCount", { count: searchResults.length })}
            accessory={
              <Button type="button" size="sm" variant="ghost" onClick={() => setSearchTerm("")}>
                {t("profilesPage.clear")}
              </Button>
            }
          >
            {searchLoading && searchResults.length === 0 && <Spinner size={18} />}
            {!searchLoading && searchResults.length === 0 && (
              <Text as="p" size="sm" tone="muted">{t("profilesPage.noPlayersFound", { term: trimmed })}</Text>
            )}
            <Stack as="ul">
              {searchResults.map((user) => (
                <PlayerCard
                  key={user.uid ?? user.userName}
                  user={user}
                  statLine={
                    user.accountElo !== undefined
                      ? t("profilesPage.eloStatLine", { elo: user.accountElo })
                      : undefined
                  }
                  onView={onViewProfile}
                />
              ))}
            </Stack>
            {searchResults.length > 0 && searchCursor && (
              <Button
                type="button"
                size="sm"
                block
                disabled={searchLoading}
                onClick={() => void performSearch(trimmed, false, searchCursor)}
              >
                {t("profilesPage.loadMoreResults")}
              </Button>
            )}
          </Section>
        )}
      </Stack>

      <Heading>{t("profilesPage.leaderboards")}</Heading>
      <Grid minWidth="420px" style={{ alignItems: "start" }}>
        {renderBoard("elo", Award, t("profilesPage.highestElo"), t("profilesPage.topRatedCompetitors"))}
        {renderBoard("wins", Trophy, t("profilesPage.mostWins"), t("profilesPage.mostRecordedWins"))}
      </Grid>
    </Page>
  );
}
