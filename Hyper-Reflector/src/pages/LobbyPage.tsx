import { useState } from "react";
import { ChatPanel } from "../components/ChatPanel";
import { PlayerList } from "../components/PlayerList";
import { ModerationDialog } from "../components/moderation/ModerationDialog";
import { isStaff, type ModerationTools, type Mute, type Role } from "../moderation/types";
import type { V2User, V2Message } from "../types";
import { Grid } from "../ui";
import type { MockTools } from "../components/lobby/MockMatchTools";
import type { LobbyMatch } from "../utils/lobbyMatches";

type LobbyPageProps = {
  lobbyName: string;
  messages: V2Message[];
  lobbyUsers: V2User[];
  /** In the ranked queue, from any lobby. */
  searchingPlayers: V2User[];
  currentUser: V2User | null;
  lobbyGame?: string;
  hostUid?: string;
  lobbyPassword?: string;
  onSendMessage: (text: string) => boolean;
  onViewProfile?: (uid: string) => void;
  onChallenge?: (uid: string) => void;
  onAcceptChallenge?: (messageId: string) => void;
  onDeclineChallenge?: (messageId: string) => void;
  challengeDisabled?: boolean;
  challengedUids: ReadonlySet<string>;
  matchesOffReason?: string;
  measuringUids?: ReadonlySet<string>;
  unreachableUids?: ReadonlySet<string>;
  onMeasurePing?: (uid: string) => void;
  matches: LobbyMatch[];
  onWatchMatch?: (matchId: string, title: string) => void;
  onWatchMock?: () => void;
  mockTools?: MockTools;
  role: Role;
  mute: Mute | null;
  onDeleteMessage: (messageId: string) => void;
};

export function LobbyPage({
  lobbyName,
  messages,
  lobbyUsers,
  searchingPlayers,
  currentUser,
  lobbyGame,
  hostUid,
  lobbyPassword,
  onSendMessage,
  onViewProfile,
  onChallenge,
  onAcceptChallenge,
  onDeclineChallenge,
  challengeDisabled,
  challengedUids,
  matchesOffReason,
  measuringUids,
  unreachableUids,
  onMeasurePing,
  matches,
  onWatchMatch,
  onWatchMock,
  mockTools,
  role,
  mute,
  onDeleteMessage,
}: LobbyPageProps) {
  const [moderated, setModerated] = useState<{ uid: string; name: string } | null>(null);
  const moderation: ModerationTools | undefined = isStaff(role)
    ? { role, onModerate: setModerated, onDeleteMessage }
    : undefined;

  return (
    <Grid columns="1fr 320px" style={{ gridTemplateRows: "minmax(0, 1fr)" }}>
      <ChatPanel
        lobbyName={lobbyName}
        messages={messages}
        currentUser={currentUser}
        users={lobbyUsers}
        lobbyGame={lobbyGame}
        hostUid={hostUid}
        lobbyPassword={lobbyPassword}
        onSend={onSendMessage}
        onAcceptChallenge={onAcceptChallenge}
        onDeclineChallenge={onDeclineChallenge}
        mute={mute}
        moderation={moderation}
      />
      <PlayerList
        users={lobbyUsers}
        searchingPlayers={searchingPlayers}
        currentUser={currentUser}
        lobbyGame={lobbyGame}
        hostUid={hostUid}
        onViewProfile={onViewProfile}
        onChallenge={onChallenge}
        challengeDisabled={challengeDisabled}
        challengedUids={challengedUids}
        matchesOffReason={matchesOffReason}
        measuringUids={measuringUids}
        unreachableUids={unreachableUids}
        onMeasurePing={onMeasurePing}
        matches={matches}
        onWatchMatch={onWatchMatch}
        onWatchMock={onWatchMock}
        mockTools={mockTools}
        moderation={moderation}
      />
      {moderation && moderated && <ModerationDialog {...moderated} onClose={() => setModerated(null)} />}
    </Grid>
  );
}
