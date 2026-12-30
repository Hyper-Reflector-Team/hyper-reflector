import styled from "@emotion/styled";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Divider, IconButton, Panel, Row, Spinner, Stack, Text, Versus } from "../../ui";
import { UnconfirmedBadge } from "../UnconfirmedBadge";
import { GameStats } from "./GameStats";
import { ReplayActions } from "./ReplayActions";
import type { MatchCharEntry, MatchDetail, PlayerMatch } from "./types";

const Summary = styled(Stack)`
  cursor: pointer;

  &:hover { background: ${({ theme }) => theme.colors.raised}; }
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
  wins: number;
  onOpenProfile?: (uid: string) => void;
};

function MatchSide({ align, name, uid, characters, wins, onOpenProfile }: MatchSideProps) {
  const { t } = useTranslation();
  const [first, ...rest] = characters
    .filter((c) => c.char)
    .map((c) => `${c.char}${c.super != null ? t("playerProfilePage.superArtSuffix", { num: c.super + 1 }) : ""}`);

  return (
    <Stack gap="none" align={align}>
      {uid && onOpenProfile ? (
        <Button
          type="button"
          variant="link"
          onClick={(e) => {
            e.stopPropagation();
            onOpenProfile(uid);
          }}
        >
          {name}
        </Button>
      ) : (
        <Text bold>{name}</Text>
      )}
      {first && (
        <Row>
          <Text size="sm" tone="accent">{first}</Text>
          {rest.length > 0 && (
            <Badge title={rest.join(", ")}>{t("playerProfilePage.moreCount", { count: rest.length })}</Badge>
          )}
        </Row>
      )}
      <Text size="sm" tone="muted">{t("playerProfilePage.winsCount", { count: wins })}</Text>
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

export function MatchCard({ match, expanded, loading, detail, onToggle, onOpenProfile }: MatchCardProps) {
  const { t } = useTranslation();
  const date = match.timestamp ? new Date(match.timestamp).toLocaleString() : t("playerProfilePage.unknownDate");
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <Panel>
      <Summary pad="sm" gap="xs" onClick={onToggle}>
        <Row justify="space-between">
          <Row>
            <Text size="sm" tone="muted">{date}</Text>
            {!!match.unconfirmedGames && <UnconfirmedBadge count={match.unconfirmedGames} />}
          </Row>
          <IconButton type="button" size="sm" variant="ghost" aria-expanded={expanded} aria-label={date}>
            <Chevron size={13} />
          </IconButton>
        </Row>
        <Versus
          left={
            <MatchSide
              align="start"
              name={match.player1Name || t("playerProfilePage.player1Fallback")}
              uid={match.player1Uid}
              characters={charactersOf(match, 1)}
              wins={match.p1Wins ?? 0}
              onOpenProfile={onOpenProfile}
            />
          }
          right={
            <MatchSide
              align="end"
              name={match.player2Name || t("playerProfilePage.player2Fallback")}
              uid={match.player2Uid}
              characters={charactersOf(match, 2)}
              wins={match.p2Wins ?? 0}
              onOpenProfile={onOpenProfile}
            />
          }
        >
          <Text size="sm" tone="muted">{t("playerProfilePage.vs")}</Text>
        </Versus>
      </Summary>
      {match.replay && (
        <>
          <Divider />
          <Stack pad="sm">
            <ReplayActions key={match.replay.id} replay={match.replay} />
          </Stack>
        </>
      )}
      {expanded && (
        <>
          <Divider />
          <Stack pad="sm">
            <Text size="sm" tone="muted">
              {t("playerProfilePage.session", { id: match.sessionId || t("playerProfilePage.sessionUnknown") })}
            </Text>
            {loading ? (
              <Spinner size={18} />
            ) : detail ? (
              <>
                {Array.isArray(detail.matches) &&
                  detail.matches.map((game, i) => <GameStats key={i} game={game} index={i} detail={detail} />)}
                <RawData>{JSON.stringify(detail, null, 2)}</RawData>
              </>
            ) : (
              <Text size="sm" tone="muted">{t("playerProfilePage.noDataAvailable")}</Text>
            )}
          </Stack>
        </>
      )}
    </Panel>
  );
}
