use super::{
    audio::record_program,
    video::{pack_header, Graphics},
    window::{find_emulator, game_area, is_exclusive_full_screen},
    Frame, NoPicture, Output,
};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{sync_channel, RecvTimeoutError},
        Arc,
    },
    time::{Duration, Instant},
};
use windows::{
    core::{factory, Interface, Result},
    Foundation::{TimeSpan, TypedEventHandler},
    Graphics::{
        Capture::{Direct3D11CaptureFramePool, GraphicsCaptureItem},
        DirectX::DirectXPixelFormat,
    },
    Win32::{
        Foundation::HWND,
        Graphics::Direct3D11::ID3D11Texture2D,
        System::{
            Com::{CoInitializeEx, COINIT_MULTITHREADED},
            WinRT::{
                Direct3D11::IDirect3DDxgiInterfaceAccess,
                Graphics::Capture::IGraphicsCaptureItemInterop,
            },
        },
        UI::{
            HiDpi::{SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2},
            WindowsAndMessaging::{IsWindow, IsWindowVisible},
        },
    },
};

const LOOK_EVERY: Duration = Duration::from_millis(250);
/// The emulator replaces its window when it enters or leaves full screen, so a short gap isn't a close.
const CLOSED_AFTER: Duration = Duration::from_millis(1500);
/// Repeats a still picture this often, so someone who starts watching during a pause sees it.
const REPEAT_EVERY: Duration = Duration::from_millis(500);
/// Keeps the stream near 60 frames per second when the emulator runs faster.
const FRAME_INTERVAL: Duration = Duration::from_micros(16_667);
/// How early a frame may be. Pictures arrive on the monitor's schedule, not evenly.
const FRAME_LEEWAY: Duration = Duration::from_millis(10);
/// In units of 100 nanoseconds. Windows otherwise allows a picture every 1/60 second, which on a
/// monitor that isn't a multiple of 60 Hz loses frames.
const WINDOWS_UPDATE_INTERVAL: TimeSpan = TimeSpan { Duration: 40_000 };
const BUFFERED_PICTURES: i32 = 2;

struct Sound {
    pid: u32,
    stopped: Arc<AtomicBool>,
}

impl Sound {
    fn start(pid: u32, output: &Output) -> Self {
        let stopped = Arc::new(AtomicBool::new(false));
        let (audio, stop) = (output.audio.clone(), stopped.clone());
        std::thread::spawn(move || {
            if let Err(err) = record_program(pid, audio, stop) {
                eprintln!("[capture] No sound: {err}");
            }
        });
        Self { pid, stopped }
    }
}

impl Drop for Sound {
    fn drop(&mut self) {
        self.stopped.store(true, Ordering::Relaxed);
    }
}

pub fn no_picture() -> Option<NoPicture> {
    match find_emulator(None) {
        None => Some(NoPicture::Closed),
        Some((window, _)) => is_exclusive_full_screen(window).then_some(NoPicture::FullScreen),
    }
}

pub fn run(output: Output) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        // Window positions are only in real pixels with this set.
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    }
    let started = Instant::now();
    let mut sound: Option<Sound> = None;
    let mut last_seen = Instant::now();
    let mut reported = Some(NoPicture::Closed);

    while !output.is_stopped() {
        let no_picture = match find_emulator(sound.as_ref().map(|s| s.pid)) {
            Some((window, _)) if is_exclusive_full_screen(window) => Some(NoPicture::FullScreen),
            Some((window, pid)) => {
                if sound.as_ref().map(|s| s.pid) != Some(pid) {
                    sound = Some(Sound::start(pid, &output));
                }
                if let Err(err) = capture_window(window, &output, started) {
                    eprintln!("[capture] {err}");
                }
                last_seen = Instant::now();
                reported = None;
                None
            }
            None if last_seen.elapsed() > CLOSED_AFTER => Some(NoPicture::Closed),
            None => None,
        };
        if let Some(reason) = no_picture {
            sound = None;
            if reported != Some(reason) {
                let _ = output
                    .frames
                    .send(Arc::new(pack_header(0, reason as u32, 0)));
                reported = Some(reason);
            }
        }
        std::thread::sleep(LOOK_EVERY);
    }
}

