import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import type { Tournament } from '../../types'
import { Button, EmptyText, ErrorText, Heading, IconButton, Notice, Page, Panel, Row, Spinner, Stack, Text } from '../../ui'
import { LoadMoreButton } from '../ListActions'
import { TournamentCard } from './TournamentCard'
import { TournamentDialog } from './TournamentDialog'

export type DeletedTournament = { id: string; name: string }

type TournamentListProps = {
  source: TournamentSource
  /** Shows their own unlisted tournaments too. */
  currentUid: string | null
  tabs?: ReactNode
  onSelect: (id: string) => void
  /** The one that was just deleted. It is left out of the list. */
  deleted: DeletedTournament | null
  onDismissDeleted: () => void
  /** Called instead of opening the form when the visitor has to sign in first. */
  onNeedSignIn?: () => void
}

export function TournamentList({ source, currentUid, tabs, onSelect, deleted, onDismissDeleted, onNeedSignIn }: TournamentListProps) {
  const { t } = useTranslation()
  const [loaded, setTournaments] = useState<Tournament[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const latestLoad = useRef(0)
  const [deletedId, setDeletedId] = useState(deleted?.id)
  // Stays out of the list after the notice is gone.
  if (deleted && deleted.id !== deletedId) setDeletedId(deleted.id)
  const isLeft = (tournament: Tournament) => tournament.id !== deletedId
  const tournaments = loaded.filter(isLeft)
  const [own, setOwn] = useState<Tournament[]>([])
  const unlisted = own.filter(isLeft)

  const load = async (from: string | null) => {
    const id = ++latestLoad.current
    setLoading(true)
    const res = await source.list(from)
    if (id !== latestLoad.current) return
    setLoading(false)
    setError(res.error ? (source.isLocal ? res.error : t('tournamentPage.listFailed')) : null)
    if (res.error) return
    const list = res.tournaments ?? []
    setTournaments((prev) => (from ? [...prev, ...list] : list))
    setCursor(res.nextCursor ?? null)
  }

  useEffect(() => {
    void load(null)
    return () => {
      latestLoad.current++
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  useEffect(() => {
    setOwn([])
    if (!currentUid || !source.listOwnUnlisted) return
    let current = true
    void source.listOwnUnlisted().then(({ tournaments = [], error }) => {
      if (!current) return
      setOwn(tournaments)
      if (error) setError(t('tournamentPage.listFailed'))
    })
    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, currentUid])

  const cards = (list: Tournament[]) => (
    <Stack>
      {list.map((tournament) => (
        <TournamentCard key={tournament.id} tournament={tournament} onClick={() => onSelect(tournament.id)} />
      ))}
    </Stack>
  )

  return (
    <Page
      title={t('tournamentPage.title')}
      actions={
        <Row gap="lg">
          {tabs}
          <Button type="button" variant="primary" onClick={() => (onNeedSignIn ? onNeedSignIn() : setCreateOpen(true))}>
            <Plus size={14} /> {t('tournamentPage.createTournament')}
          </Button>
        </Row>
      }
    >
      {deleted && (
        <Notice
          tone="good"
          action={
            <IconButton
              type="button"
              size="sm"
              variant="ghost"
              title={t('tournamentPage.dismiss')}
              aria-label={t('tournamentPage.dismiss')}
              onClick={onDismissDeleted}
            >
              <X size={14} />
            </IconButton>
          }
        >
          {t('tournamentPage.tournamentDeleted', { name: deleted.name })}
        </Notice>
      )}
      {source.isLocal && tournaments.length > 0 && (
        <Panel>
          <Row pad="md"><Text size="sm" tone="muted">{t('tournamentPage.localHint')}</Text></Row>
        </Panel>
      )}
      <ErrorText>{error}</ErrorText>
      {loading && tournaments.length === 0 && <Spinner />}
      {!loading && !error && tournaments.length === 0 && (
        <Panel>
          <EmptyText>
            {t('tournamentPage.noTournamentsYet')}
            {source.isLocal && <><br />{t('tournamentPage.localHint')}</>}
          </EmptyText>
        </Panel>
      )}

      {unlisted.length > 0 && (
        <>
          <Heading as="h2">{t('tournamentPage.yourUnlisted')}</Heading>
          {cards(unlisted)}
          <Heading as="h2">{t('tournamentPage.everyTournament')}</Heading>
        </>
      )}
      {cards(tournaments)}

      {cursor && (
        <LoadMoreButton disabled={loading} onClick={() => void load(cursor)} />
      )}

      {createOpen && (
        <TournamentDialog
          isLocal={source.isLocal}
          onClose={() => setCreateOpen(false)}
          onSubmit={async (details) => {
            const { tournament, error } = await source.create(details)
            if (!tournament) return error ?? false
            setCreateOpen(false)
            onSelect(tournament.id)
            return true
          }}
        />
      )}
    </Page>
  )
}
