//! Local test harness for the ReplayAppliance (the C# recording server that lives in
//! hyper-reflector-fs-fbneo/ReplayAppliance). It joins a GGPO match as a silent third peer
//! and writes the confirmed inputs of both players to a `.replay` file.
//!
//! Three things happen here that the webview cannot do on its own: spawn and supervise the
//! appliance process (piping its console output back to the UI, since taking it off a
//! terminal otherwise loses every useful diagnostic), speak the front door's raw TCP
//! protocol, and read the recorded files back off disk.

use crate::{approved_programs::ensure_approved, path_guard::refuse_network_path};
use serde::{Deserialize, Serialize};
use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, EventTarget, Manager, State};
use tauri_plugin_shell::{process::CommandChild, ShellExt};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
};

/// The appliance's default data directory, relative to its working directory
/// (`ReplayDataDir` in CLI/defs.toml). We set the working directory explicitly on spawn
/// rather than passing the option, because `ReplayDataDir` is the one option in defs.toml
/// with no `@ALIAS` -- there is no documented flag name for it.
const DEFAULT_DATA_SUBDIR: &str = "replay-data";

const FRONT_DOOR_REQUEST_PREFIX: &str = "--BEGIN--";
const FRONT_DOOR_RESPONSE_PREFIX: &str = "--START--";
const FRONT_DOOR_SUFFIX: &str = "--END--";
const FRONT_DOOR_MAX_RESPONSE: usize = 0x400;

#[derive(Default)]
pub struct ApplianceState {
    running: Mutex<Option<RunningAppliance>>,
}

struct RunningAppliance {
    pid: u32,
    child: CommandChild,
    working_dir: PathBuf,
    data_dir: PathBuf,
}

impl ApplianceState {
    pub fn new() -> Arc<Self> {
        Arc::new(Self::default())
    }
}

#[derive(Serialize, Clone)]
pub struct ApplianceStatus {
    running: bool,
    pid: Option<u32>,
    working_dir: Option<String>,
    data_dir: Option<String>,
}

#[derive(Serialize)]
pub struct ApplianceStarted {
    pid: u32,
    working_dir: String,
    data_dir: String,
    /// The exact command line we spawned, so the Lab UI can show what actually ran.
    command: String,
}

/// Resolve the appliance entry point into a (program, leading args) pair.
///
/// `dotnet publish` can produce either a native launcher (`ReplayAppliance.exe`) or a
/// framework-dependent `ReplayAppliance.dll` that has to be run through the `dotnet` host,
/// and which one you get depends on how it was published. Accept both, plus a directory
/// containing either.
fn resolve_appliance_command(raw: &str) -> Result<(PathBuf, Vec<String>), String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Replay appliance path is empty.".into());
    }
    refuse_network_path(trimmed)?;

    let provided = PathBuf::from(trimmed);
    let candidate = if provided.is_dir() {
        let names = [
            "ReplayAppliance.exe",
            "ReplayAppliance",
            "ReplayAppliance.dll",
        ];
        let found = names
            .iter()
            .map(|name| provided.join(name))
            .find(|path| path.exists());
        match found {
            Some(path) => path,
            None => {
                return Err(format!(
                    "No ReplayAppliance executable or .dll found in {}. Publish it first: dotnet publish -c Debug -o build",
                    provided.display()
                ))
            }
        }
    } else {
        provided
    };

    if !candidate.exists() {
        return Err(format!(
            "Replay appliance not found at {}.",
            candidate.display()
        ));
    }

    let is_dll = candidate
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("dll"))
        .unwrap_or(false);

    if is_dll {
        Ok((
            PathBuf::from("dotnet"),
            vec![candidate.to_string_lossy().to_string()],
        ))
    } else {
        Ok((candidate, Vec::new()))
    }
}

/// Where the appliance writes `.replay` files, given its working directory.
fn resolve_data_dir(cwd: &Path, data_dir: Option<&str>) -> PathBuf {
    match data_dir.map(str::trim) {
        Some(dir) if !dir.is_empty() => {
            let candidate = PathBuf::from(dir);
            if candidate.is_absolute() {
                candidate
            } else {
                cwd.join(candidate)
            }
        }
        _ => cwd.join(DEFAULT_DATA_SUBDIR),
    }
}

