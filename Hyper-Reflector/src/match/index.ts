import { invoke } from '@tauri-apps/api/core'
// @ts-ignore
import keys from '../private/keys'
import { useSettingsStore, useUserStore } from '../state/store'
import { ensureDefaultEmulatorPath, resolveMatchLuaPath } from '../utils/pathSettings'
import { DEFAULT_GAME_ROM, GAMES } from '../games'
import type { MatchRecording } from './matchStart'
import type { RelayPorts } from './relayTest'

type ProxyMatchArgs = {
    player: { uid: string; name: string }
    matchId: string
    ticket: string
    playerSlot: 0 | 1
    opponentUid: string
    serverHost?: string
    serverPort?: number
    gameName?: string | null
    replay?: MatchRecording
    /** Where the opponent is at Cloudflare. Without it, both connect directly and see each other's address. */
    relayPeer?: string
}

type MockMatchArgs = {
    matchId?: string
    opponentName?: string
    gameName?: string | null
    playerSlot: 0 | 1
    playerName?: string
    replay?: MatchRecording
    /** Plays through Cloudflare instead of letting the two emulators reach each other. */
    relayPorts?: RelayPorts
}

type ReplayApplianceInfo = {
    host: string
    udpPort: number
    sessionId: number
}

// Mirrors GGPOConsts.TEST_SESSION_ID in the appliance. Running it with --use-test-session
// keeps this id permanently registered, which is the only way to get a working session id
// today -- its TCP front door rejects live requests (see replay.rs for the details).
export const REPLAY_TEST_SESSION_ID = 12345

// Bytes of input per player (Program.cs INPUT_SIZE). The appliance divides TotalInputSize by
// the player count to work out where each player's bytes land in the merged frame, so this
// has to agree with what the emulator actually sends.
export const REPLAY_INPUT_SIZE_PER_PLAYER = 5

