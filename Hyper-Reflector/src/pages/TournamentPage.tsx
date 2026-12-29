import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TournamentDetail } from "../components/tournament/TournamentDetail";
import { TournamentList } from "../components/tournament/TournamentList";
import { onlineTournaments } from "../external-api/tournaments";
import { useTournamentSocket, type TournamentSocketTransport } from "../hooks/useTournamentSocket";
import { localTournaments } from "../tournaments/localTournaments";
import type { V2User } from "../types";
import { Tabs } from "../ui";

type TournamentPageProps = {
  currentUser: V2User | null;
  /** Leave out when offline: only the tournaments saved on this PC are shown. */
  liveUpdates?: TournamentSocketTransport;
};

export function TournamentPage({ currentUser, liveUpdates }: TournamentPageProps) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"online" | "local">(liveUpdates ? "online" : "local");
  const source = tab === "local" ? localTournaments : onlineTournaments;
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
      />
    );
  }

  return (
    <TournamentList
      key={tab}
      source={source}
      onSelect={setSelectedId}
      tabs={
        liveUpdates && (
          <Tabs
            label={t("tournamentPage.title")}
            size="sm"
            active={tab}
            onChange={setTab}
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