fn working_dir_for(command_path: &Path, override_dir: Option<&str>) -> PathBuf {
    if let Some(dir) = override_dir {
        let trimmed = dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    command_path
        .parent()
        .map(|parent| parent.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."))
}

#[tauri::command]
pub async fn start_replay_appliance(
    app: AppHandle,
    state: State<'_, Arc<ApplianceState>>,
    appliance_path: String,
    args: Vec<String>,
    working_dir: Option<String>,
    data_dir: Option<String>,
) -> Result<ApplianceStarted, String> {
    if state.running.lock().unwrap().is_some() {
        return Err("The replay appliance is already running.".into());
    }

    let (program, mut full_args) = resolve_appliance_command(&appliance_path)?;
    let dll_path = full_args.first().cloned();
    full_args.extend(args.iter().cloned());

    // A .dll entry point is launched through `dotnet`, so the working directory has to be
    // derived from the .dll rather than from the program we actually spawn.
    let anchor = dll_path
        .as_deref()
        .map(PathBuf::from)
        .unwrap_or_else(|| program.clone());
    ensure_approved(&app, &anchor)?;
    let cwd = working_dir_for(&anchor, working_dir.as_deref());
    refuse_network_path(&cwd.to_string_lossy())?;

    if !cwd.exists() {
        return Err(format!(
            "Working directory does not exist: {}",
            cwd.display()
        ));
    }

    let resolved_data_dir = resolve_data_dir(&cwd, data_dir.as_deref());

    let command_line = format!(
        "{} {}",
        program.to_string_lossy(),
        full_args
            .iter()
            .map(|arg| if arg.contains(' ') {
                format!("\"{}\"", arg)
            } else {
                arg.clone()
            })
            .collect::<Vec<_>>()
            .join(" ")
    );

    let command = app
        .shell()
        .command(program.to_string_lossy().to_string())
        .args(full_args)
        .current_dir(cwd.clone());

    let (mut rx, child) = command.spawn().map_err(|e| {
        format!(
            "Could not start the replay appliance ({}): {}. It needs the .NET 9 runtime.",
            command_line, e
        )
    })?;
    let pid = child.pid();

    {
        let mut guard = state.running.lock().unwrap();
        *guard = Some(RunningAppliance {
            pid,
            child,
            working_dir: cwd.clone(),
            data_dir: resolved_data_dir.clone(),
        });
    }

    // The appliance logs everything worth knowing (session starts, endpoint connections,
    // recorder errors) to its console. Since we took it off a terminal, forward it to the UI.
    let app_clone = app.clone();
    let state_clone = state.inner().clone();
    tauri::async_runtime::spawn(async move {
        use tauri_plugin_shell::process::CommandEvent;
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) | CommandEvent::Stderr(bytes) => {
                    let line = String::from_utf8_lossy(&bytes).trim_end().to_string();
                    if !line.is_empty() {
                        let _ = app_clone.emit_to(EventTarget::any(), "replayApplianceLog", line);
                    }
                }
                CommandEvent::Terminated(payload) => {
                    {
                        let mut guard = state_clone.running.lock().unwrap();
                        if guard.as_ref().map(|appliance| appliance.pid) == Some(pid) {
                            *guard = None;
                        }
                    }
                    let _ = app_clone.emit_to(
                        EventTarget::any(),
                        "replayApplianceExited",
                        serde_json::json!({ "code": payload.code }),
                    );
                    break;
                }
                _ => {}
            }
        }
    });

    Ok(ApplianceStarted {
        pid,
        working_dir: cwd.to_string_lossy().to_string(),
        data_dir: resolved_data_dir.to_string_lossy().to_string(),
        command: command_line,
    })
}

