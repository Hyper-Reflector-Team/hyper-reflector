//! Records the sound of one program, leaving out everything else playing on the PC.
//! Needs Windows 10 version 2004 or newer.

use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{sync_channel, SyncSender},
        Arc,
    },
    time::{Duration, Instant},
};
use tokio::sync::mpsc::Sender;
use windows::{
    core::{implement, Error, Interface, Ref, Result, HRESULT},
    Win32::{
        Foundation::{CloseHandle, E_FAIL},
        Media::Audio::*,
        System::{
            Com::{CoInitializeEx, StructuredStorage::PROPVARIANT, BLOB, COINIT_MULTITHREADED},
            Threading::{CreateEventW, WaitForSingleObject},
            Variant::VT_BLOB,
        },
    },
};

const CHANNELS: u16 = 2;
const SAMPLE_RATE: u32 = 48_000;
const BYTES_PER_FRAME: usize = CHANNELS as usize * 2;
/// In units of 100 nanoseconds.
const BUFFER_DURATION: i64 = 200_000;
/// How long the program can send nothing before the gap is filled with silence.
const QUIET_AFTER: Duration = Duration::from_millis(60);

#[implement(IActivateAudioInterfaceCompletionHandler)]
struct Activated(SyncSender<()>);

impl IActivateAudioInterfaceCompletionHandler_Impl for Activated_Impl {
    fn ActivateCompleted(&self, _: Ref<'_, IActivateAudioInterfaceAsyncOperation>) -> Result<()> {
        let _ = self.0.try_send(());
        Ok(())
    }
}

fn open_program_audio(pid: u32) -> Result<IAudioClient> {
    let mut params = AUDIOCLIENT_ACTIVATION_PARAMS {
        ActivationType: AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK,
        Anonymous: AUDIOCLIENT_ACTIVATION_PARAMS_0 {
            ProcessLoopbackParams: AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS {
                TargetProcessId: pid,
                ProcessLoopbackMode: PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE,
            },
        },
    };
    let mut wrapped = PROPVARIANT::default();
    unsafe {
        let inner = &mut *wrapped.Anonymous.Anonymous;
        inner.vt = VT_BLOB;
        inner.Anonymous.blob = BLOB {
            cbSize: std::mem::size_of_val(&params) as u32,
            pBlobData: &mut params as *mut _ as *mut u8,
        };
    }
    // The blob points at `params`, which Windows must not try to free.
    let wrapped = std::mem::ManuallyDrop::new(wrapped);

    let (done, wait) = sync_channel(1);
    let handler: IActivateAudioInterfaceCompletionHandler = Activated(done).into();
    unsafe {
        let operation = ActivateAudioInterfaceAsync(
            VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK,
            &IAudioClient::IID,
            Some(&*wrapped),
            &handler,
        )?;
        wait.recv_timeout(Duration::from_secs(5))
            .map_err(|_| Error::new(E_FAIL, "Windows did not answer the sound request"))?;
        let mut result = HRESULT::default();
        let mut client = None;
        operation.GetActivateResult(&mut result, &mut client)?;
        result.ok()?;
        client
            .ok_or_else(|| Error::from(E_FAIL))?
            .cast::<IAudioClient>()
    }
}

fn silence(duration: Duration) -> Vec<u8> {
    let frames = SAMPLE_RATE as u128 * duration.as_millis() / 1000;
    vec![0; frames as usize * BYTES_PER_FRAME]
}

/// Sends the program's sound until `stopped` is set or nobody is listening any more. While the program
/// is quiet it sends silence, because the streaming server drops sound that isn't there from the start.
pub fn record_program(pid: u32, output: Sender<Vec<u8>>, stopped: Arc<AtomicBool>) -> Result<()> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let client = open_program_audio(pid)?;
        let format = WAVEFORMATEX {
            wFormatTag: WAVE_FORMAT_PCM as u16,
            nChannels: CHANNELS,
            nSamplesPerSec: SAMPLE_RATE,
            nAvgBytesPerSec: SAMPLE_RATE * BYTES_PER_FRAME as u32,
            nBlockAlign: BYTES_PER_FRAME as u16,
            wBitsPerSample: 16,
            cbSize: 0,
        };
        client.Initialize(
            AUDCLNT_SHAREMODE_SHARED,
            AUDCLNT_STREAMFLAGS_LOOPBACK
                | AUDCLNT_STREAMFLAGS_EVENTCALLBACK
                | AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,
            BUFFER_DURATION,
            0,
            &format,
            None,
        )?;
        let ready = CreateEventW(None, false, false, None)?;
        client.SetEventHandle(ready)?;
        let packets: IAudioCaptureClient = client.GetService()?;
        client.Start()?;

        let mut last_sent = Instant::now();
        let result = (|| {
            while !stopped.load(Ordering::Relaxed) && !output.is_closed() {
                WaitForSingleObject(ready, 20);
                while packets.GetNextPacketSize()? > 0 {
                    let mut data = std::ptr::null_mut();
                    let mut frames = 0;
                    let mut flags = 0;
                    packets.GetBuffer(&mut data, &mut frames, &mut flags, None, None)?;
                    let length = frames as usize * BYTES_PER_FRAME;
                    let samples = if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 {
                        vec![0; length]
                    } else {
                        std::slice::from_raw_parts(data, length).to_vec()
                    };
                    packets.ReleaseBuffer(frames)?;
                    let _ = output.try_send(samples);
                    last_sent = Instant::now();
                }
                let quiet_for = last_sent.elapsed();
                if quiet_for >= QUIET_AFTER {
                    let _ = output.try_send(silence(quiet_for));
                    last_sent = Instant::now();
                }
            }
            Ok(())
        })();
        let _ = client.Stop();
        let _ = CloseHandle(ready);
        result
    }
}
