import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ModerationOverview } from "../components/moderation/ModerationOverview";
import { GameStats } from "../components/players/GameStats";
import { PlayerProfile } from "../components/players/PlayerProfile";
import { Rankings } from "../components/players/Rankings";
import { Replays } from "../components/players/Replays";
import type { V2User } from "../types";
import { PageFrame, PageHeader, Stack, Tabs } from "../ui";

export type PlayersView = "rankings" | "replays" | "me" | "stats" | "moderation";

type PlayersPageProps = {
  currentUser: V2User;
  onlineUsers: V2User[];
  view: PlayersView;
  /** Owners and moderators get one more view. */
  isStaff: boolean;
  /** Someone else's profile, shown over the view until onBack. */
  profileUid: string | null;
  onChangeView: (view: PlayersView) => void;
  onOpenProfile: (uid: string) => void;
  onBack: () => void;
  onUserUpdated: (updated: Partial<V2User>) => void;
};

export function PlayersPage({
  currentUser, onlineUsers, view, isStaff, profileUid, onChangeView, onOpenProfile, onBack, onUserUpdated,
}: PlayersPageProps) {
  const { t } = useTranslation();
  const allowedView = view === "moderation" && !isStaff ? "rankings" : view;
  const shown = profileUid ? null : allowedView;
  const [hasOpenedReplays, setHasOpenedReplays] = useState(false);
  if (shown === "replays" && !hasOpenedReplays) setHasOpenedReplays(true);
  const shownUid = profileUid ?? (view === "me" ? currentUser.uid : null);

  return (
    <PageFrame>
      <PageHeader title={t("nav.players")} onBack={profileUid ? onBack : undefined} backLabel={t("playerProfilePage.back")}>
        <Tabs
          label={t("nav.players")}
          active={shown}
          onChange={onChangeView}
          items={[
            { id: "rankings", label: t("playersPage.rankings") },
            { id: "replays", label: t("replays.title") },
            { id: "me", label: t("playersPage.myProfile") },
            { id: "stats", label: t("playersPage.gameStats") },
            ...(isStaff ? [{ id: "moderation" as const, label: t("moderation.title") }] : []),
          ]}
        />
      </PageHeader>
      <Stack grow>
        {/* Kept while a profile is open, so going back finds the same search, filters and place in the list. */}
        <div style={{ height: "100%", display: shown === "rankings" ? "block" : "none" }}>
          <Rankings ownCountry={currentUser.countryCode} onOpenProfile={onOpenProfile} />
        </div>
        <div style={{ height: "100%", display: shown === "replays" ? "block" : "none" }}>
          {hasOpenedReplays && <Replays onOpenProfile={onOpenProfile} />}
        </div>
        {shown === "moderation" && <ModerationOverview onOpenProfile={onOpenProfile} />}
        {shown === "stats" && <GameStats currentUser={currentUser} />}
        {shownUid && (
          <PlayerProfile
            key={shownUid}
            profileUid={shownUid}
            currentUser={currentUser}
            online={onlineUsers.find(({ uid }) => uid === shownUid)}
            onUserUpdated={onUserUpdated}
            onNavigateToProfile={onOpenProfile}
          />
        )}
      </Stack>
    </PageFrame>
  );
}
