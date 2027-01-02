import { useTranslation } from 'react-i18next'
import { StreamBracket } from '../components/tournament/StreamBracket'
import { useTournamentEditor } from '../components/tournament/useTournamentEditor'
import type { TournamentSource } from '../tournaments/tournamentSource'
import { Centered, EmptyText } from '../ui'

type ObsPageProps = { source: TournamentSource; tournamentId: string; refreshSignal: unknown }

/** The bracket for streaming software, on a see-through page. */
export function ObsPage({ source, tournamentId, refreshSignal }: ObsPageProps) {
  const { t } = useTranslation()
  const { view, failed, deleted } = useTournamentEditor(source, tournamentId, refreshSignal)
  // Viewers see this page, so once there is a bracket a failed refresh is not mentioned.
  if (view && view.matches.length > 0) return <StreamBracket view={view} />
  if (!view && !failed) return null
  const text = view ? 'noBracketYet' : deleted ? 'noLongerExists' : 'loadFailed'
  return <Centered><EmptyText>{t(`tournamentPage.${text}`)}</EmptyText></Centered>
}
