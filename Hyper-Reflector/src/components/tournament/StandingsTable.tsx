import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { getStandings } from '../../tournaments/bracketEngine'
import type { TournamentMatch } from '../../types'
import { Panel, PanelHeader } from '../../ui'
import { PlayerLink } from './ProfileLinks'

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;

  th, td {
    padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.md};
    text-align: right;
  }
  th { color: ${({ theme }) => theme.colors.muted}; font-weight: normal; font-size: ${({ theme }) => theme.font.size.sm}; }
  th:nth-of-type(2), td:nth-of-type(2) { width: 100%; max-width: 0; text-align: left; }
  tbody tr { border-top: 1px solid ${({ theme }) => theme.colors.border}; }
`

export function StandingsTable({ title, matches }: { title: string; matches: TournamentMatch[] }) {
  const { t } = useTranslation()
  const hasScores = matches.some((m) => m.score)
  return (
    <Panel>
      <PanelHeader>{title}</PanelHeader>
      <Table>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{t('tournamentPage.player')}</th>
            <th scope="col">{t('tournamentPage.played')}</th>
            <th scope="col">{t('tournamentPage.wins')}</th>
            <th scope="col">{t('tournamentPage.losses')}</th>
            {hasScores && <th scope="col">{t('tournamentPage.games')}</th>}
          </tr>
        </thead>
        <tbody>
          {getStandings(matches).map(({ uid, userName, wins, losses, gamesWon, gamesLost, rank }) => (
            <tr key={uid}>
              <td>{rank}</td>
              <td><PlayerLink uid={uid} name={userName} /></td>
              <td>{wins + losses}</td>
              <td>{wins}</td>
              <td>{losses}</td>
              {hasScores && <td style={{ whiteSpace: 'nowrap' }}>{gamesWon}–{gamesLost}</td>}
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}
