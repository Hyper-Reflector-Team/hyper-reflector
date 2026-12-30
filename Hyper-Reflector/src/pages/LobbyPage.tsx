import { ChatPanel } from "../components/ChatPanel";
import { PlayerList } from "../components/PlayerList";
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
  measuringUids?: ReadonlySet<string>;
  unreachableUids?: ReadonlySet<string>;
  onMeasurePing?: (uid: string) => void;
  // Dev/test tool — see startMockSpectateMatch (../match). The "Spectate" button on an
  // in-match pair only renders when this is provided; AppV2 only provides it in the debug
  // lobby, where the mock opponents are always shown paired up (useWebSocket/injectMockUsers).
  onSpectateMatch?: (matchId: string) => void;
  onRecordMatch?: () => void;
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
  measuringUids,
  unreachableUids,
  onMeasurePing,
  onSpectateMatch,
  onRecordMatch,
}: LobbyPageProps) {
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
      />
      <PlayerList
        users={lobbyUsers}
        currentUser={currentUser}
        lobbyGame={lobbyGame}
        onViewProfile={onViewProfile}
        onChallenge={onChallenge}
        challengeDisabled={challengeDisabled}
        measuringUids={measuringUids}
        unreachableUids={unreachableUids}
        onMeasurePing={onMeasurePing}
        onSpectateMatch={onSpectateMatch}
        onRecordMatch={onRecordMatch}
      />
    </Grid>
  );
}
