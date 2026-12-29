//! The page chooses which program to start, so anything other than the bundled emulator has to be
//! approved once by the user in a native prompt that the page cannot answer.

use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

const STORE_FILE: &str = "approved_programs.json";

// Held while asking, so starting two emulators at once only asks once.
static ASKING: Mutex<()> = Mutex::new(());

fn store_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(STORE_FILE))
}

fn read_approved(store: &Path) -> Vec<PathBuf> {
    fs::read_to_string(store)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn is_bundled(app: &AppHandle, program: &Path) -> bool {
    crate::ensure_writable_files_dir(app)
        .ok()
        .and_then(|files| files.join("emu").canonicalize().ok())
        .is_some_and(|bundled| program.starts_with(bundled))
}

/// Blocks while the prompt is open, so never call this from the main thread.
pub fn ensure_approved(app: &AppHandle, program: &Path) -> Result<(), String> {
    let program = program
        .canonicalize()
        .map_err(|_| format!("Program not found at {}.", program.display()))?;
    if is_bundled(app, &program) {
        return Ok(());
    }

    let _asking = ASKING.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let store = store_path(app)?;
    let mut approved = read_approved(&store);
    if approved.contains(&program) {
        return Ok(());
    }

    let shown = program.to_string_lossy().replace("\\\\?\\", "");
    let allowed = app
        .dialog()
        .message(format!(
            "Hyper Reflector wants to run this program:\n\n{shown}\n\nOnly allow it if you chose it yourself."
        ))
        .title("Allow this program?")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Allow".into(),
            "Don't allow".into(),
        ))
        .blocking_show();
    if !allowed {
        return Err("You did not allow this program to run.".into());
    }

    approved.push(program);
    let text = serde_json::to_string_pretty(&approved).map_err(|e| e.to_string())?;
    fs::write(store, text).map_err(|e| e.to_string())
}
