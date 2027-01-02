import { useEffect, useState } from 'react'
import { onBracketView, sendBracketReport, type BracketWindowView } from '../../tournaments/bracketWindow'
import { UiProvider } from '../../ui'
import { BracketScreen } from './BracketScreen'

/** The page inside the app's separate bracket window. */
export function BracketWindow() {
  const [state, setState] = useState<BracketWindowView | null>(null)
  useEffect(() => {
    const stop = onBracketView(setState)
    void sendBracketReport({ type: 'ready' })
    return stop
  }, [])
  return (
    <UiProvider>
      <BracketScreen state={state} onAct={(action) => void sendBracketReport({ type: 'act', action })} />
    </UiProvider>
  )
}
