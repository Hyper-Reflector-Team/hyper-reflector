// TO build the replay appliance we can use the following commands
// cd ReplayAppliance/ReplayAppliance
// rm -rf build bin obj
// dotnet publish -c Debug -o build

import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open } from '@tauri-apps/plugin-dialog'
import { CircleStop, Eye, FolderOpen, Play, Radio, Server, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LabSection } from '../LabSection'
import { LabInput } from '../LabInput'
import { useSettingsStore } from '../../state/store'
import {
  REPLAY_INPUT_SIZE_PER_PLAYER,
  REPLAY_TEST_SESSION_ID,
  startMockReplayMatch,
} from '../../match'

type ApplianceStatus = {
  running: boolean
  pid: number | null
  working_dir: string | null
  data_dir: string | null
}

type ApplianceStarted = {
  pid: number
  working_dir: string
  data_dir: string
  command: string
}

type SessionRequestResult = {
  code: number
  message: string | null
  session_id: number
}

type ReplayFileInfo = {
  name: string
  path: string
  size_bytes: number
  modified_ms: number
}

const MAX_LOG_LINES = 200
const FILE_POLL_MS = 2000

// SessionPrimer.CreateTestSessionMonitor hardcodes the test session's metadata to sfiii3nr1
// (TotalInputSize 10, state file sfiii3nr1_fbneo.fs). Recording any other game through the
// test session still produces a file, but its header describes the wrong game.
const TEST_SESSION_ROM = 'sfiii3nr1'

function formatWhen(ms: number, language: string): string {
  if (!ms) return ''
  const seconds = Math.round((ms - Date.now()) / 1000)
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 7],
  ]
  const formatter = new Intl.RelativeTimeFormat(language, { numeric: 'auto' })
  let value = seconds
  for (const [unit, step] of units) {
    if (Math.abs(value) < step) return formatter.format(value, unit)
    value = Math.round(value / step)
  }
  return formatter.format(value, 'week')
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

type ReplayAppliancePanelProps = {
  gameName: string
}

