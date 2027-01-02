//! Captures the emulator's picture and sound for streaming.
//!
//! The webview's own capture can't hide the cursor or record one program's sound, so this is done
//! natively. The webview asks for one frame at a time and always gets the newest, which means a slow
//! webview skips frames instead of falling behind. Another system only needs its own `run` and `no_picture`.

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use tauri::{ipc::Response, State};
use tokio::sync::{mpsc, watch, Mutex as AsyncMutex};

#[cfg(windows)]
mod audio;
#[cfg(windows)]
mod video;
#[cfg(windows)]
mod window;
#[cfg(windows)]
mod windows_capture;
#[cfg(windows)]
use windows_capture::{no_picture, run};

/// About half a second of sound. Anything older is dropped.
const MAX_QUEUED_AUDIO: usize = 50;
const STOPPED: &str = "Capture stopped.";

/// Width and height (u32), then a timestamp in microseconds (u64), then NV12 pixels.
/// A width of 0 means there is no picture, and the height is then a `NoPicture`. All little-endian.
type Frame = Arc<Vec<u8>>;

#[derive(Clone, Copy, PartialEq)]
#[cfg_attr(not(windows), allow(dead_code))]
enum NoPicture {
    Closed = 0,
    /// The emulator has taken over the whole display, which can't be captured.
    FullScreen = 1,
}

struct Output {
    max_height: u32,
    frames: watch::Sender<Frame>,
    /// 16-bit stereo at 48 kHz.
    audio: mpsc::Sender<Vec<u8>>,
    stopped: Arc<AtomicBool>,
}

impl Output {
    fn is_stopped(&self) -> bool {
        self.stopped.load(Ordering::Relaxed)
    }
}

struct Capture {
    frames: AsyncMutex<watch::Receiver<Frame>>,
    audio: AsyncMutex<mpsc::Receiver<Vec<u8>>>,
    stopped: Arc<AtomicBool>,
}

impl Drop for Capture {
    fn drop(&mut self) {
        self.stopped.store(true, Ordering::Relaxed);
    }
}

#[derive(Default)]
pub struct CaptureState(Mutex<Option<Arc<Capture>>>);

impl CaptureState {
    fn current(&self) -> Result<Arc<Capture>, String> {
        self.0.lock().unwrap().clone().ok_or_else(|| STOPPED.into())
    }

    fn replace(&self, next: Option<Arc<Capture>>) {
        if let Some(previous) = std::mem::replace(&mut *self.0.lock().unwrap(), next) {
            previous.stopped.store(true, Ordering::Relaxed);
        }
    }
}

/// Waits for the emulator and captures it every time it opens, until `stop_capture`.
#[tauri::command]
pub fn start_capture(state: State<'_, CaptureState>, max_height: u32) -> Result<(), String> {
    let (frames, frame_receiver) = watch::channel(Frame::default());
    let (audio, audio_receiver) = mpsc::channel(MAX_QUEUED_AUDIO);
    let stopped = Arc::new(AtomicBool::new(false));
    let output = Output {
        max_height: max_height.clamp(240, 1080),
        frames,
        audio,
        stopped: stopped.clone(),
    };
    std::thread::Builder::new()
        .name("emulator-capture".into())
        .spawn(move || run(output))
        .map_err(|e| e.to_string())?;
    state.replace(Some(Arc::new(Capture {
        frames: AsyncMutex::new(frame_receiver),
        audio: AsyncMutex::new(audio_receiver),
        stopped,
    })));
    Ok(())
}

/// Whether the emulator could be captured right now: `ready`, `closed` or `full-screen`. Captures nothing.
#[tauri::command]
pub fn capture_status() -> &'static str {
    match no_picture() {
        None => "ready",
        Some(NoPicture::Closed) => "closed",
        Some(NoPicture::FullScreen) => "full-screen",
    }
}

#[tauri::command]
pub fn stop_capture(state: State<'_, CaptureState>) {
    state.replace(None);
}

#[tauri::command]
pub async fn next_capture_frame(state: State<'_, CaptureState>) -> Result<Response, String> {
    let capture = state.current()?;
    let mut frames = capture.frames.lock().await;
    frames.changed().await.map_err(|_| STOPPED)?;
    let frame = frames.borrow_and_update().clone();
    Ok(Response::new(frame.to_vec()))
}

#[tauri::command]
pub async fn next_capture_audio(state: State<'_, CaptureState>) -> Result<Response, String> {
    let capture = state.current()?;
    let mut audio = capture.audio.lock().await;
    let mut samples = audio.recv().await.ok_or(STOPPED)?;
    while let Ok(more) = audio.try_recv() {
        samples.extend(more);
    }
    Ok(Response::new(samples))
}

#[cfg(not(windows))]
fn no_picture() -> Option<NoPicture> {
    Some(NoPicture::Closed)
}

#[cfg(not(windows))]
fn run(_output: Output) {
    eprintln!("[capture] Streaming is not supported on this system yet.");
}
