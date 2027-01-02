import { useTranslation } from "react-i18next";
import styled from "@emotion/styled";
import { useRankName } from "../hooks/useRankName";
import { getRank } from "../ranks";
import type { UserTitleData } from "../types";
import { Avatar, Row, Text } from "../ui";
import { CountryFlag } from "./CountryFlag";
import { ProfileButton } from "./lobby/ProfileButton";
import { PlayerName } from "./PlayerName";
import { Rating } from "./Rating";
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

const Card = styled(Row)`
  padding: 3px ${({ theme }) => theme.space.sm};
  border-radius: ${({ theme }) => theme.radius.md};

  &:hover, &:focus-within { background: ${({ theme }) => theme.colors.raised}; }
`;

type PlayerCardProps = {
  user: PlayerSummary;
  /** Their place in the list. */
  place?: number;
  elo?: number;
  /** Shown instead of the name of their rank. */
  statLine?: string;
  onView?: (uid: string) => void;
};

export function PlayerCard({ user, place, elo, statLine, onView }: PlayerCardProps) {
  const { t } = useTranslation();
  const rankName = useRankName();
  const { uid } = user;
  const name = user.userName || t("profilesPage.unknownPlayer");

  return (
    <Card as="li" gap="md">
      {place !== undefined && (
        <Text size="sm" tone="muted" style={{ width: "4ch", textAlign: "right", flexShrink: 0 }}>#{place}</Text>
      )}
      <Avatar name={user.userName || t("profilesPage.unknownFallback")} src={user.userProfilePic} size={34} />
      <Row grow>
        <CountryFlag code={user.countryCode} />
        <PlayerName name={name} tag={user.tag}>
          <Text truncate>{name}</Text>
        </PlayerName>
        <UserTitle title={user.userTitle} />
      </Row>
      <Text size="sm" tone="muted" style={{ flexShrink: 0 }}>
        {statLine ?? (elo !== undefined && rankName(getRank(elo)))}
      </Text>
      {elo !== undefined && <Rating elo={elo} size={26} />}
      {uid && <ProfileButton uid={uid} onView={onView} />}
    </Card>
  );
}
