import { useState } from 'react'
import { AppLayout } from '../components/shell/AppLayout'
import { MainMenu, type Page } from '../components/shell/MainMenu'
import { LabPage } from './LabPage'
import { SettingsPage } from './SettingsPage'
import { TournamentPage } from './TournamentPage'

const OFFLINE_PAGES: Page[] = ['pools', 'lab', 'settings']

export function OfflinePage({ onSignIn }: { onSignIn: () => void }) {
  const [page, setPage] = useState<Page>('lab')

  return (
    <AppLayout menu={<MainMenu currentPage={page} onNavigate={setPage} pages={OFFLINE_PAGES} onSignIn={onSignIn} />}>
      {page === 'lab' && <LabPage />}
      {page === 'pools' && <TournamentPage currentUser={null} />}
      {page === 'settings' && <SettingsPage />}
    </AppLayout>
  )
}
