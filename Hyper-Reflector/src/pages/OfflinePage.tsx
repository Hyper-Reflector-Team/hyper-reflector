import { useState } from 'react'
import { AppLayout } from '../components/shell/AppLayout'
import { MainMenu, type Page } from '../components/shell/MainMenu'
import { LabPage } from './LabPage'
import { SettingsPage } from './SettingsPage'
import { TournamentPage, type PoolsView } from './TournamentPage'

const OFFLINE_PAGES: Page[] = ['pools', 'lab', 'settings']

export function OfflinePage({ onSignIn }: { onSignIn: () => void }) {
  const [page, setPage] = useState<Page>('lab')
  const [pools, setPools] = useState<PoolsView>({ tab: 'local', tournamentId: null })

  return (
    <AppLayout menu={<MainMenu currentPage={page} onNavigate={setPage} pages={OFFLINE_PAGES} onSignIn={onSignIn} />}>
      {page === 'lab' && <LabPage />}
      {page === 'pools' && <TournamentPage view={pools} onChangeView={setPools} currentUser={null} />}
      {page === 'settings' && <SettingsPage />}
    </AppLayout>
  )
}
