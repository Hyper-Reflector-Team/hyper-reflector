// TO build the replay appliance we can use the following commands
// cd ReplayAppliance/ReplayAppliance
// rm -rf build bin obj
// dotnet publish -c Debug -o build

import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open } from '@tauri-apps/plugin-dialog'
import { CircleStop, Eye, Play, Radio, Server, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Button, Checkbox, ErrorText, Field, Grid, Input, Row, Section, Stack, Text } from '../../ui'
import { PathPicker } from '../PathPicker'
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

const LogBox = styled(Stack)`
  max-height: 192px;
  background: ${({ theme }) => theme.colors.raised};
  border-radius: ${({ theme }) => theme.radius.md};
`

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

  return (
    <Section
      title={t('labPage.replayAppliance')}
      icon={Server}
      accessory={
        <Text size="sm" tone={status.running ? 'good' : 'muted'}>
          {status.running
            ? t('labPage.replayRunningPid', { pid: status.pid ?? '?' })
            : t('labPage.replayStopped')}
        </Text>
      }
    >
      <PathPicker
        path={appliancePath || t('labPage.replayNoAppliancePath')}
        browseLabel={t('labPage.replayBrowseForAppliance')}
        onBrowse={() => void pickAppliance()}
      />

      <Grid columns="1fr 7rem 7rem">
        <Field label={t('labPage.replayHost')}>
          <Input value={host} onChange={e => setHost(e.target.value)} />
        </Field>
        <Field label={t('labPage.replayTcpPort')}>
          <Input
            type="number"
            value={tcpPort}
            onChange={e => setTcpPort(Number.parseInt(e.target.value, 10) || 0)}
          />
        </Field>
        <Field label={t('labPage.replayUdpPort')}>
          <Input
            type="number"
            value={udpPort}
            onChange={e => setUdpPort(Number.parseInt(e.target.value, 10) || 0)}
          />
        </Field>
      </Grid>

      <Checkbox
        label={t('labPage.replayUseTestSession', { id: REPLAY_TEST_SESSION_ID })}
        checked={useTestSession}
        onChange={setUseTestSession}
      />

      <Row wrap>
        <Button
          type="button"
          variant="primary"
          disabled={busy || (!status.running && !appliancePath)}
          onClick={() => void (status.running ? handleStop() : handleStart())}
        >
          {status.running ? <CircleStop size={13} /> : <Play size={13} />}
          {status.running ? t('labPage.replayStopAppliance') : t('labPage.replayStartAppliance')}
        </Button>
        {/* <Button type="button" disabled={busy} onClick={() => void handleRequestSession()}>
          <Radio size={13} />
          {t('labPage.replayRequestSession')}
        </Button> */}
        <Button type="button" variant="primary" disabled={busy} onClick={() => void handleRunMatch()}>
          <Play size={13} />
          {t('labPage.replayRunMatch')}
        </Button>
      </Row>

      <Text as="p" size="sm" tone="muted">{t('labPage.replaySessionInUse', { id: sessionId })}</Text>
      {useTestSession && gameName !== TEST_SESSION_ROM && (
        <Text as="p" size="sm" tone="warn">
          {t('labPage.replayTestSessionRomMismatch', { rom: TEST_SESSION_ROM, game: gameName })}
        </Text>
      )}
      {sessionNote && <Text as="p" size="sm" tone="good">{sessionNote}</Text>}
      <ErrorText>{error}</ErrorText>

      <Stack>
        <Text bold>{t('labPage.replayFiles')}</Text>
        {dataDir && <Text as="p" size="sm" tone="muted" mono>{dataDir}</Text>}
        {files.length === 0 ? (
          <Text as="p" size="sm" tone="muted">{t('labPage.replayNoFiles')}</Text>
        ) : (
          <Stack as="ul" gap="xs">
            {files.map(file => (
              <Row as="li" key={file.path}>
                <Text truncate size="sm" title={file.name} style={{ flex: 1 }}>{file.name}</Text>
                <Text size="sm" tone="muted" style={{ flexShrink: 0 }}>
                  {formatBytes(file.size_bytes)} · {formatWhen(file.modified_ms, i18n.language)}
                </Text>
                <Button type="button" size="sm" variant="ghost" onClick={() => void handleWatch(file.path)}>
                  <Eye size={12} /> {t('labPage.replayWatch')}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => void handleDelete(file.path)}>
                  <Trash2 size={12} /> {t('labPage.replayDelete')}
                </Button>
              </Row>
            ))}
          </Stack>
        )}
      </Stack>

      {log.length > 0 && (
        <LogBox ref={logRef} scroll gap="none" pad="sm">
          {log.map((line, index) => (
            <Text as="p" key={index} size="sm" tone="muted" mono>{line}</Text>
          ))}
        </LogBox>
      )}
    </Section>
  )
}
