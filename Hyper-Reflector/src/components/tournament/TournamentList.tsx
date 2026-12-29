import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import type { Tournament } from '../../types'
import { Button, ErrorText, Heading, Page, Row, Spinner, Stack, Text } from '../../ui'
import { TournamentCard } from './TournamentCard'
import { TournamentDialog } from './TournamentDialog'

type TournamentListProps = {
  source: TournamentSource
  tabs?: ReactNode
  onSelect: (id: string) => void
  /** Called instead of opening the form when the visitor has to sign in first. */
  onNeedSignIn?: () => void
}

export function TournamentList({ source, tabs, onSelect, onNeedSignIn }: TournamentListProps) {
  const { t } = useTranslation()
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const latestLoad = useRef(0)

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

  return (
    <Page width={820}>
      <Row justify="space-between" wrap>
        <Heading as="h1">{t('tournamentPage.title')}</Heading>
        <Button type="button" variant="primary" onClick={() => (onNeedSignIn ? onNeedSignIn() : setCreateOpen(true))}>
          <Plus size={14} /> {t('tournamentPage.createTournament')}
        </Button>
      </Row>

      {tabs}
      {source.isLocal && <Text as="p" size="sm" tone="muted">{t('tournamentPage.localHint')}</Text>}
      <ErrorText>{error}</ErrorText>
      {loading && tournaments.length === 0 && <Spinner />}
      {!loading && !error && tournaments.length === 0 && (
        <Text as="p" tone="muted" style={{ padding: 32, textAlign: 'center' }}>
          {t('tournamentPage.noTournamentsYet')}
        </Text>
      )}

      <Stack>
        {tournaments.map((tournament) => (
          <TournamentCard key={tournament.id} tournament={tournament} onClick={() => onSelect(tournament.id)} />
        ))}
      </Stack>

      {cursor && (
        <Button type="button" block disabled={loading} onClick={() => void load(cursor)}>
          {loading && <Spinner size={14} inline />}
          {t('tournamentPage.loadMore')}
        </Button>
      )}

      {createOpen && (
        <TournamentDialog
          onClose={() => setCreateOpen(false)}
          onSubmit={async (details) => {
            const { tournament } = await source.create(details)
            if (!tournament) return false
            setCreateOpen(false)
            onSelect(tournament.id)
            return true
          }}
        />
      )}
    </Page>
  )
}