export function ReplayAppliancePanel({ gameName }: ReplayAppliancePanelProps) {
  const { t, i18n } = useTranslation()

  const appliancePath = useSettingsStore(s => s.replayAppliancePath)
  const setAppliancePath = useSettingsStore(s => s.setReplayAppliancePath)
  const host = useSettingsStore(s => s.replayApplianceHost)
  const setHost = useSettingsStore(s => s.setReplayApplianceHost)
  const tcpPort = useSettingsStore(s => s.replayApplianceTcpPort)
  const setTcpPort = useSettingsStore(s => s.setReplayApplianceTcpPort)
  const udpPort = useSettingsStore(s => s.replayApplianceUdpPort)
  const setUdpPort = useSettingsStore(s => s.setReplayApplianceUdpPort)
  const useTestSession = useSettingsStore(s => s.replayUseTestSession)
  const setUseTestSession = useSettingsStore(s => s.setReplayUseTestSession)

  const [status, setStatus] = useState<ApplianceStatus>({
    running: false,
    pid: null,
    working_dir: null,
    data_dir: null,
  })
  const [log, setLog] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<number>(REPLAY_TEST_SESSION_ID)
  const [sessionNote, setSessionNote] = useState<string | null>(null)
  const [files, setFiles] = useState<ReplayFileInfo[]>([])
  // Resolved from the configured appliance path, so recordings stay listed whether or not the
  // appliance is currently running.
  const [dataDir, setDataDir] = useState<string | null>(null)
  const logRef = useRef<HTMLDivElement | null>(null)

  const applianceArgs = useCallback(() => {
    const args = ['replay-appliance', '--service-port', String(tcpPort), '--replay-port', String(udpPort)]
    if (useTestSession) {
      // drewCo.CLI models every option as a typed value rather than a bare flag, so the
      // boolean is passed explicitly. If the appliance reports a parse error for this
      // option, the log pane below will show it.
      args.push('--use-test-session', 'true')
    }
    return args
  }, [tcpPort, udpPort, useTestSession])

  const refreshStatus = useCallback(async () => {
    try {
      const next = await invoke<ApplianceStatus>('replay_appliance_status')
      setStatus(next)
    } catch {
      // Status is advisory; a failure here should not blank out the panel.
    }
  }, [])

  const refreshFiles = useCallback(async (dir: string | null) => {
    if (!dir) {
      setFiles([])
      return
    }
    try {
      setFiles(await invoke<ReplayFileInfo[]>('list_replay_files', { dir }))
    } catch {
      setFiles([])
    }
  }, [])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  useEffect(() => {
    const unlistenLog = listen<string>('replayApplianceLog', event => {
      setLog(prev => [...prev, event.payload].slice(-MAX_LOG_LINES))
    })
    const unlistenExit = listen<{ code: number | null }>('replayApplianceExited', event => {
      setLog(prev =>
        [...prev, t('labPage.replayApplianceExited', { code: event.payload?.code ?? '?' })].slice(
          -MAX_LOG_LINES
        )
      )
      void refreshStatus()
    })
    return () => {
      void unlistenLog.then(fn => fn())
      void unlistenExit.then(fn => fn())
    }
  }, [refreshStatus, t])

  // A running appliance reports its own data dir; otherwise derive it from the configured
  // appliance path so recordings stay listed between runs.
  useEffect(() => {
    if (status.data_dir) {
      setDataDir(status.data_dir)
      return
    }
    if (!appliancePath.trim().length) {
      setDataDir(null)
      return
    }
    let cancelled = false
    invoke<string>('resolve_replay_data_dir', { appliancePath })
      .then(dir => {
        if (!cancelled) setDataDir(dir)
      })
      .catch(() => {
        if (!cancelled) setDataDir(null)
      })
    return () => {
      cancelled = true
    }
  }, [appliancePath, status.data_dir])

  // Poll regardless of appliance state, so a recording shows itself growing live and older
  // recordings stay visible after it stops.
  useEffect(() => {
    if (!dataDir) {
      setFiles([])
      return
    }
    void refreshFiles(dataDir)
    const id = window.setInterval(() => void refreshFiles(dataDir), FILE_POLL_MS)
    return () => window.clearInterval(id)
  }, [dataDir, refreshFiles])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [log])

  const pickAppliance = async () => {
    try {
      const res = await open({
        multiple: false,
        directory: false,
        filters: [{ name: t('labPage.executableFilter'), extensions: ['exe', 'dll'] }],
      })
      if (typeof res === 'string') setAppliancePath(res)
    } catch (err) {
      setError(String(err))
    }
  }

  const handleStart = async () => {
    setBusy(true)
    setError(null)
    setLog([])
    try {
      const started = await invoke<ApplianceStarted>('start_replay_appliance', {
        appliancePath,
        args: applianceArgs(),
      })
      setLog([t('labPage.replayStartedCommand', { command: started.command })])
      setStatus({
        running: true,
        pid: started.pid,
        working_dir: started.working_dir,
        data_dir: started.data_dir,
      })
      if (useTestSession) setSessionId(REPLAY_TEST_SESSION_ID)
      await refreshFiles(started.data_dir)
    } catch (err) {
      setError(String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleStop = async () => {
    setBusy(true)
    try {
      await invoke('stop_replay_appliance')
      await refreshStatus()
    } catch (err) {
      setError(String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleRequestSession = async () => {
    setBusy(true)
    setError(null)
    setSessionNote(null)
    try {
      const result = await invoke<SessionRequestResult>('replay_request_session', {
        host,
        port: tcpPort,
        gameName,
        gameVersion: '0.5a',
        playerNames: ['Replay P1', 'Replay P2'],
        totalInputSize: REPLAY_INPUT_SIZE_PER_PLAYER * 2,
      })
      if (result.code !== 0) {
        setError(t('labPage.replaySessionRejected', { code: result.code, message: result.message ?? '' }))
        return
      }
      setSessionId(result.session_id)
      setSessionNote(t('labPage.replaySessionGranted', { id: result.session_id }))
    } catch (err) {
      setError(String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleRunMatch = async () => {
    setBusy(true)
    setError(null)
    try {
      await startMockReplayMatch({ gameName, host, udpPort, sessionId })
    } catch (err) {
      setError(String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleWatch = async (replayPath: string) => {
    const { emulatorPath } = useSettingsStore.getState()
    if (!emulatorPath || !emulatorPath.trim().length) {
      setError(t('labPage.noEmulatorPath'))
      return
    }
    setError(null)
    try {
      // The test session always records as sfiii3nr1 regardless of the Lab selection, so play
      // back with the ROM that actually matches the file's start state.
      const rom = useTestSession ? TEST_SESSION_ROM : gameName
      await invoke('watch_replay', { exePath: emulatorPath, rom, replayPath })
    } catch (err) {
      setError(String(err))
    }
  }

  const handleDelete = async (replayPath: string) => {
    setError(null)
    try {
      await invoke('delete_replay_file', { path: replayPath })
      await refreshFiles(dataDir)
    } catch (err) {
      setError(String(err))
    }
  }

  const buttonStyle = { background: 'var(--v2-accent)', color: 'var(--v2-accent-fg)' }
  const buttonCls =
    'flex items-center gap-2 px-3 py-2 rounded font-medium text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed'

  return (
    <LabSection
      title={t('labPage.replayAppliance')}
      icon={Server}
      bodyClassName="px-4 py-4 space-y-4"
      headerAccessory={
        <span
          className="text-xs font-mono"
          style={{ color: status.running ? 'var(--v2-accent)' : 'var(--v2-muted)' }}
        >
          {status.running
            ? t('labPage.replayRunningPid', { pid: status.pid ?? '?' })
            : t('labPage.replayStopped')}
        </span>
      }
    >
      <div className="space-y-2">
        <p className="text-xs font-mono break-all" style={{ color: 'var(--v2-muted)' }}>
          {appliancePath || t('labPage.replayNoAppliancePath')}
        </p>
        <button
          onClick={pickAppliance}
          className="flex items-center gap-1.5 text-xs transition-colors"
          style={{ color: 'var(--v2-muted)' }}
          onMouseEnter={e => (e.currentTarget.style.color = 'var(--v2-text)')}
          onMouseLeave={e => (e.currentTarget.style.color = 'var(--v2-muted)')}
        >
          <FolderOpen size={13} />
          {t('labPage.replayBrowseForAppliance')}
        </button>
      </div>

      <div className="flex gap-3">
        <LabInput label={t('labPage.replayHost')} value={host} onChange={setHost} />
        <LabInput
          label={t('labPage.replayTcpPort')}
          type="number"
          value={tcpPort}
          width="7rem"
          onChange={value => setTcpPort(Number.parseInt(value, 10) || 0)}
        />
        <LabInput
          label={t('labPage.replayUdpPort')}
          type="number"
          value={udpPort}
          width="7rem"
          onChange={value => setUdpPort(Number.parseInt(value, 10) || 0)}
        />
      </div>

      <label className="flex items-center gap-2 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={useTestSession}
          onChange={e => setUseTestSession(e.target.checked)}
          className="rounded"
        />
        <span className="text-xs" style={{ color: 'var(--v2-muted)' }}>
          {t('labPage.replayUseTestSession', { id: REPLAY_TEST_SESSION_ID })}
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={status.running ? handleStop : handleStart}
          disabled={busy || (!status.running && !appliancePath)}
          className={buttonCls}
          style={buttonStyle}
        >
          {status.running ? <CircleStop size={13} /> : <Play size={13} />}
          {status.running ? t('labPage.replayStopAppliance') : t('labPage.replayStartAppliance')}
        </button>
        {/* <button
          onClick={handleRequestSession}
          disabled={busy}
          className={buttonCls}
          style={{ background: 'var(--v2-hover)', color: 'var(--v2-text)' }}
        >
          <Radio size={13} />
          {t('labPage.replayRequestSession')}
        </button> */}
        <button
          onClick={handleRunMatch}
          disabled={busy}
          className={buttonCls}
          style={buttonStyle}
        >
          <Play size={13} />
          {t('labPage.replayRunMatch')}
        </button>
      </div>

      <p className="text-xs" style={{ color: 'var(--v2-muted)' }}>
        {t('labPage.replaySessionInUse', { id: sessionId })}
      </p>
      {useTestSession && gameName !== TEST_SESSION_ROM && (
        <p className="text-amber-400 text-xs">
          {t('labPage.replayTestSessionRomMismatch', { rom: TEST_SESSION_ROM, game: gameName })}
        </p>
      )}
      {sessionNote && <p className="text-green-400 text-xs">{sessionNote}</p>}
      {error && <p className="text-red-400 text-xs break-all">{error}</p>}

      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--v2-muted)' }}>
          {t('labPage.replayFiles')}
        </span>
        {dataDir && (
          <p className="text-xs font-mono break-all" style={{ color: 'var(--v2-muted)' }}>
            {dataDir}
          </p>
        )}
        {files.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--v2-muted)' }}>
            {t('labPage.replayNoFiles')}
          </p>
        ) : (
          <ul className="space-y-1">
            {files.map(file => (
              <li key={file.path} className="flex items-center justify-between gap-3 text-xs font-mono">
                <span className="truncate" style={{ color: 'var(--v2-text)' }}>
                  {file.name}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <span style={{ color: 'var(--v2-muted)' }}>
                    {formatBytes(file.size_bytes)} · {formatWhen(file.modified_ms, i18n.language)}
                  </span>
                  <button
                    onClick={() => void handleWatch(file.path)}
                    className="flex items-center gap-1 transition-colors"
                    style={{ color: 'var(--v2-muted)' }}
                    onMouseEnter={e => (e.currentTarget.style.color = 'var(--v2-text)')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'var(--v2-muted)')}
                  >
                    <Eye size={12} />
                    {t('labPage.replayWatch')}
                  </button>
                  <button
                    onClick={() => void handleDelete(file.path)}
                    className="flex items-center gap-1 transition-colors text-red-400 hover:text-red-300"
                  >
                    <Trash2 size={12} />
                    {t('labPage.replayDelete')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {log.length > 0 && (
        <div
          ref={logRef}
          className="rounded border p-2 max-h-48 overflow-y-auto space-y-0.5"
          style={{ borderColor: 'var(--v2-border)', background: 'var(--v2-hover)' }}
        >
          {log.map((line, index) => (
            <p key={index} className="text-xs font-mono break-all" style={{ color: 'var(--v2-muted)' }}>
              {line}
            </p>
          ))}
        </div>
      )}
    </LabSection>
  )
}
