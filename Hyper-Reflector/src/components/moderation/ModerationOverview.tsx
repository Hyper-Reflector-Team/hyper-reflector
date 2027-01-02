import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getModerationLog, getPunishedPlayers, liftPunishment } from '../../external-api/moderation'
import { errorText, lengthText, untilText } from '../../moderation/text'
import type { LogEntry, PunishedPlayer, Punishment, PunishmentKind } from '../../moderation/types'
import { Button, ErrorText, Page, Row, Section, Spinner, Stack, Text } from '../../ui'
import { PLAYERS_PAGE_WIDTH } from '../players/pageWidth'

const KINDS: PunishmentKind[] = ['ban', 'mute']

const dateText = (at: number) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

type PunishmentLineProps = {
  player: PunishedPlayer
  kind: PunishmentKind
  punishment: Punishment
  disabled: boolean
  onLift: () => void
  onOpenProfile: (uid: string) => void
}

function PunishmentLine({ player, kind, punishment, disabled, onLift, onOpenProfile }: PunishmentLineProps) {
  const { t } = useTranslation()
  const details = [untilText(t, punishment.until), t('moderation.by', { name: punishment.byName }), punishment.reason]
  return (
    <Row as="li" justify="space-between" gap="md">
      <Stack gap="none">
        <Row>
          <Button type="button" variant="link" onClick={() => onOpenProfile(player.uid)}>{player.userName}</Button>
          <Text size="sm" tone={kind === 'ban' ? 'bad' : 'warn'}>{t(`moderation.${kind}State`)}</Text>
        </Row>
        <Text size="sm" tone="muted" style={{ overflowWrap: 'anywhere' }}>{details.filter(Boolean).join(' · ')}</Text>
      </Stack>
      <Button type="button" size="sm" disabled={disabled} onClick={onLift}>{t(`moderation.un${kind}`)}</Button>
    </Row>
  )
}

function LogLine({ entry }: { entry: LogEntry }) {
  const { t } = useTranslation()
  const { action, byName, targetName, minutes, reason, at } = entry
  const details = [minutes !== undefined && lengthText(t, minutes), reason]
  return (
    <Row as="li" justify="space-between" align="start" gap="md">
      <Stack gap="none">
        <Text>{t(`moderation.log.${action}`, { by: byName, target: targetName })}</Text>
        <Text size="sm" tone="muted" style={{ overflowWrap: 'anywhere' }}>{details.filter(Boolean).join(' · ')}</Text>
      </Stack>
      <Text size="sm" tone="muted" style={{ flexShrink: 0 }}>{dateText(at)}</Text>
    </Row>
  )
}

const LIST_STYLE = { margin: 0, padding: 0, listStyle: 'none' }

/** Who is muted or banned now, and who did what. */
export function ModerationOverview({ onOpenProfile }: { onOpenProfile: (uid: string) => void }) {
  const { t } = useTranslation()
  const [players, setPlayers] = useState<PunishedPlayer[] | null>(null)
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (err) {
      console.error('[moderation] Overview failed:', err)
      setError(errorText(t, err))
    } finally {
      setBusy(false)
    }
  }, [t])

  const load = useCallback(async () => {
    const [punished, log] = await Promise.all([getPunishedPlayers(), getModerationLog()])
    setPlayers(punished.players)
    setEntries(log.entries)
    setNextCursor(log.nextCursor)
  }, [])

  const loadMore = async () => {
    const log = await getModerationLog(nextCursor)
    setEntries((prev) => [...prev, ...log.entries])
    setNextCursor(log.nextCursor)
  }

  useEffect(() => {
    void run(load)
  }, [run, load])

  return (
    <Page width={PLAYERS_PAGE_WIDTH}>
      <ErrorText>{error}</ErrorText>
      {!players && !error && <Spinner />}
      {players && (
        <>
          <Section
            title={t('moderation.current')}
            accessory={<Button type="button" size="sm" disabled={busy} onClick={() => void run(load)}>{t('playerProfilePage.refresh')}</Button>}
          >
            {players.length === 0 && <Text size="sm" tone="muted">{t('moderation.nobody')}</Text>}
            <Stack as="ul" gap="md" style={LIST_STYLE}>
              {players.flatMap((player) => KINDS.map((kind) => {
                const punishment = player[kind]
                return punishment && (
                  <PunishmentLine
                    key={`${player.uid}-${kind}`}
                    player={player}
                    kind={kind}
                    punishment={punishment}
                    disabled={busy}
                    onOpenProfile={onOpenProfile}
                    onLift={() => void run(async () => {
                      await liftPunishment(kind, player.uid)
                      await load()
                    })}
                  />
                )
              }))}
            </Stack>
          </Section>
          <Section title={t('moderation.logTitle')}>
            {entries.length === 0 && <Text size="sm" tone="muted">{t('moderation.logEmpty')}</Text>}
            <Stack as="ul" gap="md" style={LIST_STYLE}>
              {entries.map((entry) => <LogLine key={entry.id} entry={entry} />)}
            </Stack>
            {nextCursor && <Button type="button" disabled={busy} onClick={() => void run(loadMore)}>{t('moderation.loadMore')}</Button>}
          </Section>
        </>
      )}
    </Page>
  )
}
