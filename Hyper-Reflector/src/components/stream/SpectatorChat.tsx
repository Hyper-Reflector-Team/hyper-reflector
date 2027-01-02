import { useEffect, useRef } from "react";
import { PanelLeftClose } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSettingsStore } from "../../state/store";
import { sendStreamReport, type StreamView } from "../../stream/streamWindow";
import { ChatMessage, IconButton, Panel, PanelBody, PanelFooter, PanelHeader, Row, Stack, Text } from "../../ui";
import { formatTime } from "../../utils/formatTime";
import { MessageText } from "../ChatPanel";
import { ChatInput } from "../lobby/ChatInput";
import { ModBadge } from "../moderation/ModBadge";
import { MuteNotice } from "../moderation/MuteNotice";
import { ViewerCount } from "./ViewerCount";

const sendMessage = (text: string) => {
  void sendStreamReport({ type: "chat", text });
  return true;
};

/** Chat between the people watching a match. The players don't see it. */
export function SpectatorChat({ view, onHide }: { view: StreamView | null; onHide: () => void }) {
  const { t } = useTranslation();
  const mutedUsers = useSettingsStore((state) => state.mutedUsers);
  const bottom = useRef<HTMLDivElement>(null);
  const messages = (view?.messages ?? []).filter(({ sender }) => !sender || !mutedUsers.includes(sender.uid));
  const canChat = !!view && view.status !== "ended" && view.status !== "refused";
  const lastId = messages[messages.length - 1]?.id;

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  return (
    <Panel style={{ height: "100%", borderRadius: 0, borderWidth: "0 1px 0 0" }}>
      <PanelHeader>
        {t("stream.chat")}
        <Row gap="xs">
          <ViewerCount count={view?.viewers} />
          <IconButton type="button" size="sm" variant="ghost" aria-label={t("stream.hideChat")} title={t("stream.hideChat")} onClick={onHide}>
            <PanelLeftClose size={14} />
          </IconButton>
        </Row>
      </PanelHeader>
      <PanelBody>
        <Stack gap="md">
          {messages.length === 0 && (
            <Text as="p" size="sm" tone="muted" style={{ textAlign: "center" }}>{t("stream.chatEmpty")}</Text>
          )}
          {messages.map(({ id, notice, sender, text = "", sentAt }) =>
            notice ? (
              <Text key={id} as="p" size="sm" tone="muted">{t(notice === "muted" ? "moderation.youAreMuted" : "stream.chatTooFast")}</Text>
            ) : (
              <ChatMessage
                key={id}
                name={sender?.userName ?? ""}
                avatar={sender?.userProfilePic}
                title={sender?.userTitle}
                time={formatTime(sentAt)}
                isSelf={sender?.uid === view?.ownUid}
                badge={<ModBadge show={sender?.isModerator} />}
              >
                <MessageText text={text} currentUserName={view?.ownName} />
              </ChatMessage>
            )
          )}
          <div ref={bottom} />
        </Stack>
      </PanelBody>
      {canChat && (
        <PanelFooter>
          {view.mute ? <MuteNotice mute={view.mute} /> : <ChatInput users={[]} currentUserUid={view.ownUid} noCooldown={view.isStaff} onSend={sendMessage} />}
        </PanelFooter>
      )}
    </Panel>
  );
}
