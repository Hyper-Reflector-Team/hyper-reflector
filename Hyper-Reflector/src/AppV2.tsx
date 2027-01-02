import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { onAuthStateChanged } from "firebase/auth";
import { AppLayout } from "./components/shell/AppLayout";
import { MainMenu, type Page } from "./components/shell/MainMenu";
import { MenuButton } from "./components/shell/MenuButton";
import { NotificationsMenu } from "./components/shell/NotificationsMenu";
import { BannedScreen } from "./components/moderation/BannedScreen";
import { OwnStreamBar } from "./components/stream/OwnStreamBar";
import { ConnectionNotices } from "./components/shell/ConnectionNotices";
import { useStreamWindowSync } from "./hooks/useStreamWindowSync";
import { useBracketWindowSync } from "./hooks/useBracketWindowSync";
import { EloPopup } from "./components/shell/EloPopup";
import { RankedMatchPopup } from "./components/shell/RankedMatchPopup";
import { LobbySidebar } from "./components/lobby/LobbySidebar";
import { MOCK_HOST_UID, MOCK_SEARCHING_COUNT, isDebugLobbyId, withMockMatches } from "./debug/mockLobby";
import { EloPreview } from "./debug/EloPreview";
import { useMockTitles } from "./debug/useMockTitles";
import { Centered, Row, StatusDot, Text, TiledBackground, UiProvider, type Tone } from "./ui";
import { LobbyPage } from "./pages/LobbyPage";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";
import { GuestPlayPage } from "./pages/GuestPlayPage";
import { OfflinePage } from "./pages/OfflinePage";
import { CodeMatchPage } from "./pages/CodeMatchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { getGameName, RANKED_GAME_ROM } from "./games";
import { LabPage } from "./pages/LabPage";
import { TournamentPage, type PoolsView } from "./pages/TournamentPage";
import { PlayersPage, type PlayersView } from "./pages/PlayersPage";
import { LobbySelector } from "./components/LobbySelector";
import { useWebSocket } from "./hooks/useWebSocket";
import { isStaff } from "./moderation/types";
import { auth, logout } from "./utils/firebase";
import { loadProfile, placeholderUser, rememberUser } from "./utils/signedInUser";
import { useSettingsStore } from "./state/store";
import {
  ensureDefaultChallengeSound,
  ensureDefaultEmulatorPath,
  ensureDefaultMentionSound,
  ensureDefaultWinSound,
  isTauriEnv,
} from "./utils/pathSettings";
import type { ConnectionStatus, V2User } from "./types";

const STATUS_TONE: Record<ConnectionStatus, Tone> = {
  connected: "good",
  connecting: "warn",
  disconnected: "muted",
  error: "bad",
};

const PROFILE_RETRY_MS = 30_000;

type AuthState = "loading" | "unauthenticated" | "authenticated";

