//! Finds the emulator's window and the part of it that shows the game.

use windows::{
    core::BOOL,
    Win32::{
        Foundation::{HWND, LPARAM, POINT, RECT},
        Graphics::{
            Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS},
            Gdi::ClientToScreen,
        },
        UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN},
        UI::WindowsAndMessaging::{
            EnumWindows, GetClassNameW, GetClientRect, GetForegroundWindow, GetWindowTextW,
            GetWindowThreadProcessId, IsIconic, IsWindowVisible,
        },
    },
};

const CLASS_NAME: &str = "FinalBurn Neo";
/// In full screen the title has no version after it.
const TITLE_PREFIX: &str = "FS-FBNeo";

struct Search {
    preferred_pid: Option<u32>,
    found: Option<(HWND, u32)>,
}

unsafe extern "system" fn check(window: HWND, param: LPARAM) -> BOOL {
    let search = &mut *(param.0 as *mut Search);
    if IsWindowVisible(window).as_bool() {
        let mut text = [0u16; 256];
        let length = GetClassNameW(window, &mut text) as usize;
        if String::from_utf16_lossy(&text[..length]) == CLASS_NAME {
            let length = GetWindowTextW(window, &mut text) as usize;
            if String::from_utf16_lossy(&text[..length]).starts_with(TITLE_PREFIX) {
                let mut pid = 0;
                GetWindowThreadProcessId(window, Some(&mut pid));
                if search.found.is_none() || search.preferred_pid == Some(pid) {
                    search.found = Some((window, pid));
                }
            }
        }
    }
    true.into()
}

/// The emulator's window and process. Sticks with `preferred_pid` when several emulators are open.
pub fn find_emulator(preferred_pid: Option<u32>) -> Option<(HWND, u32)> {
    let mut search = Search {
        preferred_pid,
        found: None,
    };
    let _ = unsafe { EnumWindows(Some(check), LPARAM(&mut search as *mut Search as isize)) };
    search.found
}

/// True when the window has taken over the whole display. Borderless full screen doesn't count.
pub fn is_exclusive_full_screen(window: HWND) -> bool {
    unsafe {
        GetForegroundWindow() == window
            && SHQueryUserNotificationState()
                .is_ok_and(|state| state == QUNS_RUNNING_D3D_FULL_SCREEN)
    }
}

/// The game area inside a captured picture of the window: no title bar, menu or borders.
/// The game is always 4:3 or narrower, so anything wider only adds black bars and is cut off.
pub fn game_area(window: HWND, picture: (u32, u32)) -> Option<RECT> {
    let mut frame = RECT::default();
    let mut client = RECT::default();
    let mut origin = POINT::default();
    unsafe {
        if IsIconic(window).as_bool() {
            return None;
        }
        DwmGetWindowAttribute(
            window,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut frame as *mut RECT as *mut _,
            std::mem::size_of::<RECT>() as u32,
        )
        .ok()?;
        GetClientRect(window, &mut client).ok()?;
        if !ClientToScreen(window, &mut origin).as_bool() {
            return None;
        }
    }
    let (picture_width, picture_height) = (picture.0 as i32, picture.1 as i32);
    let left = (origin.x - frame.left).clamp(0, picture_width);
    let top = (origin.y - frame.top).clamp(0, picture_height);
    let width = client.right.min(picture_width - left);
    let height = client.bottom.min(picture_height - top);
    if width < 16 || height < 16 {
        return None;
    }
    let game_width = width.min(height * 4 / 3);
    let left = left + (width - game_width) / 2;
    Some(RECT {
        left,
        top,
        right: left + game_width,
        bottom: top + height,
    })
}
