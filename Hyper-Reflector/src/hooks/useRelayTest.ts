import { useCallback, useEffect, useRef } from 'react'
import { onMatchEnd } from '../match/matchStart'
import { describeRelayTestEnd, onRelayTestEnd, startRelayTest, stopRelayTest, type RelayPorts } from '../match/relayTest'

/** Runs the relay for a mock match, and reports in the chat what it used once the match is over. */
export function useRelayTest(report: (text: string) => void) {
  const matchIdRef = useRef<string | null>(null)

  const stop = useCallback(() => {
    if (!matchIdRef.current) return
    matchIdRef.current = null
    void stopRelayTest()
  }, [])

  useEffect(() => onMatchEnd((matchId) => {
    if (!matchId || matchId === matchIdRef.current) stop()
  }), [stop])

  useEffect(() => onRelayTestEnd((end) => {
    if (end.matchId === matchIdRef.current) matchIdRef.current = null
    report(describeRelayTestEnd(end))
  }), [report])

  const start = useCallback(async (matchId: string): Promise<RelayPorts> => {
    const { remotePorts, serverPort, ms } = await startRelayTest(matchId)
    matchIdRef.current = matchId
    report(`Connected through Cloudflare on port ${serverPort}, ${Math.round(ms)} ms there and back.`)
    return remotePorts
  }, [report])

  return { start, stop }
}