function AppV2Inner() {
  const { t } = useTranslation();

  const [authState, setAuthState] = useState<AuthState>("loading");
  const [authView, setAuthView] = useState<"login" | "signup" | "guest" | "offline">("login");
  const [user, setUser] = useState<V2User | null>(null);
  const [hasProfile, setHasProfile] = useState(false);
  const showUser = (shown: V2User) => {
    setUser(shown);
    rememberUser(shown);
  };
  const [page, setPage] = useState<Page>("lobby");
  const [playersView, setPlayersView] = useState<PlayersView>("rankings");
  /** Someone else's profile, and the page to go back to. */
  const [viewedProfile, setViewedProfile] = useState<{ uid: string; from: Page } | null>(null);
  const [lobbySelectorOpen, setLobbySelectorOpen] = useState(false);
  const notifMuted = useSettingsStore((s) => s.notificationsMuted);
  const setNotifMuted = useSettingsStore((s) => s.setNotificationsMuted);
  const isAfk = useSettingsStore((s) => s.isAfkPref);
  const setIsAfkPref = useSettingsStore((s) => s.setIsAfkPref);
  const emulatorPathSetting = useSettingsStore((s) => s.emulatorPath);

  const {
    status,
    isReconnecting,
    lobbyUsers,
    allLobbyUsers,
    messages,
    allLobbyMessages,
    subscribedLobbyIds,
    activeLobbyId,
    setActiveLobbyId,
    lobbyList,
    selfPings,
    measuringUids,
    searchingPlayers,
    challengedUids,
    unreachableUids,
    measurePingNow,
    tournamentChangeSignals,
    sendTournamentSubscribe,
    sendTournamentUnsubscribe,
    isInMatch,
    isRankQueued,
    eloMatch,
    rankQueuePending,
    sendMessage,
    subscribeLobby,
    unsubscribeLobby,
    reorderLobbies,
    createLobby,
    sendChallenge,
    acceptChallenge,
    declineChallenge,
    toggleRankQueue,
    rankQueueAccept,
    rankQueueDecline,
    setAfk,
    lobbyPasswords,
    lobbyJoinError,
    clearLobbyJoinError,
    startMockSpectateTest,
    recordMockReplay,
    watchMockMatch,
    playRelayedMockMatch,
    codeMatch,
    streams,
    role,
    mute,
    ban,
    deleteMessage,
    retryConnection,
    connectionProblem,
    relayProblem,
  } = useWebSocket(user, notifMuted);
  useStreamWindowSync(streams, user, mute, isStaff(role));
  const liveUpdates = {
    tournamentChangeSignals,
    sendTournamentSubscribe,
    sendTournamentUnsubscribe,
    connected: status === "connected",
  };
  useBracketWindowSync(user?.uid ?? null, liveUpdates);

  const isBanned = !!ban;
  const { leave: stopWatching } = streams.watch;
  useEffect(() => {
    if (isBanned) stopWatching();
  }, [isBanned, stopWatching]);

  // The saved path can belong to a copy of the app that was moved or deleted.
  useEffect(() => {
    if (!isTauriEnv()) return;
    ensureDefaultEmulatorPath().catch((err) => console.error("Could not find the emulator", err));
  }, []);

  // Ensure bundled default sound paths are populated (especially after reset).
  useEffect(() => {
    if (!isTauriEnv()) return;
    void ensureDefaultChallengeSound(emulatorPathSetting);
    void ensureDefaultMentionSound(emulatorPathSetting);
    void ensureDefaultWinSound(emulatorPathSetting);
  }, [emulatorPathSetting]);

  // Re-propagate persisted AFK state to server whenever the socket becomes connected.
  useEffect(() => {
    if (status === 'connected' && user && isAfk) {
      setAfk(true);
    }
  }, [status, user?.uid]);

  useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setAuthState("unauthenticated");
        return;
      }

      const profile = await loadProfile(firebaseUser);
      if (!profile) console.warn("[v2] Could not load the profile, using a placeholder");
      setHasProfile(!!profile);
      showUser(profile ?? placeholderUser(firebaseUser));
      setAuthState("authenticated");
    });
  }, []);

  // The app started without the server, so the real profile comes later.
  const needsProfile = !!user && !hasProfile && status === "connected";
  useEffect(() => {
    if (!needsProfile) return;
    let isOver = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      const profile = auth.currentUser && (await loadProfile(auth.currentUser));
      if (isOver) return;
      if (!profile) {
        timer = setTimeout(load, PROFILE_RETRY_MS);
        return;
      }
      setHasProfile(true);
      showUser(profile);
    };
    void load();
    return () => {
      isOver = true;
      clearTimeout(timer);
    };
  }, [needsProfile]);

  const handleLogout = () => {
    setUser(null);
    setAuthState("unauthenticated");
    setPage("lobby");
    setPlayersView("rankings");
    setViewedProfile(null);
  };

  const [poolsView, setPoolsView] = useState<PoolsView>({ tab: "online", tournamentId: null });

  const showPlayers = (view: PlayersView) => {
    setPlayersView(view);
    setViewedProfile(null);
    setPage("players");
  };

  const searchingForGame = useMemo(
    () => searchingPlayers.filter(({ gameName }) => gameName === RANKED_GAME_ROM).map(({ user }) => user),
    [searchingPlayers],
  );

  const handleViewProfile = (uid: string) => {
    if (uid === user?.uid) return showPlayers("me");
    setViewedProfile((prev) => ({ uid, from: prev?.from ?? page }));
    setPage("players");
  };

  const handleNavigate = (p: Page) => {
    if (p === "pools" && page === "pools") setPoolsView({ ...poolsView, tournamentId: null });
    setViewedProfile(null);
    setPage(p);
  };

  const handleChallenge = (uid: string) => {
    void sendChallenge(uid);
  };

  const activeLobby = lobbyList.find((l) => l.name === activeLobbyId);
  const isDebugLobby = isDebugLobbyId(activeLobbyId);
  const shownUsers = useMockTitles(lobbyUsers, isDebugLobby, user?.uid);

  const handleAcceptChallenge = (messageId: string) => {
    void acceptChallenge(messageId);
  };

  const handleDeclineChallenge = (messageId: string) => {
    void declineChallenge(messageId);
  };

  const handleSetIsRankQueued = (isQueue: boolean) => {
    toggleRankQueue(isQueue, RANKED_GAME_ROM);
  };

  const handleToggleAfk = () => {
    const next = !isAfk;
    setIsAfkPref(next);
    setAfk(next);
  };

  // Merge live ping data and hook-managed rank queue state into the current user.
  const effectiveUser: V2User | null = user
    ? {
        ...user,
        lastKnownPings: selfPings.length > 0 ? selfPings : user.lastKnownPings,
        isRankQueued,
        isAfk,
      }
    : null;

  const onlineUsers = Object.values(allLobbyUsers).flat();
  const isOffline = status === "disconnected" || status === "error";
  const connectionLabel = !isOffline
    ? t(`header.status.${status}`)
    : isReconnecting ? t("appV2.reconnecting") : t("appV2.disconnected");
  const problem = connectionProblem ?? relayProblem;
  const matchesOffReason = problem ? t(`notices.${problem}`) : undefined;
  const challengeNotifications = Object.values(allLobbyMessages)
    .flat()
    .filter((m) => m.role === "challenge" && m.challengeOpponentId === effectiveUser?.uid);

  return (
    <TiledBackground>
      {authState === "loading" && (
        <Centered>
          <div style={{ textAlign: "center" }}>
            <Text as="p" size="lg" bold>{t("appV2.appName")}</Text>
            <Text as="p" tone="muted">{t("appV2.loading")}</Text>
          </div>
        </Centered>
      )}

      {authState === "unauthenticated" && (
        <>
          {authView === "signup" && <SignupPage onBack={() => setAuthView("login")} />}
          {authView === "guest" && <GuestPlayPage onBack={() => setAuthView("login")} />}
          {authView === "offline" && <OfflinePage onSignIn={() => setAuthView("login")} />}
          {authView === "login" && (
            <LoginPage
              onSignup={() => setAuthView("signup")}
              onPlayAsGuest={() => setAuthView("guest")}
              onUseOffline={() => setAuthView("offline")}
            />
          )}
        </>
      )}

      {authState === "authenticated" && ban && (
        <BannedScreen ban={ban} onRetry={retryConnection} onSignOut={() => void logout().then(handleLogout)} />
      )}

      {authState === "authenticated" && !ban && (
        <AppLayout
          notice={
            <>
              <ConnectionNotices connection={connectionProblem} relay={relayProblem} onRetry={retryConnection} />
              <OwnStreamBar streams={streams} />
            </>
          }
          menu={
            <MainMenu currentPage={page} onNavigate={handleNavigate}>
              <Row role="status" title={connectionLabel}>
                <StatusDot
                  tone={isReconnecting ? "warn" : STATUS_TONE[status]}
                  pulsing={status === "connecting" || isReconnecting}
                />
                <Text className="detail" size="sm" truncate tone={isOffline ? "bad" : "muted"}>
                  {connectionLabel}
                </Text>
              </Row>
              {effectiveUser?.uid && (
                <>
                  <NotificationsMenu
                    notifications={challengeNotifications}
                    users={onlineUsers}
                    currentUser={effectiveUser}
                    muted={notifMuted}
                    isAfk={isAfk}
                    onAccept={handleAcceptChallenge}
                    onDecline={handleDeclineChallenge}
                    onToggleMute={() => setNotifMuted(!notifMuted)}
                    onToggleAfk={handleToggleAfk}
                  />
                  <MenuButton type="button" onClick={() => showPlayers("me")}>
                    {t("header.profile")}
                  </MenuButton>
                </>
              )}
            </MainMenu>
          }
          sidebar={
            <LobbySidebar
              lobbies={lobbyList}
              subscribedLobbyIds={subscribedLobbyIds}
              activeLobbyId={activeLobbyId}
              allLobbyMessages={allLobbyMessages}
              onSelect={(id) => {
                setActiveLobbyId(id);
                handleNavigate("lobby");
              }}
              onLeave={unsubscribeLobby}
              onAdd={() => setLobbySelectorOpen(true)}
              onReorder={reorderLobbies}
              rankQueueGame={getGameName(RANKED_GAME_ROM)}
              searchingCount={searchingForGame.length + (isDebugLobby ? MOCK_SEARCHING_COUNT : 0)}
              isRankQueued={isRankQueued}
              isInMatch={isInMatch}
              debugTools={isDebugLobby && <EloPreview onPreview={eloMatch.preview} />}
              matchesOffReason={isDebugLobby ? undefined : matchesOffReason}
              onToggleRankQueued={handleSetIsRankQueued}
            />
          }
        >
          {page === "lobby" && (
            <LobbyPage
              lobbyName={activeLobbyId}
              messages={messages}
              lobbyUsers={shownUsers}
              searchingPlayers={searchingForGame}
              currentUser={effectiveUser}
              lobbyGame={activeLobby?.gameName}
              hostUid={activeLobby?.ownerUid ?? (isDebugLobby ? MOCK_HOST_UID : undefined)}
              lobbyPassword={lobbyPasswords[activeLobbyId]}
              onSendMessage={sendMessage}
              onViewProfile={handleViewProfile}
              onChallenge={handleChallenge}
              challengeDisabled={isInMatch || isRankQueued}
              challengedUids={challengedUids}
              matchesOffReason={matchesOffReason}
              onAcceptChallenge={handleAcceptChallenge}
              onDeclineChallenge={handleDeclineChallenge}
              measuringUids={measuringUids}
              unreachableUids={unreachableUids}
              onMeasurePing={measurePingNow}
              matches={isDebugLobby ? withMockMatches(streams.matches, lobbyUsers) : streams.matches}
              onWatchMatch={isInMatch ? undefined : streams.watch.watch}
              onWatchMock={isDebugLobby && !isInMatch ? () => void watchMockMatch() : undefined}
              mockTools={isDebugLobby && !isInMatch ? {
                onSpectate: () => void startMockSpectateTest(),
                onRecord: () => void recordMockReplay(),
                onRelay: () => void playRelayedMockMatch(),
              } : undefined}
              role={role}
              mute={mute}
              onDeleteMessage={deleteMessage}
            />
          )}
          {page === "code" && <CodeMatchPage codeMatch={codeMatch} isInMatch={isInMatch} />}
          {page === "lab" && <LabPage />}
          {page === "settings" && (
            <SettingsPage
              onLogout={handleLogout}
            />
          )}
          {page === "players" && user && (
            <PlayersPage
              currentUser={user}
              onlineUsers={onlineUsers}
              view={playersView}
              isStaff={isStaff(role)}
              profileUid={viewedProfile?.uid ?? null}
              onChangeView={showPlayers}
              onOpenProfile={handleViewProfile}
              onBack={() => handleNavigate(viewedProfile?.from ?? "players")}
              onUserUpdated={(updated) => setUser((prev) => (prev ? { ...prev, ...updated } : prev))}
            />
          )}
          {page === "pools" && (
            <TournamentPage
              view={poolsView}
              onChangeView={setPoolsView}
              onOpenProfile={handleViewProfile}
              currentUser={effectiveUser}
              liveUpdates={liveUpdates}
            />
          )}
        </AppLayout>
      )}

      {lobbySelectorOpen && (
        <LobbySelector
          lobbies={lobbyList}
          currentLobbyId={activeLobbyId}
          subscribedLobbyIds={subscribedLobbyIds}
          onJoin={(id, pass) => subscribeLobby(id, pass)}
          onCreate={createLobby}
          onClose={() => { setLobbySelectorOpen(false); clearLobbyJoinError(); }}
          joinError={lobbyJoinError}
          onClearJoinError={clearLobbyJoinError}
        />
      )}

      {eloMatch.finished && !rankQueuePending && (
        <EloPopup key={eloMatch.finished.matchId} match={eloMatch.finished} onClose={eloMatch.dismiss} />
      )}

      {rankQueuePending && (
        <RankedMatchPopup
          data={rankQueuePending}
          onAccept={() =>
            void rankQueueAccept(
              rankQueuePending.matchId,
              rankQueuePending.isMock,
            )
          }
          onDecline={() =>
            rankQueueDecline(rankQueuePending.matchId, rankQueuePending.isMock)
          }
        />
      )}
    </TiledBackground>
  );
}

export default function AppV2() {
  return (
    <UiProvider>
      <AppV2Inner />
    </UiProvider>
  );
}
