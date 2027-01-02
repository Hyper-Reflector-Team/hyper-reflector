import { useTranslation } from 'react-i18next'
import { useDroppable } from '@dnd-kit/core'
import type { Pool } from '../../tournaments/pools'
import { Button, Row } from '../../ui'

/** The pools, one pool by its index, or the bracket that follows them. Without pools, 'finals' is the whole bracket. */
export type Stage = 'overview' | 'finals' | number

function StageTab({ stage, label, title, isActive, onOpen }: {
  stage: Stage
  label: string
  title?: string
  isActive: boolean
  onOpen: () => void
}) {
  // Holding a player over a tab opens it, so they can be put in another pool.
  const { setNodeRef } = useDroppable({ id: `stage-${stage}`, data: { stage }, disabled: stage === 'overview' })
  return (
    <Button
      ref={setNodeRef}
      type="button"
      size="sm"
      variant={isActive ? 'primary' : 'secondary'}
      title={title}
      aria-label={title}
      aria-current={isActive ? 'page' : undefined}
      style={{ minWidth: 32 }}
      onClick={onOpen}
    >
      {label}
    </Button>
  )
}

export function StageTabs({ pools, active, onChange }: { pools: Pool[]; active: Stage; onChange: (stage: Stage) => void }) {
  const { t } = useTranslation()
  const tab = (stage: Stage, label: string, title?: string) => (
    <StageTab key={stage} stage={stage} label={label} title={title} isActive={stage === active} onOpen={() => onChange(stage)} />
  )
  return (
    <Row as="nav" gap="xs" wrap aria-label={t('tournamentPage.pools')}>
      {tab('overview', t('tournamentPage.overview'))}
      {pools.map((pool) => tab(pool.index, pool.name, t('tournamentPage.poolNamed', { name: pool.name })))}
      {tab('finals', t('tournamentPage.finalsTab'))}
    </Row>
  )
}
