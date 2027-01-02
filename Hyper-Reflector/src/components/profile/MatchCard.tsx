import styled from "@emotion/styled";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge, Button, ErrorText, IconButton, Row, Score, Spinner, Stack, Text, Versus } from "../../ui";
import { UnconfirmedBadge } from "../UnconfirmedBadge";
import { GameStats } from "./GameStats";
import { ReplayActions } from "./ReplayActions";
import type { MatchCharEntry, MatchDetail, PlayerMatch } from "./types";
import { useReplay } from "./useReplay";

const Card = styled.article`
  container-type: inline-size;
`;

const Summary = styled.div`
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr) 200px 26px;
  align-items: center;
  gap: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.lg};
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.sm};
  border-radius: ${({ theme }) => theme.radius.md};
  cursor: pointer;

  &:hover, &:focus-within { background: ${({ theme }) => theme.colors.raised}; }
  &:hover button:not(:hover), &:focus-within button:not(:hover) { background: ${({ theme }) => theme.colors.raisedHover}; }
  &:hover .plain:not(:hover), &:focus-within .plain:not(:hover), .names button:not(:hover) { background: none !important; }

  @container (max-width: 680px) {
    grid-template-columns: 76px minmax(0, 1fr) 26px;
    .replay { grid-column: 2; grid-row: 2; }
    .replay:empty { display: none; }
  }
`;

const Details = styled(Stack)`
  margin: ${({ theme }) => theme.space.xs} 0 ${({ theme }) => theme.space.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
`;

const RawData = styled.pre`
  max-height: 256px;
  margin: 0;
  overflow: auto;
  font-size: ${({ theme }) => theme.font.size.sm};
  white-space: pre-wrap;
  word-break: break-all;
`;

type MatchSideProps = {
  align: "start" | "end";
  name: string;
  uid?: string;
  characters: MatchCharEntry[];
  onOpenProfile?: (uid: string) => void;
};

function MatchSide({ align, name, uid, characters, onOpenProfile }: MatchSideProps) {
  const { t } = useTranslation();
  const [first, ...rest] = characters
    .filter((c) => c.char)
    .map((c) => `${c.char}${c.super != null ? t("playerProfilePage.superArtSuffix", { num: c.super + 1 }) : ""}`);

  return (
    <Stack gap="none" align={align} className="names">
      {uid && onOpenProfile ? (
        <Button
          type="button"
          variant="link"
          size="sm"
          style={{ maxWidth: "100%" }}
          onClick={(e) => {
            e.stopPropagation();
            onOpenProfile(uid);
          }}
        >
          <Text truncate bold>{name}</Text>
        </Button>
      ) : (
        <Text truncate bold>{name}</Text>
      )}
      {first && (
        <Row gap="xs">
          <Text size="xs" tone="muted" truncate>{first}</Text>
          {rest.length > 0 && (
            <Badge title={rest.join(", ")}>{t("playerProfilePage.moreCount", { count: rest.length })}</Badge>
          )}
        </Row>
      )}
    </Stack>
  );
}

function charactersOf(match: PlayerMatch, player: 1 | 2): MatchCharEntry[] {
  const list = match[`player${player}Chars`];
  if (list?.length) return list;
  const char = match[`player${player}Char`];
  return char ? [{ char, super: match[`player${player}Super`] }] : [];
}

type MatchCardProps = {
  match: PlayerMatch;
  expanded: boolean;
  loading: boolean;
  detail?: MatchDetail;
  onToggle: () => void;
  onOpenProfile?: (uid: string) => void;
};

/** The day above the time, with the year only when it isn't this one. */
function MatchDate({ timestamp }: { timestamp?: number }) {
  const { t } = useTranslation();
  if (!timestamp) return <Text size="xs" tone="muted">{t("playerProfilePage.unknownDate")}</Text>;
  const date = new Date(timestamp);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return (
    <Stack gap="none" title={date.toLocaleString()}>
      <Text size="xs">{date.toLocaleDateString(undefined, { month: "short", day: "numeric", year })}</Text>
      <Text size="xs" tone="muted">{date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</Text>
    </Stack>
  );
}

export function MatchCard({ match, expanded, loading, detail, onToggle, onOpenProfile }: MatchCardProps) {
  const { t } = useTranslation();
  const replay = useReplay(match.replay ?? undefined);
  const Chevron = expanded ? ChevronUp : ChevronDown;
  const detailsLabel = t(expanded ? "playerProfilePage.hideDetails" : "playerProfilePage.showDetails");

  return (
    <Card>
      <Summary onClick={onToggle}>
        <MatchDate timestamp={match.timestamp} />
        <Versus
          left={
            <MatchSide
              align="start"
              name={match.player1Name || t("playerProfilePage.player1Fallback")}
              uid={match.player1Uid}
              characters={charactersOf(match, 1)}
              onOpenProfile={onOpenProfile}
            />
          }
          right={
            <MatchSide
              align="end"
              name={match.player2Name || t("playerProfilePage.player2Fallback")}
              uid={match.player2Uid}
              characters={charactersOf(match, 2)}
              onOpenProfile={onOpenProfile}
            />
          }
        >
          <Stack gap="xs" align="center">
            <Score left={match.p1Wins ?? 0} right={match.p2Wins ?? 0} />
            {!!match.unconfirmedGames && <UnconfirmedBadge count={match.unconfirmedGames} />}
          </Stack>
        </Versus>
        <Row className="replay" onClick={(e) => e.stopPropagation()}>
          {match.replay && <ReplayActions replay={match.replay} state={replay} />}
        </Row>
        <IconButton
          type="button"
          className="plain"
          size="sm"
          variant="ghost"
          title={detailsLabel}
          aria-label={detailsLabel}
          aria-expanded={expanded}
        >
          <Chevron size={13} />
        </IconButton>
      </Summary>
      {replay.savedTo && <Text as="p" size="sm" tone="muted">{t("replays.savedTo", { path: replay.savedTo })}</Text>}
      {replay.error && <ErrorText>{t("replays.failed", { reason: replay.error })}</ErrorText>}
      {expanded && (
        <Details pad="md">
          <Text size="sm" tone="muted">
            {t("playerProfilePage.session", { id: match.sessionId || t("playerProfilePage.sessionUnknown") })}
          </Text>
          {loading ? (
            <Spinner />
          ) : detail ? (
            <>
              {Array.isArray(detail.matches) &&
                detail.matches.map((game, i) => <GameStats key={i} game={game} index={i} detail={detail} />)}
              <RawData>{JSON.stringify(detail, null, 2)}</RawData>
            </>
          ) : (
            <Text size="sm" tone="muted">{t("playerProfilePage.noDataAvailable")}</Text>
          )}
        </Details>
      )}
    </Card>
  );
}
