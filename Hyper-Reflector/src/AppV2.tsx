import "./styles.css";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { onAuthStateChanged } from "firebase/auth";
import { AppLayout } from "./components/shell/AppLayout";
import { MainMenu, type Page } from "./components/shell/MainMenu";
import { NotificationsMenu } from "./components/shell/NotificationsMenu";
import { RankedMatchPopup } from "./components/shell/RankedMatchPopup";
import { LobbySidebar } from "./components/lobby/LobbySidebar";
import { Button, Centered, Row, StatusDot, Text, TiledBackground, UiProvider, type Tone } from "./ui";
import { LobbyPage } from "./pages/LobbyPage";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";
import { GuestPlayPage } from "./pages/GuestPlayPage";
import { OfflinePage } from "./pages/OfflinePage";
import { CodeMatchPage } from "./pages/CodeMatchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { LabPage } from "./pages/LabPage";
import { DataPage } from "./pages/DataPage";
import { TournamentPage } from "./pages/TournamentPage";
import { HomePage } from "./pages/HomePage";
import { ProfilesPage } from "./pages/ProfilesPage";
import { PlayerProfilePage } from "./pages/PlayerProfilePage";
import { LobbySelector } from "./components/LobbySelector";
import { useWebSocket } from "./hooks/useWebSocket";
import { auth } from "./utils/firebase";
import api from "./external-api/requests";
import { useUserStore, useSettingsStore } from "./state/store";
import {
  ensureDefaultChallengeSound,
  ensureDefaultMentionSound,
  ensureDefaultWinSound,
  isTauriEnv,
} from "./utils/pathSettings";
import type { ConnectionStatus, V2User } from "./types";
import { getGameName } from "./games";

const STATUS_TONE: Record<ConnectionStatus, Tone> = {
  connected: "good",
  connecting: "warn",
  disconnected: "muted",
  error: "bad",
};

type AuthState = "loading" | "unauthenticated" | "authenticated";

function mapToV2User(data: any, fallbackEmail?: string | null): V2User {
  return {
    uid: data.uid || "",
    userName: data.userName || "Player",
    accountElo: typeof data.accountElo === "number" ? data.accountElo : 1200,
    countryCode: data.countryCode || "",
    userTitle: data.userTitle,
    lastKnownPings: Array.isArray(data.lastKnownPings)
      ? data.lastKnownPings
      : [],
    knownAliases: Array.isArray(data.knownAliases) ? data.knownAliases : [],
    userProfilePic: data.userProfilePic || "",
    gravEmail: data.gravEmail || "",
    userEmail: data.userEmail || fallbackEmail || "",
    isRankQueued: false,
    winStreak: typeof data.winStreak === "number" ? data.winStreak : undefined,
    longestWinStreak: typeof data.longestWinStreak === "number" ? data.longestWinStreak : undefined,
  };
}

