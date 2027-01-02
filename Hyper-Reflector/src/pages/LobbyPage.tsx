import { useState } from "react";
import { ChatPanel } from "../components/ChatPanel";
import { PlayerList } from "../components/PlayerList";
import { ModerationDialog } from "../components/moderation/ModerationDialog";
import type { LiveMatches } from "../hooks/useMatchStreams";
import { isStaff, type ModerationTools, type Mute, type Role } from "../moderation/types";
import type { V2User, V2Message } from "../types";
import { Grid } from "../ui";

type LobbyPageProps = {
  lobbyName: string;
  messages: V2Message[];
  lobbyUsers: V2User[];
  currentUser: V2User | null;
  lobbyGame?: string;
  lobbyPassword?: string;
  onSendMessage: (text: string) => boolean;
  onViewProfile?: (uid: string) => void;
  onChallenge?: (uid: string) => void;
  onAcceptChallenge?: (messageId: string) => void;
  onDeclineChallenge?: (messageId: string) => void;
  challengeDisabled?: boolean;
  matchesOffReason?: string;
  measuringUids?: ReadonlySet<string>;
  unreachableUids?: ReadonlySet<string>;
  onMeasurePing?: (uid: string) => void;
  liveMatches?: LiveMatches;
  onWatchMatch?: (matchId: string, title: string) => void;
  onWatchMock?: () => void;
  // Dev/test tool — see startMockSpectateMatch (../match). The "Spectate" button on an
  // in-match pair only renders when this is provided; AppV2 only provides it in the debug
  // lobby, where the mock opponents are always shown paired up (useWebSocket/injectMockUsers).
  onSpectateMatch?: (matchId: string) => void;
  onRecordMatch?: () => void;
  onRelayMatch?: () => void;
  role: Role;
  mute: Mute | null;
  onDeleteMessage: (messageId: string) => void;
};

export function LobbyPage({
  lobbyName,
  messages,
  lobbyUsers,
  currentUser,
  lobbyGame,
  lobbyPassword,
  onSendMessage,
  onViewProfile,
  onChallenge,
  onAcceptChallenge,
  onDeclineChallenge,
  challengeDisabled,
  matchesOffReason,
  measuringUids,
  unreachableUids,
  onMeasurePing,
  liveMatches,
  onWatchMatch,
  onWatchMock,
  onSpectateMatch,
  onRecordMatch,
  onRelayMatch,
  role,
  mute,
  onDeleteMessage,
}: LobbyPageProps) {
  const [moderated, setModerated] = useState<{ uid: string; name: string } | null>(null);
  const moderation: ModerationTools | undefined = isStaff(role)
    ? { role, onModerate: setModerated, onDeleteMessage }
    : undefined;

  return (
    <Grid columns="1fr 310px" style={{ gridTemplateRows: "minmax(0, 1fr)" }}>
      <ChatPanel
        lobbyName={lobbyName}
        messages={messages}
        currentUser={currentUser}
        users={lobbyUsers}
        lobbyGame={lobbyGame}
        lobbyPassword={lobbyPassword}
        onSend={onSendMessage}
        onAcceptChallenge={onAcceptChallenge}
        onDeclineChallenge={onDeclineChallenge}
        mute={mute}
        moderation={moderation}
      />
      <PlayerList
        users={lobbyUsers}
        currentUser={currentUser}
        lobbyGame={lobbyGame}
        onViewProfile={onViewProfile}
        onChallenge={onChallenge}
        challengeDisabled={challengeDisabled}
        matchesOffReason={matchesOffReason}
        measuringUids={measuringUids}
        unreachableUids={unreachableUids}
        onMeasurePing={onMeasurePing}
        liveMatches={liveMatches}
        onWatchMatch={onWatchMatch}
        onWatchMock={onWatchMock}
        onSpectateMatch={onSpectateMatch}
        onRecordMatch={onRecordMatch}
        onRelayMatch={onRelayMatch}
        moderation={moderation}
      />
      {moderation && moderated && <ModerationDialog {...moderated} onClose={() => setModerated(null)} />}
    </Grid>
  );
}
