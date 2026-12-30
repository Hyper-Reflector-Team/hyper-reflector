import { useState } from "react";
import { RefreshCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, ErrorText, Input, Page, Section, Spinner, Stack, Text } from "../../ui";
import { MatchCard } from "../profile/MatchCard";
import { useMatchDetails } from "../profile/useMatchDetails";
import { PLAYERS_PAGE_WIDTH } from "./pageWidth";
import { useReplays } from "./useReplays";

export function Replays({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const { term, matches, cursor, failed, loading, refresh, loadMore } = useReplays(text);
  const { expandedId, fetchingId, details, toggle } = useMatchDetails();

  return (
    <Page width={PLAYERS_PAGE_WIDTH}>
      <Input
        type="search"
        aria-label={t("profilesPage.searchPlaceholder")}
        placeholder={t("profilesPage.searchPlaceholder")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Section
        title={t("replays.recent")}
        accessory={
          <Button type="button" size="sm" variant="ghost" disabled={loading} onClick={() => void refresh()}>
            <RefreshCcw size={12} /> {t("profilesPage.refresh")}
          </Button>
        }
      >
        <Text as="p" size="sm" tone="muted">{t("replays.keptFor")}</Text>
        {failed && <ErrorText>{t("replays.loadFailed")}</ErrorText>}
        {matches.length === 0 && !failed && (loading ? (
          <Spinner size={18} />
        ) : (
          <Text as="p" size="sm" tone="muted">
            {term ? t("replays.noneFound", { term }) : t("replays.none")}
          </Text>
        ))}
        <Stack aria-busy={loading} style={{ opacity: loading ? 0.6 : 1 }}>
          {matches.map((match) => {
            const matchId = match.sessionId ?? "";
            return (
              <MatchCard
                key={matchId}
                match={match}
                expanded={expandedId === matchId}
                loading={fetchingId === matchId}
                detail={details[matchId]}
                onToggle={() => void toggle(matchId, match.player1Uid ?? "")}
                onOpenProfile={onOpenProfile}
              />
            );
          })}
        </Stack>
        {cursor && (
          <Button type="button" size="sm" block disabled={loading} onClick={() => void loadMore()}>
            {t("profilesPage.loadMore")}
          </Button>
        )}
      </Section>
    </Page>
  );
}
