//! Limits on the paths the web page may pass to native commands.

use std::path::{Component, Path};

const MATCH_FILES: [&str; 3] = [
    "hyper_read_commands.txt",
    "hyper_track_match.txt",
    "hyper_position_replay.json",
];
const EMULATOR_CONFIG: [&str; 2] = ["config", "fs-fbneo.ini"];

/// True for `\\server\share` style paths. Merely opening one can send the user's Windows login to that server.
pub fn is_network_path(raw: &str) -> bool {
    let path = raw.trim().replace('/', "\\");
    let Some(rest) = path.strip_prefix("\\\\") else {
        return false;
    };
    if let Some(local) = rest.strip_prefix("?\\").or_else(|| rest.strip_prefix(".\\")) {
        return local.as_bytes().get(1) != Some(&b':');
    }
    let mut parts = rest.split('\\');
    let has_server = parts.next().is_some_and(|part| !part.is_empty());
    has_server && parts.next().is_some_and(|part| !part.is_empty())
}

pub fn refuse_network_path(raw: &str) -> Result<(), String> {
    if is_network_path(raw) {
        return Err("Network paths are not allowed.".into());
    }
    Ok(())
}

pub fn refuse_network_args(args: &[String]) -> Result<(), String> {
    for arg in args {
        refuse_network_path(arg)?;
        if let Some((_, value)) = arg.split_once('=') {
            refuse_network_path(value)?;
        }
    }
    Ok(())
}

/// The page only ever needs the match tracking files and the emulator's own config.
pub fn is_editable_text_file(path: &Path) -> bool {
    if is_network_path(&path.to_string_lossy())
        || path.components().any(|part| part == Component::ParentDir)
    {
        return false;
    }
    let name_of = |path: &Path| {
        path.file_name()
            .map(|name| name.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default()
    };
    let name = name_of(path);
    let parent = path.parent().map(name_of).unwrap_or_default();
    MATCH_FILES.contains(&name.as_str()) || [parent.as_str(), name.as_str()] == EMULATOR_CONFIG
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spots_network_paths() {
        for path in [
            r"\\evil\share\a.exe",
            "//evil/share/a.exe",
            r"\/evil/share",
            r"  \\evil\share",
            r"\\?\UNC\evil\share",
            r"\\.\pipe\x",
        ] {
            assert!(is_network_path(path), "{path}");
        }
        for path in [
            r"C:\games\fs-fbneo.exe",
            "D:/games/a.lua",
            r"\\?\C:\games\a.exe",
            "sounds/win.wav",
            "",
            "//neo//",
            "quark:direct,sfiii3nr1,7000,127.0.0.1,7001,0,0,0",
        ] {
            assert!(!is_network_path(path), "{path}");
        }
    }

    #[test]
    fn checks_values_inside_arguments() {
        let args = |list: &[&str]| list.iter().map(|arg| arg.to_string()).collect::<Vec<_>>();
        assert!(refuse_network_args(&args(&["--rom", "sfiii3nr1", "--lua", "C:/a/b.lua"])).is_ok());
        assert!(refuse_network_args(&args(&["--lua", r"\\evil\share\b.lua"])).is_err());
        assert!(refuse_network_args(&args(&["--lua=//evil/share/b.lua"])).is_err());
    }

    #[test]
    fn allows_only_the_files_the_page_uses() {
        for path in [
            "C:/app/files/lua/3rd_training_lua/hyper_track_match.txt",
            r"C:\app\files\lua\3rd_training_lua\hyper_read_commands.txt",
            "C:/app/files/lua/3rd_training_lua/hyper_position_replay.json",
            r"D:\my emulator\config\fs-fbneo.ini",
        ] {
            assert!(is_editable_text_file(Path::new(path)), "{path}");
        }
        for path in [
            r"C:\Users\someone\.ssh\id_ed25519",
            r"D:\my emulator\fs-fbneo.ini",
            r"D:\my emulator\config\fs-fbneo.ini.bat",
            r"C:\app\approved_programs.json",
            r"C:\app\..\hyper_track_match.txt",
            r"\\evil\share\hyper_track_match.txt",
            "hyper_track_match.txt:stream",
            "",
        ] {
            assert!(!is_editable_text_file(Path::new(path)), "{path}");
        }
    }
}
