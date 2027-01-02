import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { onAuthStateChanged } from 'firebase/auth'
import { SignInForm } from '../components/SignInForm'
import { TournamentDetail } from '../components/tournament/TournamentDetail'
import { TournamentList, type DeletedTournament } from '../components/tournament/TournamentList'
import { createOnlineTournaments } from '../tournaments/onlineTournaments'
import { Button, Modal, Row, Stack, Text, TiledBackground } from '../ui'
import { isBracketWindow, isObsPage } from './address'
import { auth, leave, signIn } from './auth'
import { BracketPage } from './BracketPage'
import { ObsPage } from './ObsPage'
import { usePageRefresh } from './usePageRefresh'

const REFRESH_MS = isObsPage ? 10_000 : 15_000

const tournaments = createOnlineTournaments({
  fetch: (url, init) => window.fetch(url, init),
  apiUrl: import.meta.env.VITE_SITE_API_URL || 'https://server.hyper-reflector.com',
  getIdToken: async () => auth.currentUser?.getIdToken(),
})

async function popOut(id: string) {
  const address = `?t=${encodeURIComponent(id)}&bracket`
  if (!window.open(address, 'pools-bracket', 'popup,width=1100,height=750')) throw new Error('The browser blocked the window')
}

const idFromUrl = () => new URLSearchParams(window.location.search).get('t')

export function PoolsSite() {
  const { t } = useTranslation()
  const [selectedId, setSelectedId] = useState(idFromUrl)
  const [deleted, setDeleted] = useState<DeletedTournament | null>(null)
  const [uid, setUid] = useState<string | null>(null)
  const [signInOpen, setSignInOpen] = useState(false)
  const refresh = usePageRefresh(REFRESH_MS)

  useEffect(() => onAuthStateChanged(auth, (user) => {
    setUid(user?.uid ?? null)
    if (user) setSignInOpen(false)
  }), [])

  useEffect(() => {
    const update = () => setSelectedId(idFromUrl())
    window.addEventListener('popstate', update)
    return () => window.removeEventListener('popstate', update)
  }, [])

  const open = (id: string | null) => {
    window.history.pushState(null, '', id ? `?t=${encodeURIComponent(id)}` : window.location.pathname)
    setSelectedId(id)
  }
  const openSignIn = uid ? undefined : () => setSignInOpen(true)

  if (isObsPage && selectedId) return <ObsPage source={tournaments} tournamentId={selectedId} refreshSignal={refresh} />
  if (isBracketWindow && selectedId) {
    return <BracketPage source={tournaments} tournamentId={selectedId} currentUid={uid} refreshSignal={refresh} />
  }

  return (
    <TiledBackground>
      <Stack gap="none" style={{ height: '100%' }}>
        <Row as="header" pad="md" justify="space-between" style={{ flexShrink: 0 }}>
          <Text size="lg" bold>
            <a href="/" style={{ color: 'inherit', textDecoration: 'none' }}>{t('appV2.appName')}</a>
          </Text>
          {uid ? (
            <Button type="button" size="sm" onClick={() => void leave()}>{t('site.signOut')}</Button>
          ) : (
            <Button type="button" size="sm" onClick={openSignIn}>{t('loginPage.signIn')}</Button>
          )}
        </Row>
        <main style={{ flex: 1, minHeight: 0 }}>
          {selectedId ? (
            <TournamentDetail
              key={selectedId}
              tournamentId={selectedId}
              source={tournaments}
              currentUid={uid}
              refreshSignal={refresh}
              onBack={() => open(null)}
              onDeleted={setDeleted}
              onPopOut={() => popOut(selectedId)}
              onNeedSignIn={openSignIn}
            />
          ) : (
            <TournamentList
              source={tournaments}
              currentUid={uid}
              onSelect={(id) => {
                setDeleted(null)
                open(id)
              }}
              deleted={deleted}
              onDismissDeleted={() => setDeleted(null)}
              onNeedSignIn={openSignIn}
            />
          )}
        </main>
      </Stack>

      {signInOpen && (
        <Modal
          title={t('loginPage.signIn')}
          width={360}
          closeLabel={t('tournamentPage.cancel')}
          onClose={() => setSignInOpen(false)}
        >
          <Stack gap="md">
            <Text as="p" size="sm" tone="muted">{t('site.useAppAccount')}</Text>
            <SignInForm onSignIn={signIn} />
          </Stack>
        </Modal>
      )}
    </TiledBackground>
  )
}
