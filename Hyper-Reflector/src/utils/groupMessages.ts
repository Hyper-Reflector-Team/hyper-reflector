import type { V2Message } from '../types'

const MAX_GAP_MS = 5 * 60_000

/** Puts messages that one person sent in a row together, so their name is only needed once. */
export function groupMessages(messages: V2Message[]): V2Message[][] {
  const groups: V2Message[][] = []
  for (const message of messages) {
    const group = groups[groups.length - 1]
    const last = group?.[group.length - 1]
    const continues =
      last?.role === 'user' && message.role === 'user' &&
      !!message.senderUid && message.senderUid === last.senderUid &&
      message.userName === last.userName &&
      message.timeStamp - last.timeStamp < MAX_GAP_MS
    if (continues) group.push(message)
    else groups.push([message])
  }
  return groups
}