// The appliance shares the match server's address. The emulator only takes a numeric one.
function replayTarget(replay?: MatchRecording | null, serverHost: string = keys.COTURN_IP): ReplayApplianceInfo | undefined {
    const host = serverHost === 'localhost' ? '127.0.0.1' : serverHost
    if (!replay || !/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return undefined
    return { host, udpPort: replay.port, sessionId: replay.sessionId }
}

type SpectateRelayInfo = {
    relayHost: string
    relayUdpPort: number
    relayTcpPort: number
    matchId: string
}

export function isMockUserId(uid?: string | null): boolean {
    if (!uid) return false
    return uid.startsWith('mock-')
}

// Lab test matches run the same tracking script as real ones, so their stats must not be uploaded.
let labTestMatchActive = false

export function isLabTestMatchActive(): boolean {
    return labTestMatchActive
}

export async function startProxyMatch({
    player,
    matchId,
    ticket,
    playerSlot,
    opponentUid,
    serverHost,
    serverPort,
    gameName,
    replay,
    relayPeer,
}: ProxyMatchArgs): Promise<void> {
    labTestMatchActive = false
    if (!useSettingsStore.getState().emulatorPath?.trim()) await ensureDefaultEmulatorPath()
    const { emulatorPath, ggpoDelay, trainingPath, labMusicMuted } = useSettingsStore.getState()
    if (!emulatorPath?.trim()) throw new Error('emulator path not set')

    const resolvedServerHost = serverHost || keys.COTURN_IP
    const parsedServerPort = Number(serverPort ?? keys.PUNCH_PORT ?? 33334)
    const romName = typeof gameName === 'string' && gameName.trim().length ? gameName.trim() : DEFAULT_GAME_ROM
    // The game can be chosen by the opponent, so never pass on one we don't know.
    if (!GAMES.some((game) => game.rom === romName)) throw new Error(`unknown game ${romName}`)
    const playerIndex = (playerSlot + 1) as 1 | 2
    const delayValue = Number.parseInt(ggpoDelay || '0', 10) || 0

    const matchLuaPath = romName === DEFAULT_GAME_ROM
        ? ((await resolveMatchLuaPath(emulatorPath)) || trainingPath)
        : undefined

    const emulatorArgs = buildEmulatorArgs({
        emulatorPath,
        playerIndex,
        localPort: 7000,
        remotePort: 7001,
        playerName: player.name,
        delay: delayValue,
        luaPath: matchLuaPath,
        rom: romName,
        replay: replayTarget(replay, resolvedServerHost),
    })

    if (matchLuaPath) {
        await invoke('write_hyper_settings_cmd', {
            luaPath: matchLuaPath,
            musicVolume: labMusicMuted ? 0 : 127,
        }).catch(() => {})
    }

    await invoke('stop_proxy').catch(() => {})
    await invoke(relayPeer ? 'start_relayed_match' : 'start_proxy', {
        peer: relayPeer,
        args: {
            match_id: matchId,
            ticket,
            my_uid: player.uid,
            peer_uid: opponentUid,
            server_host: resolvedServerHost,
            server_port: parsedServerPort,
            emulator_path: emulatorPath,
            emulator_game_port: 7000,
            emulator_listen_port: 7001,
            emulator_args: emulatorArgs,
            player: playerIndex,
            delay: delayValue,
            user_name: player.name,
            game_name: romName,
            net_delay: 'off',
        },
    })
}

export async function startMockMatch({
    matchId,
    playerName: givenName,
    opponentName,
    gameName,
    playerSlot,
    replay: recording,
    relayPorts = [7001, 7000],
}: MockMatchArgs): Promise<void> {
    labTestMatchActive = false
    if (!useSettingsStore.getState().emulatorPath?.trim()) await ensureDefaultEmulatorPath()
    const { emulatorPath, ggpoDelay, trainingPath, labMusicMuted } = useSettingsStore.getState()
    const { globalUser } = useUserStore.getState()

    if (!emulatorPath?.trim()) throw new Error('emulator path not set')

    const replay = replayTarget(recording)
    const playerName = givenName || globalUser?.userName || globalUser?.userEmail || 'Player 1'
    const opponentDisplayName = opponentName || 'Mock Opponent'
    const romName = typeof gameName === 'string' && gameName.trim().length ? gameName.trim() : DEFAULT_GAME_ROM
    const delay = Number.parseInt(ggpoDelay || '0', 10) || 0

    const ports = relayPorts.map((remote, index) => ({ local: 7000 + index, remote }))
    const primaryPorts = ports[playerSlot]
    const opponentPorts = ports[1 - playerSlot]

    const matchLuaPath = romName === DEFAULT_GAME_ROM
        ? ((await resolveMatchLuaPath(emulatorPath)) || trainingPath)
        : undefined

    const playerArgs = buildEmulatorArgs({
        emulatorPath,
        playerIndex: (playerSlot === 0 ? 1 : 2) as 1 | 2,
        localPort: primaryPorts.local,
        remotePort: primaryPorts.remote,
        playerName,
        delay,
        luaPath: matchLuaPath,
        rom: romName,
        replay,
    })

    // TODO: temp — opponent runs without Lua to test for desyncs
    const opponentArgs = buildEmulatorArgs({
        emulatorPath,
        playerIndex: (playerSlot === 0 ? 2 : 1) as 1 | 2,
        localPort: opponentPorts.local,
        remotePort: opponentPorts.remote,
        playerName: opponentDisplayName,
        delay,
        luaPath: undefined,
        rom: romName,
        replay,
    })

    const musicVolume = labMusicMuted ? 0 : 127
    await invoke('kill_mock_emulators').catch(() => {})
    await Promise.all([
        invoke('launch_emulator', { exePath: emulatorPath, args: playerArgs, matchId, musicVolume }),
        invoke('launch_emulator', { exePath: emulatorPath, args: opponentArgs, matchId, musicVolume }),
    ])
}

type MockSpectateMatchArgs = {
    gameName?: string | null
}

// Dev/test tool: spins up a complete spectating pipeline with no real opponent or backend
// matchmaking involved — two local bot processes play each other (mirrors startMockMatch
// above), the playerSlot-0 one publishes to the spectate relay, and two more local processes
// watch it (four emulator instances total). Requires the relay to actually be running
// (`npm run spectate-relay` in the backend repo) and reachable at keys.SPECTATE_RELAY_HOST —
// this only launches emulator processes, it doesn't start or check the relay itself.
export async function startMockSpectateMatch({ gameName }: MockSpectateMatchArgs = {}): Promise<void> {
    const { emulatorPath, ggpoDelay, trainingPath, labMusicMuted } = useSettingsStore.getState()
    const { globalUser } = useUserStore.getState()

    if (!emulatorPath || !emulatorPath.trim().length) {
        console.error('[v2] startMockSpectateMatch: emulator path not set')
        return
    }

    const romName = typeof gameName === 'string' && gameName.trim().length ? gameName.trim() : DEFAULT_GAME_ROM
    const delay = Number.parseInt(ggpoDelay || '0', 10) || 0
    const matchId = `mock-spectate-${Date.now()}`
    labTestMatchActive = true
    const relay: SpectateRelayInfo = {
        relayHost: keys.SPECTATE_RELAY_HOST || keys.COTURN_IP,
        relayUdpPort: Number(keys.SPECTATE_RELAY_UDP_PORT ?? 33335),
        relayTcpPort: Number(keys.SPECTATE_RELAY_TCP_PORT ?? 33336),
        matchId,
    }

    const matchLuaPath = romName === DEFAULT_GAME_ROM
        ? ((await resolveMatchLuaPath(emulatorPath)) || trainingPath)
        : undefined

    // Host (playerSlot 0) publishes the match; the opponent just plays normally.
    const hostArgs = buildEmulatorArgs({
        emulatorPath,
        playerIndex: 1,
        localPort: 7000,
        remotePort: 7001,
        playerName: 'Mock Host',
        delay,
        luaPath: matchLuaPath,
        rom: romName,
        spectate: { ...relay, uid: 'mock-spectate-host' },
    })
    const opponentArgs = buildEmulatorArgs({
        emulatorPath,
        playerIndex: 2,
        localPort: 7001,
        remotePort: 7000,
        playerName: 'Mock Opponent',
        delay,
        luaPath: undefined,
        rom: romName,
    })
    // Viewer 1 uses your real account name for spectator-only chat, since that's the instance
    // you'd actually type chat from while testing; viewer 2 keeps a distinct placeholder so
    // multi-spectator chat still has two visibly different identities to test with.
    const realUserName = globalUser?.userName || globalUser?.userEmail || 'Mock Viewer 1'
    const watcherArgs = [1].map(n => buildSpectateWatchArgs({
        emulatorPath,
        rom: romName,
        uid: `mock-spectate-viewer-${n}`,
        userName: n === 1 ? realUserName : `Mock Viewer ${n}`,
        relay,
        player1Name: 'Mock Host',
        player2Name: 'Mock Opponent',
    }))

    const musicVolume = labMusicMuted ? 0 : 127
    await invoke('kill_mock_emulators').catch(() => {})
    await Promise.all([
        invoke('launch_emulator', { exePath: emulatorPath, args: hostArgs, matchId, musicVolume }),
        invoke('launch_emulator', { exePath: emulatorPath, args: opponentArgs, matchId, musicVolume }),
    ])

    // Small delay so the host/opponent are actually up and publishing before the spectators try
    // to connect. Not load-bearing for correctness — InitSpectatorConnection (fbn_spectate.cpp)
    // retries the whole handshake against the relay for up to SPECTATE_CONNECT_RETRY_BUDGET_MS
    // (20s) on its own regardless of this delay — just avoids a guaranteed-failed first attempt.
    await new Promise(resolve => setTimeout(resolve, 1500))

    await Promise.all(watcherArgs.map((args, i) => invoke('launch_emulator', {
        exePath: emulatorPath,
        args,
        matchId: `${matchId}-viewer-${i + 1}`,
        musicVolume,
    })))
}

type MockReplayMatchArgs = {
    gameName?: string | null
    host: string
    udpPort: number
    sessionId: number
}

// Dev/test tool: launches two local bot emulators that play each other and both report their
// inputs to a running ReplayAppliance, which merges them into a single <sessionId>.replay
// file. Mirrors startMockSpectateMatch above -- no opponent, backend, or matchmaking needed.
// Requires the appliance to already be listening on host:udpPort with sessionId registered
// (start it from the Lab page, or run it yourself with --use-test-session). This only spawns
// emulators; it neither starts nor health-checks the appliance.
export async function startMockReplayMatch({
    gameName,
    host,
    udpPort,
    sessionId,
}: MockReplayMatchArgs): Promise<void> {
    if (!useSettingsStore.getState().emulatorPath?.trim()) await ensureDefaultEmulatorPath()
    const { emulatorPath, ggpoDelay, trainingPath, labMusicMuted } = useSettingsStore.getState()

    if (!emulatorPath?.trim()) throw new Error('emulator path not set')

    const romName = typeof gameName === 'string' && gameName.trim().length ? gameName.trim() : DEFAULT_GAME_ROM
    const delay = Number.parseInt(ggpoDelay || '0', 10) || 0
    const matchId = `mock-replay-${Date.now()}`
    labTestMatchActive = true
    const replay: ReplayApplianceInfo = { host, udpPort, sessionId }

    const matchLuaPath = romName === DEFAULT_GAME_ROM
        ? ((await resolveMatchLuaPath(emulatorPath)) || trainingPath)
        : undefined

    const playerArgs = buildEmulatorArgs({
        emulatorPath,
        playerIndex: 1,
        localPort: 7000,
        remotePort: 7001,
        playerName: 'Replay P1',
        delay,
        luaPath: matchLuaPath,
        rom: romName,
        replay,
    })

    const opponentArgs = buildEmulatorArgs({
        emulatorPath,
        playerIndex: 2,
        localPort: 7001,
        remotePort: 7000,
        playerName: 'Replay P2',
        delay,
        luaPath: undefined,
        rom: romName,
        replay,
    })

    const musicVolume = labMusicMuted ? 0 : 127
    await invoke('kill_mock_emulators').catch(() => {})
    await Promise.all([
        invoke('launch_emulator', { exePath: emulatorPath, args: playerArgs, matchId, musicVolume }),
        invoke('launch_emulator', { exePath: emulatorPath, args: opponentArgs, matchId, musicVolume }),
    ])
}

type SpectateWatchArgsOptions = {
    emulatorPath: string
    rom: string
    uid: string
    userName?: string
    relay: SpectateRelayInfo
    // Who the spectator is watching, for the overlay's "who's playing" text at the top of the
    // screen (see InitSpectatorConnection in fbn_spectate.cpp) -- the spectate-relay itself never
    // carries match metadata, only opaque confirmed-input bytes, so these have to be passed in
    // directly rather than discovered from the relay connection.
    player1Name?: string
    player2Name?: string
}

function buildSpectateWatchArgs({ emulatorPath, rom, uid, userName, relay, player1Name, player2Name }: SpectateWatchArgsOptions): string[] {
    const normalizedPath = emulatorPath.toLowerCase()
    if (!normalizedPath.endsWith('fs-fbneo.exe') && !normalizedPath.endsWith('fs-fbneo')) {
        console.warn('[v2] Spectating is only supported by hyper-reflector-fs-fbneo; the configured emulator path does not look like it.')
    }
    const args = [
        '--rom', rom,
        'spectate',
        '--relay-host', relay.relayHost,
        '--relay-udp-port', String(relay.relayUdpPort),
        '--relay-tcp-port', String(relay.relayTcpPort),
        '--match-id', relay.matchId,
        '--uid', uid,
        '-n', userName || uid,
    ]
    if (player1Name) args.push('--p1-name', player1Name)
    if (player2Name) args.push('--p2-name', player2Name)
    return args
}

type BuildArgsOptions = {
    emulatorPath: string
    playerIndex: 1 | 2
    localPort: number
    remotePort: number
    playerName: string
    delay: number
    luaPath?: string
    rom: string
    // Publishes this match to the spectate relay. Only meaningful (and only wired up here)
    // when playerIndex === 1 — see fbn_spectate.cpp: the relay's publisher is always
    // playerSlot 0. Ignored entirely for emulator paths other than fs-fbneo, since spectating
    // is a hyper-reflector-fs-fbneo-only feature.
    spectate?: SpectateRelayInfo & { uid: string }
    // Records this match to a ReplayAppliance. Unlike spectate, this is applied to BOTH
    // players: the appliance only writes a frame once every player has submitted it
    // (GameRecorder.MergeInputs), so a one-sided hookup records nothing at all.
    replay?: ReplayApplianceInfo
}

function buildEmulatorArgs({
    emulatorPath,
    playerIndex,
    localPort,
    remotePort,
    playerName,
    delay,
    luaPath,
    rom,
    spectate,
    replay,
}: BuildArgsOptions): string[] {
    const normalizedPath = emulatorPath.toLowerCase()
    const args: string[] = []

    if (normalizedPath.endsWith('fs-fbneo.exe') || normalizedPath.endsWith('fs-fbneo')) {
        args.push('--rom', rom)
        if(rom ==='sfiii3nr1'){
            if (luaPath && luaPath.trim().length) {
                args.push('--lua', luaPath)
            }
        }
        args.push(
            'direct',
            '--player', String(playerIndex),
            '-n', playerName,
            '-l', `127.0.0.1:${localPort}`,
            '-r', `127.0.0.1:${remotePort}`,
            '-d', String(delay),
            '--net-delay', String("off")
        )
        if (replay) {
            args.push('-s', replay.host + ':' + String(replay.udpPort), '-i', String(replay.sessionId))
        }
        if (spectate && playerIndex === 1) {
            args.push(
                '--spectate',
                '--relay-host', spectate.relayHost,
                '--relay-udp-port', String(spectate.relayUdpPort),
                '--relay-tcp-port', String(spectate.relayTcpPort),
                '--match-id', spectate.matchId,
                '--uid', spectate.uid,
            )
        }
        return args
    }

    if (normalizedPath.endsWith('fcadefbneo.exe') || normalizedPath.endsWith('fcadefbneo')) {
        const connection = `quark:direct,${rom},${localPort},127.0.0.1,${remotePort},${playerIndex},${delay},0`
        args.push(connection)
        args.push('--net-delay', "off")
        if (luaPath && luaPath.trim().length) {
            args.push('--lua', luaPath)
        }
        return args
    }

    if (luaPath && luaPath.trim().length) {
        args.push('--lua', luaPath)
    }
    args.push(
        '--rom', rom,
        '--player', String(playerIndex),
        '-n', playerName,
        '-l', `127.0.0.1:${localPort}`,
        '-r', `127.0.0.1:${remotePort}`,
        '-d', String(delay),
        '--net-delay', String("off")
    )

    return args
}
