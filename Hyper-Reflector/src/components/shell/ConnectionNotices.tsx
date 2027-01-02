import { useTranslation } from 'react-i18next'
import type { ConnectionProblem } from '../../hooks/useConnectionProblem'
import type { RelayProblem } from '../../hooks/usePingRelay'
import { Button, Notice } from '../../ui'

type ConnectionNoticesProps = {
  connection: ConnectionProblem | null
  relay: RelayProblem | null
  onRetry: () => void
}

/** Says what is down and what still works. Without the server, nothing is known about Cloudflare. */
export function ConnectionNotices({ connection, relay, onRetry }: ConnectionNoticesProps) {
  const { t } = useTranslation()
  if (connection) {
    const canRetry = connection === 'server' || connection === 'internet'
    return (
      <Notice
        tone="bad"
        action={canRetry && <Button type="button" size="sm" onClick={onRetry}>{t('notices.tryNow')}</Button>}
      >
        {t(`notices.${connection}`)}
      </Notice>
    )
  }
  return relay && <Notice tone="warn">{t(`notices.${relay}`)}</Notice>
}
