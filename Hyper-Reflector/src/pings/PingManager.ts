import type { V2User } from '../types'
import { isMockUserId } from '../match'

const MAX_PARALLEL = 5
const REMEASURE_MS = 10 * 60_000
const RETRY_MS = 30_000
/** Both players share one measurement, so one of the two gets this long to start it. */
const HEAD_START_MS = 20_000
/** Lets a newcomer's app allow us first. */
const SETTLE_MS = 2_000
/** After this many failures in a row, a player is tried as rarely as one who was measured. */
const MAX_FAILURES = 2
const TICK_MS = 1_000

type Listener = {
  onMeasured: (uid: string, ping: number) => void
  onMeasuringChanged: (uids: ReadonlySet<string>) => void
  onUnreachableChanged: (uids: ReadonlySet<string>) => void
}

/** Decides who to measure and when. `measure` resolves to null when the player didn't answer. */
export class PingManager {
  private myUid = ''
  private isPaused = false
  private players = new Map<string, V2User>()
  private nextAttempt = new Map<string, number>()
  private failures = new Map<string, number>()
  private measured = new Set<string>()
  private measuring = new Set<string>()
  private timer?: ReturnType<typeof setInterval>

  constructor(private measure: (player: V2User) => Promise<number | null>, private listener: Listener) {}

  start() {
    this.timer ??= setInterval(() => this.tick(), TICK_MS)
  }

  stop() {
    clearInterval(this.timer)
    this.timer = undefined
  }

  setPaused(isPaused: boolean) {
    this.isPaused = isPaused
  }

  setPlayers(players: V2User[], myUid: string) {
    this.myUid = myUid
    this.players = new Map(players.filter(({ uid }) => uid !== myUid).map((player) => [player.uid, player]))
    for (const player of this.players.values()) {
      if (this.nextAttempt.has(player.uid) || !this.canMeasure(player)) continue
      this.nextAttempt.set(player.uid, Date.now() + (this.isOurTurn(player.uid) ? SETTLE_MS : HEAD_START_MS))
    }
    // Someone who comes back is measured again right away.
    for (const uid of this.nextAttempt.keys()) {
      if (this.players.has(uid) || this.measuring.has(uid)) continue
      this.nextAttempt.delete(uid)
      this.setFailures(uid, 0)
    }
  }

  measureNow(uid: string) {
    const player = this.players.get(uid)
    if (player && !this.isPaused && this.canMeasure(player)) void this.run(player)
  }

  /** The other player measured it for both of us. */
  takeShared(uid: string, ping: number) {
    this.setMeasured(uid, ping)
  }

  private isOurTurn(uid: string) {
    return this.myUid < uid || isMockUserId(uid)
  }

  private canMeasure({ uid, pingRelay }: V2User) {
    return !!pingRelay || isMockUserId(uid)
  }

  private tick() {
    if (this.isPaused) return
    const now = Date.now()
    const due = [...this.players.values()].filter((player) =>
      this.canMeasure(player) && !player.currentMatchId && now >= (this.nextAttempt.get(player.uid) ?? Infinity) && !this.measuring.has(player.uid)
    )
    const rank = ({ uid, isAfk }: V2User) => (this.measured.has(uid) ? 2 : 0) + (isAfk ? 1 : 0)
    due.sort((a, b) => rank(a) - rank(b))
    due.slice(0, Math.max(0, MAX_PARALLEL - this.measuring.size)).forEach((player) => void this.run(player))
  }

  private async run(player: V2User) {
    const { uid } = player
    if (this.measuring.has(uid)) return
    this.setMeasuring(uid, true)
    let ping: number | null = null
    try {
      ping = await this.measure(player)
    } catch (err) {
      console.warn('[ping] Could not measure:', err)
    }
    this.setMeasuring(uid, false)
    if (ping !== null) return this.setMeasured(uid, ping)
    const failures = (this.failures.get(uid) ?? 0) + 1
    this.nextAttempt.set(uid, Date.now() + (failures < MAX_FAILURES ? RETRY_MS : REMEASURE_MS))
    this.setFailures(uid, failures)
  }

  private setMeasured(uid: string, ping: number) {
    this.nextAttempt.set(uid, Date.now() + REMEASURE_MS + (this.isOurTurn(uid) ? 0 : HEAD_START_MS))
    this.measured.add(uid)
    this.setFailures(uid, 0)
    this.listener.onMeasured(uid, ping)
  }

  private setMeasuring(uid: string, isMeasuring: boolean) {
    if (isMeasuring) this.measuring.add(uid)
    else this.measuring.delete(uid)
    this.listener.onMeasuringChanged(new Set(this.measuring))
  }

  private setFailures(uid: string, count: number) {
    if ((this.failures.get(uid) ?? 0) === count) return
    if (count) this.failures.set(uid, count)
    else this.failures.delete(uid)
    this.listener.onUnreachableChanged(new Set([...this.failures].filter(([, n]) => n >= MAX_FAILURES).map(([id]) => id)))
  }
}