#[tauri::command]
pub async fn stop_replay_appliance(state: State<'_, Arc<ApplianceState>>) -> Result<(), String> {
    let running = { state.running.lock().unwrap().take() };
    if let Some(appliance) = running {
        appliance.child.kill().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn replay_appliance_status(state: State<'_, Arc<ApplianceState>>) -> ApplianceStatus {
    let guard = state.running.lock().unwrap();
    match guard.as_ref() {
        Some(appliance) => ApplianceStatus {
            running: true,
            pid: Some(appliance.pid),
            working_dir: Some(appliance.working_dir.to_string_lossy().to_string()),
            data_dir: Some(appliance.data_dir.to_string_lossy().to_string()),
        },
        None => ApplianceStatus {
            running: false,
            pid: None,
            working_dir: None,
            data_dir: None,
        },
    }
}

/// Mirrors the `SessionOptions` class the appliance's front door deserializes. Names are
/// PascalCase because System.Text.Json is case-sensitive by default on the receiving side.
#[derive(Serialize)]
#[allow(non_snake_case)]
struct SessionOptionsPayload {
    GameName: String,
    GameVersion: String,
    IsRanked: bool,
    MaxPlayerCount: u16,
    TotalInputSize: u16,
    PlayerNames: Vec<String>,
    ConnectTimeout: i32,
}

#[derive(Deserialize)]
#[allow(non_snake_case)]
struct SessionRequestResponsePayload {
    #[serde(default)]
    Message: Option<String>,
    #[serde(default)]
    SessionId: u64,
    #[serde(default)]
    Code: i32,
}

#[derive(Serialize)]
pub struct SessionRequestResult {
    code: i32,
    message: Option<String>,
    session_id: u64,
}

#[tauri::command]
pub async fn replay_request_session(
    host: String,
    port: u16,
    timeout_ms: Option<u64>,
    game_name: String,
    game_version: String,
    player_names: Vec<String>,
    total_input_size: u16,
    is_ranked: Option<bool>,
    connect_timeout: Option<i32>,
) -> Result<SessionRequestResult, String> {
    let timeout = Duration::from_millis(timeout_ms.unwrap_or(5000));

    let payload = SessionOptionsPayload {
        GameName: game_name,
        GameVersion: game_version,
        IsRanked: is_ranked.unwrap_or(false),
        MaxPlayerCount: player_names.len() as u16,
        TotalInputSize: total_input_size,
        PlayerNames: player_names,
        ConnectTimeout: connect_timeout.unwrap_or(5000),
    };
    let body = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
    let request = format!("{}{}{}", FRONT_DOOR_REQUEST_PREFIX, body, FRONT_DOOR_SUFFIX);

    let mut stream = tokio::time::timeout(timeout, TcpStream::connect((host.as_str(), port)))
        .await
        .map_err(|_| {
            format!(
                "Timed out connecting to the front door at {}:{}.",
                host, port
            )
        })?
        .map_err(|e| {
            format!(
                "Could not connect to the front door at {}:{}: {}",
                host, port, e
            )
        })?;

    stream
        .write_all(request.as_bytes())
        .await
        .map_err(|e| format!("Could not send the session request: {}", e))?;
    stream
        .flush()
        .await
        .map_err(|e| format!("Could not flush the session request: {}", e))?;

    let mut received = String::new();
    let mut buffer = [0u8; 0x400];

    loop {
        let read = tokio::time::timeout(timeout, stream.read(&mut buffer))
            .await
            .map_err(|_| "Timed out waiting for the front door to respond.".to_string())?
            .map_err(|e| format!("Could not read the front door response: {}", e))?;

        if read == 0 {
            // The appliance closes the connection without replying when SessionPrimer throws.
            // Its reader (SessionRequester.ReadMessageFromStream) requires a "--START--"
            // prefix, but SessionRequester sends "--BEGIN--", so every live session request
            // throws server-side today and takes the front door down with it.
            let partial = if received.is_empty() {
                String::new()
            } else {
                format!(" (partial response: {})", received)
            };
            return Err(format!(
                "The front door closed the connection without responding{}. Known issue: the appliance sends \"{}\" but its reader requires \"{}\" (SessionRequester.cs:77), so live session requests fail. Use the fixed test session id instead.",
                partial, FRONT_DOOR_REQUEST_PREFIX, FRONT_DOOR_RESPONSE_PREFIX
            ));
        }

        received.push_str(&String::from_utf8_lossy(&buffer[..read]));

        if received.len() > FRONT_DOOR_MAX_RESPONSE {
            return Err("Front door response exceeded the maximum size.".into());
        }
        if received.ends_with(FRONT_DOOR_SUFFIX) {
            break;
        }
    }

    if !received.starts_with(FRONT_DOOR_RESPONSE_PREFIX) {
        return Err(format!("Malformed front door response: {}", received));
    }

    let json =
        &received[FRONT_DOOR_RESPONSE_PREFIX.len()..received.len() - FRONT_DOOR_SUFFIX.len()];
    let parsed: SessionRequestResponsePayload = serde_json::from_str(json)
        .map_err(|e| format!("Could not parse the front door response ({}): {}", json, e))?;

    Ok(SessionRequestResult {
        code: parsed.Code,
        message: parsed.Message,
        session_id: parsed.SessionId,
    })
}

/// Play a recorded `.replay` back in the emulator.
///
/// This is a separate command from `launch_emulator` because playback needs the emulator's
/// own folder as the working directory: `StartReplay` resolves the recording's start state as
/// `savestates/<name>` relative to the current directory (replay.cpp), and the recorder writes
/// a bare filename like `sfiii3nr1_fbneo.fs` into the file. `launch_emulator` inherits the
/// app's working directory, which would fail that lookup -- and changing its behaviour would
/// affect every match launch, so playback gets its own path instead.
#[tauri::command]
pub async fn watch_replay(
    app: AppHandle,
    exe_path: String,
    rom: String,
    replay_path: String,
) -> Result<(), String> {
    refuse_network_path(&replay_path)?;
    let replay = PathBuf::from(replay_path.trim());
    if !replay.exists() {
        return Err(format!("Replay file not found at {}.", replay.display()));
    }

    let resolved = crate::resolve_emulator_path(&app, &exe_path)?;
    ensure_approved(&app, &resolved)?;
    let cwd = resolved
        .parent()
        .map(|parent| parent.to_path_buf())
        .ok_or_else(|| "Could not determine the emulator directory.".to_string())?;

    let args = vec![
        "--rom".to_string(),
        rom,
        "--replay".to_string(),
        replay.to_string_lossy().to_string(),
    ];

    let (mut rx, _child) = app
        .shell()
        .command(resolved.to_string_lossy().to_string())
        .args(args)
        .current_dir(cwd)
        .spawn()
        .map_err(|e| format!("Could not start replay playback: {}", e))?;

    // Playback runs until the viewer closes the window; just drain the channel so the
    // process is not left with a full pipe.
    tauri::async_runtime::spawn(async move { while rx.recv().await.is_some() {} });

    Ok(())
}

/// Work out where recordings live from the configured appliance path alone, so the UI can
/// list them whether or not the appliance is currently running.
#[tauri::command]
pub fn resolve_replay_data_dir(
    appliance_path: String,
    working_dir: Option<String>,
    data_dir: Option<String>,
) -> Result<String, String> {
    let (program, leading) = resolve_appliance_command(&appliance_path)?;
    let anchor = leading
        .first()
        .map(PathBuf::from)
        .unwrap_or(program);
    let cwd = working_dir_for(&anchor, working_dir.as_deref());
    Ok(resolve_data_dir(&cwd, data_dir.as_deref())
        .to_string_lossy()
        .to_string())
}

/// Permanently delete one recording. Restricted to `.replay` files so a bad path cannot turn
/// this into an arbitrary delete.
#[tauri::command]
pub fn delete_replay_file(path: String) -> Result<(), String> {
    refuse_network_path(&path)?;
    let target = PathBuf::from(path.trim());

    let is_replay = target
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("replay"))
        .unwrap_or(false);
    if !is_replay {
        return Err("Refusing to delete a file that is not a .replay recording.".into());
    }
    if !target.is_file() {
        return Err(format!("Not a file: {}", target.display()));
    }

    std::fs::remove_file(&target)
        .map_err(|e| format!("Could not delete {}: {}", target.display(), e))
}

const MAX_REPLAY_BYTES: usize = 32 * 1024 * 1024;

/// Save a replay fetched from the server and return where it went: the Downloads folder when the
/// player asked for the file, or the app's cache when it is only needed for playback. The name
/// comes from a number, so nothing the server or the page sends can choose the path.
#[tauri::command]
pub async fn save_replay_file(
    app: AppHandle,
    replay_id: u64,
    bytes: Vec<u8>,
    to_downloads: bool,
) -> Result<String, String> {
    if bytes.is_empty() || bytes.len() > MAX_REPLAY_BYTES {
        return Err("The replay is empty or too large.".into());
    }
    let dir = if to_downloads {
        app.path().download_dir().map_err(|e| e.to_string())?
    } else {
        app.path()
            .app_cache_dir()
            .map_err(|e| e.to_string())?
            .join("replays")
    };
    write_replay(&dir, replay_id, &bytes)
}

fn write_replay(dir: &Path, replay_id: u64, bytes: &[u8]) -> Result<String, String> {
    std::fs::create_dir_all(dir)
        .map_err(|e| format!("Could not create {}: {}", dir.display(), e))?;
    let path = dir.join(format!("hyper-reflector-{}.replay", replay_id));
    std::fs::write(&path, bytes)
        .map_err(|e| format!("Could not save {}: {}", path.display(), e))?;
    Ok(path.to_string_lossy().to_string())
}

#[derive(Serialize)]
pub struct ReplayFileInfo {
    name: String,
    path: String,
    size_bytes: u64,
    modified_ms: u64,
}

#[tauri::command]
pub fn list_replay_files(dir: String) -> Result<Vec<ReplayFileInfo>, String> {
    refuse_network_path(&dir)?;
    let path = PathBuf::from(dir.trim());
    if !path.exists() {
        return Ok(Vec::new());
    }

    let entries =
        std::fs::read_dir(&path).map_err(|e| format!("Could not read {}: {}", path.display(), e))?;

    let mut files: Vec<ReplayFileInfo> = Vec::new();
    for entry in entries.flatten() {
        let entry_path = entry.path();
        let is_replay = entry_path
            .extension()
            .and_then(|ext| ext.to_str())
            .map(|ext| ext.eq_ignore_ascii_case("replay"))
            .unwrap_or(false);
        if !is_replay {
            continue;
        }

        let metadata = match entry.metadata() {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        let modified_ms = metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_millis() as u64)
            .unwrap_or(0);

        files.push(ReplayFileInfo {
            name: entry.file_name().to_string_lossy().to_string(),
            path: entry_path.to_string_lossy().to_string(),
            size_bytes: metadata.len(),
            modified_ms,
        });
    }

    files.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
    Ok(files)
}
