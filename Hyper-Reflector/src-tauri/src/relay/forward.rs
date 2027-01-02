//! Carries a match between the emulator on this PC and the relay. The emulator thinks its opponent is here.
use super::turn::Relay;
use std::{
    net::SocketAddr,
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::{
    net::UdpSocket,
    time::{sleep, timeout, Instant},
};

const PROBES: u8 = 10;
const PROBE_TIMEOUT: Duration = Duration::from_millis(500);
const PROBE: &[u8] = b"hyper-reflector-probe";

/// Apps check with these whether packets get through before a match. They never reach the emulator.
pub const ASK: &[u8] = b"hyper-reflector-ask";
pub const ANSWER: &[u8] = b"hyper-reflector-answer";

/// When the emulators last sent something.
#[derive(Clone)]
pub struct Activity(Arc<Mutex<Instant>>);

impl Activity {
    pub fn new() -> Self {
        Self(Arc::new(Mutex::new(Instant::now())))
    }

    fn note(&self) {
        *self.0.lock().unwrap() = Instant::now();
    }

    pub fn idle(&self) -> Duration {
        self.0.lock().unwrap().elapsed()
    }
}

/// Runs until it's dropped. `game` is the address the emulator plays from.
pub async fn forward(relay: &mut Relay, local: UdpSocket, game: SocketAddr, activity: Activity) {
    let mut buffer = vec![0u8; 4096];
    loop {
        tokio::select! {
            received = local.recv_from(&mut buffer) => match received {
                Ok((length, from)) if from == game => {
                    activity.note();
                    let _ = relay.send(&buffer[..length]).await;
                }
                Ok(_) => {}
                // Windows reports it here when the emulator isn't listening yet.
                Err(_) => sleep(Duration::from_millis(5)).await,
            },
            Some(packet) = relay.packets.recv() => match &packet[..] {
                // The opponent is still checking while we already play.
                ASK => { let _ = relay.send(ANSWER).await; }
                ANSWER => {}
                _ => { let _ = local.send_to(&packet, game).await; }
            }
        }
    }
}

/// Sends packets there and back between two relays on this PC. Returns the middle time in milliseconds,
/// or None when they don't get through.
pub async fn measure(near: &mut Relay, far: &mut Relay) -> Option<f64> {
    let mut times = Vec::new();
    for number in 0..PROBES {
        let probe = [PROBE, &[number]].concat();
        let start = Instant::now();
        let round_trip = async {
            near.send(&probe).await.ok()?;
            while far.packets.recv().await? != probe {}
            far.send(&probe).await.ok()?;
            while near.packets.recv().await? != probe {}
            Some(start.elapsed().as_secs_f64() * 1000.0)
        };
        if let Ok(Some(time)) = timeout(PROBE_TIMEOUT, round_trip).await {
            times.push(time);
        }
    }
    times.sort_by(f64::total_cmp);
    times.get(times.len() / 2).copied()
}
