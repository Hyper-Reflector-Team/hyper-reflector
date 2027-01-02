import { FORMAT_LABELS } from "../tournament/formats";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useConnectionLabel } from "../../hooks/useConnectionLabel";
import { useRankName } from "../../hooks/useRankName";
import { getRank } from "../../ranks";
import api from "../../external-api/requests";
import { auth } from "../../utils/firebase";
import type { V2User, TournamentHistoryEntry, UserTitleData } from "../../types";
import { CountryFlag } from "../CountryFlag";
import { PlayerName } from "../PlayerName";
import { RankProgress } from "../RankProgress";
import { UserTitle } from "../UserTitle";
import { EditProfileDialog } from "./EditProfileDialog";
import { MatchReplay, type ReplayFrame } from "../MatchReplay";
import { MatchCard } from "../profile/MatchCard";
import type { PlayerMatch, PlayerStats, ProfileData } from "../profile/types";
import { useMatchDetails } from "../profile/useMatchDetails";
import { SuperArtDonut, SuperArtLegend } from "../stats/SuperArtDonut";
import { LoadMoreButton, RefreshButton } from "../ListActions";
import { ModBadge } from "../moderation/ModBadge";
import { StaffControls } from "../moderation/StaffControls";
import { readPositionReplayFile } from "../../utils/matchFiles";
import {
  Avatar, Badge, Button, Grid, Heading, PageBody, Row, Section, Spinner, Stack, StatCard, Text,
} from "../../ui";

// Position replay is an unfinished prototype (parsing is fragile, no UI polish) —
// hidden until it's ready. Flip to true to bring it back for local testing.
const SHOW_POSITION_REPLAY_PROTOTYPE = false;

type PlayerProfileProps = {
  profileUid: string;
  currentUser: V2User | null;
  /** The same player in a lobby, if they're online. */
  online?: V2User;
  /** Leave out when there is nothing to go back to. */
  onUserUpdated?: (updated: Partial<V2User>) => void;
  onNavigateToProfile?: (uid: string) => void;
};

