import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorText, Input, PageBody, Section, Spinner, Stack, Text } from "../../ui";
import { LoadMoreButton, RefreshButton } from "../ListActions";
import { MatchCard } from "../profile/MatchCard";
import { useMatchDetails } from "../profile/useMatchDetails";
import { useReplays } from "./useReplays";

export function Replays({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const { term, matches, cursor, failed, loading, refresh, loadMore } = useReplays(text);
  const { expandedId, fetchingId, details, toggle } = useMatchDetails();

  return (
    <PageBody>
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
          <RefreshButton disabled={loading} onClick={() => void refresh()} />
        }
      >
        <Text as="p" size="sm" tone="muted">{t("replays.keptFor")}</Text>
        {failed && <ErrorText>{t("replays.loadFailed")}</ErrorText>}
        {matches.length === 0 && !failed && (loading ? (
          <Spinner />
        ) : (
          <Text as="p" size="sm" tone="muted">
            {term ? t("replays.noneFound", { term }) : t("replays.none")}
          </Text>
        ))}
        <Stack gap="xs" aria-busy={loading} style={{ opacity: loading ? 0.6 : 1 }}>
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
          <LoadMoreButton disabled={loading} onClick={() => void loadMore()} />
        )}
      </Section>
    </PageBody>
  );
}
