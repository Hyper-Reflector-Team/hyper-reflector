import type { ComponentProps, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import styled from "@emotion/styled";
import { useRankName } from "../hooks/useRankName";
import { getRank } from "../ranks";
import type { UserTitleData } from "../types";
import { Avatar, NameButton, PHONE, Row, Text } from "../ui";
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

const AVATAR_SIZE = 34;
const RATING_SIZE = 26;

const Card = styled.li`
  padding: 3px ${({ theme }) => theme.space.sm};
  border-radius: ${({ theme }) => theme.radius.md};

  &:hover, &:focus-within, &[data-found] { background: ${({ theme }) => theme.colors.raised}; }
`;

const Main = styled(Row)`
  ${PHONE} {
    flex-wrap: wrap;
    gap: ${({ theme }) => theme.space.sm};

    /* The icon says the same. */
    [data-rank-name] { display: none; }
    & > :last-child, [data-stat-line] { margin-left: auto; }
    [data-stat-line] ~ * { margin-left: 0; }
  }
`;

const Identity = styled(Row)`
  ${PHONE} {
    flex: 1 1 100px;
    flex-wrap: wrap;
    row-gap: 0;
  }
`;

const End = styled.div`
  display: contents;

  /* On a line of its own when there is no room. */
  ${PHONE} {
    & > * { margin-left: auto; }
    & > * ~ * { margin-left: 0; }
  }
`;

const Details = styled.div`
  padding: 2px 0 4px calc(4ch + ${AVATAR_SIZE}px + 2 * ${({ theme }) => theme.space.md});
`;

type PlayerCardProps = ComponentProps<"li"> & {
  user: PlayerSummary;
  /** Their place in the list. Null shows a dash. */
  place?: number | null;
  /** Null leaves room for it, so that the cards above and below line up. */
  elo?: number | null;
  /** Shown instead of the name of their rank. */
  statLine?: string;
  onView?: (uid: string) => void;
  /** Makes the name clickable. */
  onOpen?: () => void;
  highlight?: boolean;
  away?: boolean;
  /** Points them out after a search. */
  found?: boolean;
  /** Goes before everything else. */
  start?: ReactNode;
  /** Goes after everything else. */
  end?: ReactNode;
  /** Goes right after the name. */
  marks?: ReactNode;
  /** Goes before the stat line. */
  badge?: ReactNode;
  /** Goes under the name. */
  children?: ReactNode;
};

export function PlayerCard({
  user, place, elo, statLine, onView, onOpen, highlight, away, found, start, end, marks, badge, children, ...item
}: PlayerCardProps) {
  const { t } = useTranslation();
  const rankName = useRankName();
  const { uid } = user;
  const name = user.userName || t("profilesPage.unknownPlayer");
  const label = <Text truncate bold={highlight} tone={highlight ? "accent" : away ? "muted" : "text"}>{name}</Text>;

  return (
    <Card {...item} data-found={found ? "" : undefined}>
      <Main gap="md">
        {start}
        {place !== undefined && (
          <Text size="sm" tone="muted" style={{ width: "4ch", textAlign: "right", flexShrink: 0 }}>{place === null ? "—" : `#${place}`}</Text>
        )}
        <Avatar name={user.userName || t("profilesPage.unknownFallback")} src={user.userProfilePic} size={AVATAR_SIZE} />
        <Identity grow>
          <Row>
            <CountryFlag code={user.countryCode} />
            <PlayerName name={name} tag={user.tag}>
              {onOpen ? <NameButton type="button" onClick={onOpen}>{label}</NameButton> : label}
            </PlayerName>
          </Row>
          {marks}
          <UserTitle title={user.userTitle} />
        </Identity>
        {badge}
        <Text size="sm" tone="muted" {...(statLine === undefined ? { "data-rank-name": "" } : { "data-stat-line": "" })} style={{ flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
          {statLine ?? (elo != null && rankName(getRank(elo)))}
        </Text>
        {elo === null && <span style={{ width: RATING_SIZE, flexShrink: 0 }} />}
        {elo != null && <Rating elo={elo} size={RATING_SIZE} />}
        {uid && <ProfileButton uid={uid} onView={onView} />}
        {end && <End>{end}</End>}
      </Main>
      {children && <Details>{children}</Details>}
    </Card>
  );
}