/// Sends pictures until the window goes away, takes over the display or the capture is stopped.
fn capture_window(window: HWND, output: &Output, started: Instant) -> Result<()> {
    let mut graphics = Graphics::new()?;
    let item: GraphicsCaptureItem = unsafe {
        factory::<GraphicsCaptureItem, IGraphicsCaptureItemInterop>()?.CreateForWindow(window)?
    };
    let mut size = item.Size()?;
    let format = DirectXPixelFormat::B8G8R8A8UIntNormalized;
    let pool = Direct3D11CaptureFramePool::CreateFreeThreaded(
        &graphics.capture_device,
        format,
        BUFFERED_PICTURES,
        size,
    )?;
    let session = pool.CreateCaptureSession(&item)?;
    session.SetIsCursorCaptureEnabled(false)?;
    // The yellow outline can only be turned off on Windows 11.
    let _ = session.SetIsBorderRequired(false);
    // Older versions have neither the limit nor this setting.
    let _ = session.SetMinUpdateInterval(WINDOWS_UPDATE_INTERVAL);

    let (arrived, wait) = sync_channel(1);
    pool.FrameArrived(&TypedEventHandler::new(move |_, _| {
        let _ = arrived.try_send(());
        Ok(())
    }))?;
    session.StartCapture()?;

    let mut last_frame: Option<Frame> = None;
    let mut last_sent = Instant::now();
    let mut next_due = Instant::now();
    let mut last_check = Instant::now();
    let result = (|| {
        while !output.is_stopped()
            && unsafe { IsWindow(Some(window)).as_bool() && IsWindowVisible(window).as_bool() }
        {
            if last_check.elapsed() > LOOK_EVERY {
                if is_exclusive_full_screen(window) {
                    break;
                }
                last_check = Instant::now();
            }
            let timestamp = started.elapsed().as_micros() as u64;
            match wait.recv_timeout(Duration::from_millis(100)) {
                Err(RecvTimeoutError::Disconnected) => break,
                Err(RecvTimeoutError::Timeout) => {
                    if let Some(frame) = last_frame
                        .as_ref()
                        .filter(|_| last_sent.elapsed() > REPEAT_EVERY)
                    {
                        let mut repeated = frame.to_vec();
                        repeated[8..16].copy_from_slice(&timestamp.to_le_bytes());
                        let _ = output.frames.send(Arc::new(repeated));
                        last_sent = Instant::now();
                    }
                    continue;
                }
                Ok(()) => {}
            }

            let mut newest = None;
            while let Ok(picture) = pool.TryGetNextFrame() {
                newest = Some(picture);
            }
            let Some(picture) = newest else { continue };
            let current = picture.ContentSize()?;
            if current != size {
                size = current;
                drop(picture);
                pool.Recreate(&graphics.capture_device, format, BUFFERED_PICTURES, size)?;
                continue;
            }
            let now = Instant::now();
            if now + FRAME_LEEWAY < next_due {
                continue;
            }
            let Some(area) = game_area(window, (size.Width as u32, size.Height as u32)) else {
                continue;
            };
            let texture: ID3D11Texture2D = unsafe {
                picture
                    .Surface()?
                    .cast::<IDirect3DDxgiInterfaceAccess>()?
                    .GetInterface()?
            };
            let frame =
                Arc::new(graphics.read_frame(&texture, area, output.max_height, timestamp)?);
            last_frame = Some(frame.clone());
            last_sent = now;
            next_due = next_due.max(now - FRAME_INTERVAL) + FRAME_INTERVAL;
            let _ = output.frames.send(frame);
        }
        Ok(())
    })();
    let _ = session.Close();
    let _ = pool.Close();
    result
}
