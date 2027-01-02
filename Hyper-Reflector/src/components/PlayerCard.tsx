import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { UserTitleData } from "../types";
import { Avatar, Button, Row, Text } from "../ui";
import { CountryFlag } from "./CountryFlag";
import { PlayerTag } from "./PlayerTag";
import { UserTitle } from "./UserTitle";

export type PlayerSummary = {
  uid?: string;
  userName?: string;
  tag?: string;
  accountElo?: number;
  countryCode?: string;
  userTitle?: UserTitleData;
  userProfilePic?: string;
  knownAliases?: string[];
};

type PlayerCardProps = {
  user: PlayerSummary;
  rank?: number;
  statLine?: string;
  onView?: (uid: string) => void;
};

export function PlayerCard({ user, rank, statLine, onView }: PlayerCardProps) {
  const { t } = useTranslation();
  const { uid } = user;

  return (
    <Row as="li" gap="md">
      {rank !== undefined && (
        <Text size="sm" tone="muted" style={{ width: "4ch", textAlign: "right", flexShrink: 0 }}>#{rank}</Text>
      )}
      <Avatar name={user.userName || t("profilesPage.unknownFallback")} src={user.userProfilePic} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Row wrap gap="sm">
          <Text truncate bold>{user.userName || t("profilesPage.unknownPlayer")}</Text>
          <PlayerTag tag={user.tag} />
          <CountryFlag code={user.countryCode} />
          <UserTitle title={user.userTitle} />
        </Row>
        {statLine && <Text as="p" size="sm" tone="muted">{statLine}</Text>}
      </div>
      {uid && onView && (
        <Button type="button" size="sm" variant="ghost" onClick={() => onView(uid)}>
          {t("profilesPage.view")} <ArrowRight size={12} />
        </Button>
      )}
    </Row>
  );
}
