import { useTranslation } from "react-i18next";
import { GameStats } from "../components/players/GameStats";
import { PLAYERS_PAGE_WIDTH } from "../components/players/pageWidth";
import { PlayerProfile } from "../components/players/PlayerProfile";
import { Rankings } from "../components/players/Rankings";
import type { V2User } from "../types";
import { Heading, Row, Stack, Tabs } from "../ui";

export type PlayersView = "rankings" | "me" | "stats";

type PlayersPageProps = {
  currentUser: V2User;
  view: PlayersView;
  /** Someone else's profile, shown over the view until onBack. */
  profileUid: string | null;
  onChangeView: (view: PlayersView) => void;
  onOpenProfile: (uid: string) => void;
  onBack: () => void;
  onUserUpdated: (updated: Partial<V2User>) => void;
};

export function PlayersPage({
  currentUser, view, profileUid, onChangeView, onOpenProfile, onBack, onUserUpdated,
}: PlayersPageProps) {
  const { t } = useTranslation();
  const shown = profileUid ? null : view;
  const shownUid = profileUid ?? (view === "me" ? currentUser.uid : null);

  return (
    <Stack>
      <Row
        justify="space-between"
        style={{ width: "100%", maxWidth: PLAYERS_PAGE_WIDTH, margin: "0 auto", padding: "8px 12px 0", flexShrink: 0 }}
      >
        <Heading as="h1">{t("nav.players")}</Heading>
        <Tabs
          label={t("nav.players")}
          active={shown}
          onChange={onChangeView}
          items={[
            { id: "rankings", label: t("playersPage.rankings") },
            { id: "me", label: t("playersPage.myProfile") },
            { id: "stats", label: t("playersPage.gameStats") },
          ]}
        />
      </Row>
      <Stack grow>
        {/* Kept while a profile is open, so going back finds the same search, filters and place in the list. */}
        <div style={{ height: "100%", display: shown === "rankings" ? "block" : "none" }}>
          <Rankings ownCountry={currentUser.countryCode} onOpenProfile={onOpenProfile} />
        </div>
        {shown === "stats" && <GameStats currentUser={currentUser} />}
        {shownUid && (
          <PlayerProfile
            key={shownUid}
            profileUid={shownUid}
            currentUser={currentUser}
            onBack={profileUid ? onBack : undefined}
            onUserUpdated={onUserUpdated}
            onNavigateToProfile={onOpenProfile}
          />
        )}
      </Stack>
    </Stack>
  );
}
