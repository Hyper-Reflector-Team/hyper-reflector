import { Check, X } from 'lucide-react'
import { Button, Row } from '../../ui'

type ChallengeReplyProps = {
  acceptLabel: string
  declineLabel: string
  onAccept: () => void
  onDecline: () => void
}

export function ChallengeReply({ acceptLabel, declineLabel, onAccept, onDecline }: ChallengeReplyProps) {
  return (
    <Row>
      <Button type="button" size="sm" variant="primary" onClick={onAccept}>
        <Check size={13} /> {acceptLabel}
      </Button>
      <Button type="button" size="sm" onClick={onDecline}>
        <X size={13} /> {declineLabel}
      </Button>
    </Row>
  )
}
