import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TournamentDetail } from "../components/tournament/TournamentDetail";
import { TournamentList, type DeletedTournament } from "../components/tournament/TournamentList";
import { onlineTournaments } from "../external-api/tournaments";
import { useTournamentSocket, type TournamentSocketTransport } from "../hooks/useTournamentSocket";
import { openBracketWindow } from "../tournaments/bracketWindow";
import { localTournaments } from "../tournaments/localTournaments";
import type { V2User } from "../types";
import { Tabs } from "../ui";

export type PoolsView = { tab: "online" | "local"; tournamentId: string | null };

// Accounts can be added to a tournament on this PC too. Typing a name still works when the search cannot be reached.
const localWithSearch = { ...localTournaments, searchPlayers: onlineTournaments.searchPlayers };

type TournamentPageProps = {
  /** Kept by the parent, so that it is still there after looking at a profile. */
  view: PoolsView;
  onChangeView: (view: PoolsView) => void;
  /** Leave out when offline. */
  onOpenProfile?: (uid: string) => void;
  currentUser: V2User | null;
  /** Leave out when offline: only the tournaments saved on this PC are shown. */
  liveUpdates?: TournamentSocketTransport;
};

export function TournamentPage({ view, onChangeView, onOpenProfile, currentUser, liveUpdates }: TournamentPageProps) {
  const { t } = useTranslation();
  const { tab, tournamentId: selectedId } = view;
  const [deleted, setDeleted] = useState<DeletedTournament | null>(null);
  const setSelectedId = (tournamentId: string | null) => onChangeView({ tab, tournamentId });
  const source = tab === "online" ? onlineTournaments : currentUser ? localWithSearch : localTournaments;
  const refreshSignal = useTournamentSocket(source.isLocal ? null : selectedId, liveUpdates);

  if (selectedId) {
    return (
      <TournamentDetail
        tournamentId={selectedId}
        source={source}
        currentUid={currentUser?.uid ?? null}
        currentName={currentUser?.userName}
        refreshSignal={refreshSignal}
        onBack={() => setSelectedId(null)}
        onDeleted={setDeleted}
        onOpenProfile={onOpenProfile}
        onPopOut={(name) => openBracketWindow(source, selectedId, name)}
      />
    );
  }

  return (
    <TournamentList
      key={tab}
      source={source}
      currentUid={currentUser?.uid ?? null}
      onSelect={(id) => {
        setDeleted(null);
        setSelectedId(id);
      }}
      deleted={deleted}
      onDismissDeleted={() => setDeleted(null)}
      tabs={
        liveUpdates && (
          <Tabs
            label={t("tournamentPage.title")}
            active={tab}
            onChange={(tab) => {
              setDeleted(null);
              onChangeView({ tab, tournamentId: null });
            }}
            items={[
              { id: "online", label: t("tournamentPage.tabOnline") },
              { id: "local", label: t("tournamentPage.tabLocal") },
            ]}
          />
        )
      }
    />
  );
}