function AppV2Inner() {
  const { t } = useTranslation();

  const [authState, setAuthState] = useState<AuthState>("loading");
  const [authView, setAuthView] = useState<"login" | "signup" | "guest" | "offline">("login");
  const [user, setUser] = useState<V2User | null>(null);
  const [page, setPage] = useState<Page>("lobby");
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [lobbySelectorOpen, setLobbySelectorOpen] = useState(false);
  const notifMuted = useSettingsStore((s) => s.notificationsMuted);
  const setNotifMuted = useSettingsStore((s) => s.setNotificationsMuted);
  const isAfk = useSettingsStore((s) => s.isAfkPref);
  const setIsAfkPref = useSettingsStore((s) => s.setIsAfkPref);
  const rankQueueGame = useSettingsStore((s) => s.rankQueueGame);
  const emulatorPathSetting = useSettingsStore((s) => s.emulatorPath);

  const {
    status,
    isReconnecting,
    lobbyUsers,
    messages,
    allLobbyMessages,
    subscribedLobbyIds,
    activeLobbyId,
    setActiveLobbyId,
    lobbyList,
    selfPings,
    measuringUids,
    unreachableUids,
    measurePingNow,
    tournamentChangeSignals,
    sendTournamentSubscribe,
    sendTournamentUnsubscribe,
    isInMatch,
    isRankQueued,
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
    codeMatch,
  } = useWebSocket(user, notifMuted);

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

      try {
        await api.addLoggedInUser(auth);
        const userData = await api.getUserByAuth(auth);

        const FALLBACK_TITLE = {
          bgColor: "#1f1f24",
          border: "#37373f",
          color: "#f2f2f7",
          title: "Contender",
        };

        if (userData && userData.uid) {
          const v2User = mapToV2User(userData, firebaseUser.email);
          setUser(v2User);
          useUserStore.getState().setGlobalUser({
            uid: v2User.uid,
            userName: v2User.userName,
            accountElo: v2User.accountElo,
            countryCode: v2User.countryCode,
            gravEmail: v2User.gravEmail,
            knownAliases: v2User.knownAliases,
            userEmail: v2User.userEmail,
            userProfilePic: v2User.userProfilePic,
            userTitle: v2User.userTitle ?? FALLBACK_TITLE,
            lastKnownPings: v2User.lastKnownPings,
            role: "user",
            winStreak: 0,
            rpsElo: 1200,
            sidePreferences: {},
          });
        } else {
          throw new Error("Empty profile from backend");
        }
      } catch (err) {
        console.warn("[v2] Backend unavailable, using Firebase identity", err);
        const FALLBACK_TITLE = {
          bgColor: "#1f1f24",
          border: "#37373f",
          color: "#f2f2f7",
          title: "Contender",
        };
        const pendingName = sessionStorage.getItem("v2_pending_display_name");
        const fallbackUser: V2User = {
          uid: firebaseUser.uid,
          userName:
            pendingName ||
            firebaseUser.displayName ||
            firebaseUser.email?.split("@")[0] ||
            "Player",
          accountElo: 1200,
          countryCode: "",
          lastKnownPings: [],
          knownAliases: [],
          userProfilePic: "",
          gravEmail: "",
          userEmail: firebaseUser.email || "",
          isRankQueued: false,
        };
        setUser(fallbackUser);
        useUserStore.getState().setGlobalUser({
          uid: fallbackUser.uid,
          userName: fallbackUser.userName,
          accountElo: fallbackUser.accountElo,
          countryCode: fallbackUser.countryCode,
          gravEmail: fallbackUser.gravEmail,
          knownAliases: fallbackUser.knownAliases,
          userEmail: fallbackUser.userEmail,
          userProfilePic: fallbackUser.userProfilePic,
          userTitle: FALLBACK_TITLE,
          lastKnownPings: [],
          role: "user",
          winStreak: 0,
          rpsElo: 1200,
          sidePreferences: {},
        });
      } finally {
        setAuthState("authenticated");
      }
    });
  }, []);

  const handleLogout = () => {
    setUser(null);
    setAuthState("unauthenticated");
    setPage("lobby");
    setViewingProfileId(null);
  };

  const handleViewProfile = (uid: string) => {
    setViewingProfileId(uid);
    setPage("profiles");
  };

  const handleNavigate = (p: Page) => {
    if (p !== "profiles") setViewingProfileId(null);
    setPage(p);
  };

  const handleChallenge = (uid: string) => {
    void sendChallenge(uid);
  };

  // matchId isn't used yet — only the mock pairing is ever spectatable right now, and
  // startMockSpectateTest already knows what to launch for it. Once real matches are
  // spectatable this will need to branch on matchId instead of always going to the mock path.
  const handleSpectateMatch = (_matchId: string) => {
    void startMockSpectateTest();
  };

  const handleAcceptChallenge = (messageId: string) => {
    void acceptChallenge(messageId);
  };

  const handleDeclineChallenge = (messageId: string) => {
    void declineChallenge(messageId);
  };

  const handleSetIsRankQueued = (isQueue: boolean) => {
    toggleRankQueue(isQueue, rankQueueGame);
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

  const isOffline = status === "disconnected" || status === "error";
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

      {authState === "authenticated" && (
        <AppLayout
          menu={
            <MainMenu currentPage={page} onNavigate={handleNavigate}>
              <Row role="status">
                <StatusDot
                  tone={isReconnecting ? "warn" : STATUS_TONE[status]}
                  pulsing={status === "connecting" || isReconnecting}
                />
                <Text size="sm" tone={isOffline ? "bad" : "muted"}>
                  {isOffline
                    ? isReconnecting
                      ? t("appV2.reconnecting")
                      : t("appV2.disconnected")
                    : t(`header.status.${status}`)}
                </Text>
              </Row>
              {effectiveUser?.uid && (
                <>
                  <NotificationsMenu
                    notifications={challengeNotifications}
                    muted={notifMuted}
                    isAfk={isAfk}
                    onAccept={handleAcceptChallenge}
                    onDecline={handleDeclineChallenge}
                    onToggleMute={() => setNotifMuted(!notifMuted)}
                    onToggleAfk={handleToggleAfk}
                  />
                  <Button type="button" onClick={() => handleViewProfile(effectiveUser.uid)}>
                    {t("header.profile")}
                  </Button>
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
                setPage("lobby");
              }}
              onLeave={unsubscribeLobby}
              onAdd={() => setLobbySelectorOpen(true)}
              onReorder={reorderLobbies}
              rankQueueGame={getGameName(rankQueueGame)}
              isRankQueued={isRankQueued}
              isInMatch={isInMatch}
              onToggleRankQueued={handleSetIsRankQueued}
            />
          }
        >
          {page === "lobby" && (
            <LobbyPage
              lobbyName={activeLobbyId}
              messages={messages}
              lobbyUsers={lobbyUsers}
              currentUser={effectiveUser}
              lobbyGame={
                lobbyList.find((l) => l.name === activeLobbyId)?.gameName
              }
              lobbyPassword={lobbyPasswords[activeLobbyId]}
              onSendMessage={sendMessage}
              onViewProfile={handleViewProfile}
              onChallenge={handleChallenge}
              challengeDisabled={isInMatch || isRankQueued}
              onAcceptChallenge={handleAcceptChallenge}
              onDeclineChallenge={handleDeclineChallenge}
              measuringUids={measuringUids}
              unreachableUids={unreachableUids}
              onMeasurePing={measurePingNow}
              onSpectateMatch={activeLobbyId.trim().toLowerCase() === 'debug' ? handleSpectateMatch : undefined}
            />
          )}
          {page === "home" && <HomePage currentUser={user} />}
          {page === "code" && <CodeMatchPage codeMatch={codeMatch} isInMatch={isInMatch} />}
          {page === "lab" && <LabPage />}
          {page === "data" && <DataPage />}
          {page === "settings" && (
            <SettingsPage
              onLogout={handleLogout}
            />
          )}
          {page === "profiles" &&
            (viewingProfileId ? (
              <PlayerProfilePage
                profileUid={viewingProfileId}
                currentUser={user}
                onBack={() => setViewingProfileId(null)}
                onUserUpdated={(updated) => {
                  setUser((prev) => (prev ? { ...prev, ...updated } : prev))
                }}
                onNavigateToProfile={(uid) => setViewingProfileId(uid)}
              />
            ) : (
              <ProfilesPage
                currentUser={user}
                onViewProfile={handleViewProfile}
              />
            ))}
          {page === "pools" && (
            <TournamentPage
              currentUser={effectiveUser}
              liveUpdates={{
                tournamentChangeSignals,
                sendTournamentSubscribe,
                sendTournamentUnsubscribe,
                connected: status === "connected",
              }}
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
