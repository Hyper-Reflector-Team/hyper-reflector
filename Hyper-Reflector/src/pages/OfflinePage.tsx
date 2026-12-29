import { useState } from 'react'
import { NavRail, type Page } from '../components/NavRail'
import { LabPage } from './LabPage'
import { SettingsPage } from './SettingsPage'
import { TournamentPage } from './TournamentPage'

const OFFLINE_PAGES: Page[] = ['pools', 'lab', 'settings']

export function OfflinePage({ onSignIn }: { onSignIn: () => void }) {
  const [page, setPage] = useState<Page>('lab')

  return (
    <div className="flex h-full">
      <NavRail currentPage={page} onNavigate={setPage} pages={OFFLINE_PAGES} onSignIn={onSignIn} />
      <main className="flex-1 overflow-hidden">
        {page === 'lab' && <LabPage />}
        {page === 'pools' && <TournamentPage currentUser={null} />}
        {page === 'settings' && <SettingsPage />}
      </main>
    </div>
  )
}
