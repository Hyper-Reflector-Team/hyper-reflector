import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { getStandings } from '../../tournaments/bracketEngine'
import type { TournamentMatch } from '../../types'
import { Panel, Text } from '../../ui'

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

export function StandingsTable({ matches }: { matches: TournamentMatch[] }) {
  const { t } = useTranslation()
  return (
    <Panel>
      <Table>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{t('tournamentPage.player')}</th>
            <th scope="col">{t('tournamentPage.played')}</th>
            <th scope="col">{t('tournamentPage.wins')}</th>
            <th scope="col">{t('tournamentPage.losses')}</th>
          </tr>
        </thead>
        <tbody>
          {getStandings(matches).map(({ uid, userName, wins, losses, rank }) => (
            <tr key={uid}>
              <td>{rank}</td>
              <td><Text as="div" truncate>{userName}</Text></td>
              <td>{wins + losses}</td>
              <td>{wins}</td>
              <td>{losses}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}