export function PlayerProfile({
  profileUid,
  currentUser,
  online,
  onUserUpdated,
  onNavigateToProfile,
}: PlayerProfileProps) {
  const { t } = useTranslation();
  const connection = useConnectionLabel(online?.connectionQuality);
  const rankName = useRankName();
  const isSelf = !!currentUser && currentUser.uid === profileUid;
  const canEdit = isSelf;

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [playerStats, setPlayerStats] = useState<PlayerStats | null>(null);
  const [titles, setTitles] = useState<UserTitleData[]>([]);
  const [matches, setMatches] = useState<PlayerMatch[]>([]);
  const [matchCursor, setMatchCursor] = useState<{
    last?: string | null;
    first?: string | null;
  }>({});
  const [profileLoading, setProfileLoading] = useState(true);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [charOpen, setCharOpen] = useState(false);
  const [matchesOpen, setMatchesOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const { expandedId, fetchingId, details, toggle, reset: resetDetails } = useMatchDetails();
  const [replayFrames, setReplayFrames] = useState<ReplayFrame[] | null>(null);
  const [tournamentHistoryOpen, setTournamentHistoryOpen] = useState(false);
  const [tournamentHistory, setTournamentHistory] = useState<TournamentHistoryEntry[]>([]);
  const [tournamentHistoryCursor, setTournamentHistoryCursor] = useState<string | null>(null);
  const [tournamentHistoryLoading, setTournamentHistoryLoading] = useState(false);

  // ── Load profile ─────────────────────────────────────────────────────────────

  const loadProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    setProfileLoading(true);
    setPlayerStats(null);
    setMatches([]);
    setMatchCursor({});
    resetDetails();
    setTournamentHistory([]);
    setTournamentHistoryCursor(null);
    try {
      const [userData, statsData, titlesData] = await Promise.all([
        api.getUserData(auth, profileUid),
        api.getPlayerStats(auth, profileUid),
        canEdit ? api.getAllTitles(auth, profileUid) : Promise.resolve(null),
      ]);
      if (userData) {
        const p = userData as ProfileData;
        setProfile(p);
      }
      if (statsData?.playerStatSet)
        setPlayerStats(statsData.playerStatSet as PlayerStats);
      else if (statsData) setPlayerStats(statsData as PlayerStats);

      if (canEdit) {
        const serverTitles: UserTitleData[] = Array.isArray(
          titlesData?.titleData?.titles,
        )
          ? (titlesData.titleData.titles as UserTitleData[])
          : [];
        const assignedFlairs: UserTitleData[] = Array.isArray(
          (userData as ProfileData)?.assignedFlairs,
        )
          ? (userData as ProfileData).assignedFlairs!
          : [];
        const merged: UserTitleData[] = [...serverTitles];
        const seen = new Set(serverTitles.map((title) => title.title));
        for (const f of assignedFlairs) {
          if (!seen.has(f.title)) {
            merged.push(f);
            seen.add(f.title);
          }
        }
        setTitles(merged);
      }
    } catch (err) {
      console.error("[v2] PlayerProfile: loadProfile failed", err);
    } finally {
      setProfileLoading(false);
    }
  }, [profileUid, canEdit, resetDetails]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  // ── Load matches ─────────────────────────────────────────────────────────────

  // Cursors passed explicitly so this callback is stable and doesn't re-trigger effects
  const fetchMatches = useCallback(
    async (
      direction: "initial" | "next" | "prev",
      cursorLast: string | null | undefined,
      cursorFirst: string | null | undefined,
    ) => {
      if (!auth.currentUser) return;
      setMatchesLoading(true);
      try {
        const nextCursor = direction === "next" ? (cursorLast ?? null) : null;
        const prevCursor = direction === "prev" ? (cursorFirst ?? null) : null;
        const res = await (
          api.getUserMatches as unknown as (
            auth: unknown,
            uid: string,
            last?: string | null,
            first?: string | null,
          ) => Promise<any>
        )(auth, profileUid, nextCursor, prevCursor);
        if (res?.matches) {
          setMatches(res.matches as PlayerMatch[]);
          setMatchCursor({ last: res.lastVisible, first: res.firstVisible });
        } else if (direction === "initial") {
          setMatches([]);
          setMatchCursor({});
        }
      } catch (err) {
        console.error("[v2] PlayerProfile: fetchMatches failed", err);
      } finally {
        setMatchesLoading(false);
      }
    },
    [profileUid],
  );

  useEffect(() => {
    if (matchesOpen && matches.length === 0)
      void fetchMatches("initial", null, null);
  }, [matchesOpen, fetchMatches, matches.length]);

  // ── Load tournament history ──────────────────────────────────────────────────

  const fetchTournamentHistory = useCallback(
    async (reset: boolean) => {
      if (!auth.currentUser) return;
      setTournamentHistoryLoading(true);
      try {
        const res = await api.getPlayerTournamentHistory(auth, profileUid, 10, reset ? null : tournamentHistoryCursor);
        const entries: TournamentHistoryEntry[] = res?.entries ?? [];
        setTournamentHistory((prev) => (reset ? entries : [...prev, ...entries]));
        setTournamentHistoryCursor(res?.nextCursor ?? null);
      } catch (err) {
        console.error("[v2] PlayerProfile: fetchTournamentHistory failed", err);
      } finally {
        setTournamentHistoryLoading(false);
      }
    },
    [profileUid, tournamentHistoryCursor],
  );

  useEffect(() => {
    if (tournamentHistoryOpen && tournamentHistory.length === 0) void fetchTournamentHistory(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentHistoryOpen]);

  useEffect(() => {
    if (!SHOW_POSITION_REPLAY_PROTOTYPE) return;
    if (!matchesOpen || replayFrames) return;
    void readPositionReplayFile().then((raw) => {
      if (!raw) return;
      try {
        const data = JSON.parse(raw);
        if (Array.isArray(data?.frames) && data.frames.length > 0) {
          const rawFrames = data.frames as unknown[][];
          const parsed: ReplayFrame[] = rawFrames.map((f) => ({
            p1x: f[0] as number, p1y: f[1] as number,
            p2x: f[2] as number, p2y: f[3] as number,
            p1hp:      (f[4]  as number) ?? null,
            p2hp:      (f[5]  as number) ?? null,
            p1sa:      (f[6]  as number) ?? null,
            p2sa:      (f[7]  as number) ?? null,
            projs:     Array.isArray(f[8]) ? f[8] as [number, number][] : [],
            p1stun:    (f[9]  as number) ?? null,
            p2stun:    (f[10] as number) ?? null,
            p1stunMax: (f[11] as number) ?? null,
            p2stunMax: (f[12] as number) ?? null,
            p1dizzy:   false,
            p2dizzy:   false,
            p1crouch:  (f[17] as number) === 32 || (f[17] as number) === 33,
            p2crouch:  (f[18] as number) === 32 || (f[18] as number) === 33,
          }));
          // Stateful dizzy detection — mirrors effie's is_stunned logic:
          // set when stun_activate fires (=1) or stun_timer is counting down (1-249)
          // clear when stun_timer hits 0 or resets to >=250 and activate is not firing
          let p1Dizzy = false, p2Dizzy = false;
          for (let i = 0; i < rawFrames.length; i++) {
            const f = rawFrames[i];
            const p1Timer    = f[13] as number;
            const p2Timer    = f[14] as number;
            const p1Activate = f[15] as number;
            const p2Activate = f[16] as number;
            if (p1Activate === 1 || (p1Timer > 0 && p1Timer < 250)) p1Dizzy = true;
            if (p2Activate === 1 || (p2Timer > 0 && p2Timer < 250)) p2Dizzy = true;
            if (p1Dizzy && p1Activate !== 1 && (p1Timer === 0 || p1Timer >= 250)) p1Dizzy = false;
            if (p2Dizzy && p2Activate !== 1 && (p2Timer === 0 || p2Timer >= 250)) p2Dizzy = false;
            parsed[i].p1dizzy = p1Dizzy;
            parsed[i].p2dizzy = p2Dizzy;
          }
          // Latch HP at 0 once a player is KO'd — prevents spurious reset during KO animation
          let p1Dead = false, p2Dead = false;
          for (const frame of parsed) {
            if (frame.p1hp === 0) p1Dead = true;
            if (frame.p2hp === 0) p2Dead = true;
            if (p1Dead) frame.p1hp = 0;
            if (p2Dead) frame.p2hp = 0;
          }
          setReplayFrames(parsed);
        }
      } catch { /* ignore malformed file */ }
    });
  }, [matchesOpen, replayFrames]);

  // ── Derived ───────────────────────────────────────────────────────────────────

  const winStats = useMemo(() => {
    const totalGames = playerStats?.totalGames ?? 0;
    const totalWins = playerStats?.totalWins ?? 0;
    const totalLosses = playerStats?.totalLosses ?? 0;
    const winRate =
      totalGames > 0 ? ((totalWins / totalGames) * 100).toFixed(1) : "0.0";
    return { totalGames, totalWins, totalLosses, winRate };
  }, [playerStats]);

  const characterEntries = useMemo(() => {
    if (!playerStats?.characters) return [];
    return Object.entries(playerStats.characters).sort(
      (a, b) => (b[1]?.picks || 0) - (a[1]?.picks || 0),
    );
  }, [playerStats]);

  const elo = playerStats?.accountElo ?? profile?.accountElo;
  const displayElo = elo !== undefined && elo !== null ? Math.round(elo) : null;

  const aliases = Array.isArray(profile?.knownAliases) ? profile.knownAliases : [];
  const winStreak = profile?.winStreak ?? 0;

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <PageBody>
      <Section
        title={t("header.profile")}
        accessory={
          <Row>
            {canEdit && (
              <Button type="button" size="sm" disabled={profileLoading || !profile} onClick={() => setEditing(true)}>
                <Pencil size={12} /> {t("playerProfilePage.editProfile")}
              </Button>
            )}
            <RefreshButton disabled={profileLoading} onClick={() => void loadProfile()} />
          </Row>
        }
      >
        <Stack gap="lg">
          {profileLoading ? (
            <Spinner />
          ) : profile ? (
            <>
              <Row wrap gap="lg" align="start">
                <Avatar
                  name={profile.userName || t("playerProfilePage.unknownFallback")}
                  src={profile.userProfilePic}
                  size={80}
                />
                <Stack grow gap="xs" align="start">
                  <Row wrap>
                    <CountryFlag code={profile.countryCode} />
                    <PlayerName name={profile.userName ?? ""} tag={profile.tag} extra={connection}>
                      <Heading as="h3">{profile.userName}</Heading>
                    </PlayerName>
                    <ModBadge show={profile.isModerator} />
                    {isSelf && <Text size="sm" tone="muted">{t("playerProfilePage.you")}</Text>}
                  </Row>
                  <UserTitle title={profile.userTitle} size="sm" />
                  <Text size="sm" tone="muted">
                    {t("playerProfilePage.joined", {
                      date: profile.createdAt
                        ? new Date(profile.createdAt).toLocaleDateString()
                        : t("playerProfilePage.joinedUnknown"),
                    })}
                  </Text>
                  {winStreak > 0 && (
                    <Text size="sm">{t("playerProfilePage.winStreak", { count: winStreak })}</Text>
                  )}
                  {aliases.length > 0 && (
                    <Row>
                      <Text size="sm" tone="muted">
                        {t("playerProfilePage.akaAlias", { alias: aliases[aliases.length - 1] })}
                      </Text>
                      {aliases.length > 1 && (
                        <Badge title={aliases.slice(0, -1).join(", ")}>
                          {t("playerProfilePage.moreCount", { count: aliases.length - 1 })}
                        </Badge>
                      )}
                    </Row>
                  )}
                </Stack>
                {displayElo !== null && (
                  <Row gap="md" style={{ width: 300 }}>
                    <img src={getRank(displayElo).image} alt="" width={80} height={80} />
                    <Stack grow gap="xs">
                      <Row align="baseline" justify="space-between">
                        <Text bold size="lg">{rankName(getRank(displayElo))}</Text>
                        <Text tone="muted">{t("playerList.elo", { elo: displayElo })}</Text>
                      </Row>
                      <RankProgress elo={displayElo} />
                    </Stack>
                  </Row>
                )}
              </Row>
              <StaffControls key={profileUid} uid={profileUid} profile={profile} onChanged={() => void loadProfile()} />
              <Grid columns="repeat(4, 1fr)">
                <StatCard label={t("playerProfilePage.totalGames")} value={winStats.totalGames} />
                <StatCard label={t("playerProfilePage.wins")} value={winStats.totalWins} />
                <StatCard label={t("playerProfilePage.losses")} value={winStats.totalLosses} />
                <StatCard label={t("playerProfilePage.winRate")} value={`${winStats.winRate}%`} />
              </Grid>
            </>
          ) : (
            <Text tone="muted">{t("playerProfilePage.profileUnavailable")}</Text>
          )}
        </Stack>
      </Section>

      <Section
        title={t("playerProfilePage.characterUsage")}
        open={charOpen}
        onToggle={() => setCharOpen((open) => !open)}
      >
        {characterEntries.length === 0 ? (
          <Text size="sm" tone="muted">{t("playerProfilePage.noCharacterData")}</Text>
        ) : (
          <>
            <SuperArtLegend />
            <Grid minWidth="150px" gap="lg">
              {characterEntries.map(([name, stats]) => (
                <SuperArtDonut key={name} name={name} stats={stats} size={112} showPicks />
              ))}
            </Grid>
          </>
        )}
      </Section>

      <Section
        title={t("playerProfilePage.recentMatches")}
        open={matchesOpen}
        onToggle={() => setMatchesOpen((open) => !open)}
        accessory={
          matchesOpen && (
            <Row>
              <Button
                type="button"
                size="sm"
                disabled={!matchCursor.first || matchesLoading}
                onClick={() => void fetchMatches("prev", matchCursor.last, matchCursor.first)}
              >
                {t("playerProfilePage.newer")}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!matchCursor.last || matchesLoading}
                onClick={() => void fetchMatches("next", matchCursor.last, matchCursor.first)}
              >
                {t("playerProfilePage.older")}
              </Button>
            </Row>
          )
        }
      >
        {SHOW_POSITION_REPLAY_PROTOTYPE && replayFrames && replayFrames.length > 0 && (
          <Stack gap="xs">
            <Text size="sm" tone="muted">{t("playerProfilePage.lastGamePositionReplay")}</Text>
            <MatchReplay frames={replayFrames} />
          </Stack>
        )}
        {matchesLoading ? (
          <Spinner />
        ) : matches.length === 0 ? (
          <Text size="sm" tone="muted">{t("playerProfilePage.noMatchesRecorded")}</Text>
        ) : (
          <Stack gap="xs">{matches.map((match, i) => {
            const matchKey = match.sessionId || match.id || `${i}`;
            return (
              <MatchCard
                key={match.id ?? `${match.sessionId}-${i}`}
                match={match}
                expanded={expandedId === matchKey}
                loading={fetchingId === matchKey}
                detail={details[matchKey]}
                onToggle={() => void toggle(matchKey, profileUid)}
                onOpenProfile={onNavigateToProfile}
              />
            );
          })}</Stack>
        )}
      </Section>

      <Section
        title={t("tournamentPage.tournamentHistory")}
        open={tournamentHistoryOpen}
        onToggle={() => setTournamentHistoryOpen((open) => !open)}
      >
        {tournamentHistoryLoading && tournamentHistory.length === 0 ? (
          <Spinner />
        ) : tournamentHistory.length === 0 ? (
          <Text size="sm" tone="muted">{t("tournamentPage.noTournamentHistory")}</Text>
        ) : (
          tournamentHistory.map((entry) => (
            <Row key={entry.id} justify="space-between">
              <div style={{ minWidth: 0 }}>
                <Text as="p" truncate>{entry.tournamentName}</Text>
                <Text as="p" size="sm" tone="muted">
                  {t(FORMAT_LABELS[entry.format])}
                  {" · "}
                  {entry.completedAt
                    ? new Date(entry.completedAt).toLocaleDateString()
                    : t("playerProfilePage.unknownDate")}
                </Text>
              </div>
              <Badge tone={entry.placement === 1 ? "accent" : "muted"}>
                {entry.placement === 1
                  ? t("tournamentPage.placementFirst")
                  : entry.placement === 2
                    ? t("tournamentPage.placementSecond")
                    : entry.note ?? "—"}
              </Badge>
            </Row>
          ))
        )}
        {tournamentHistoryCursor && (
          <LoadMoreButton disabled={tournamentHistoryLoading} onClick={() => void fetchTournamentHistory(false)} />
        )}
      </Section>

      {editing && profile && (
        <EditProfileDialog
          profile={profile}
          titles={titles}
          onClose={() => setEditing(false)}
          onSaved={(changes) => {
            setProfile({ ...profile, ...changes } as ProfileData);
            onUserUpdated?.(changes);
            // The server looks up the new picture.
            if (changes.gravEmail !== undefined) void loadProfile();
          }}
        />
      )}
    </PageBody>
  );
}
