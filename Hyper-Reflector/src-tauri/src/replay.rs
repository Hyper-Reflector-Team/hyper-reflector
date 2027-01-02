//! Saves replays fetched from the server and plays them back in the emulator.

use crate::{approved_programs::ensure_approved, path_guard::refuse_network_path};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_shell::ShellExt;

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
