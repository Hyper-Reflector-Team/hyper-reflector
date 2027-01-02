//! Watches this PC's own connection by timing small packets to Cloudflare, which has a location near almost
//! everyone. Other players see whether it's steady and whether it's wifi. The server also adds the time to
//! the distance between two players to guess their ping until it has been measured.
mod adapter;
mod quality;

use adapter::{adapter_towards, AdapterKind};
use quality::{Monitor, Quality};
use serde::Serialize;
use std::{
    net::{Ipv4Addr, SocketAddr, SocketAddrV4},
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Emitter, State};
use tokio::{
    net::{lookup_host, UdpSocket},
    task::JoinHandle,
    time::{interval, sleep, timeout, Instant, MissedTickBehavior},
};

const SERVER: &str = "stun.cloudflare.com:3478";
const CHECK_EVERY: Duration = Duration::from_secs(1);
const ANSWER_TIMEOUT: Duration = Duration::from_millis(900);
const REPORT_EVERY: usize = 10;
/// After this many in a row the PC may have switched networks, so it starts over with a new socket.
const LOST_BEFORE_RECONNECT: usize = 5;
const RECONNECT_WAIT: Duration = Duration::from_secs(5);

#[derive(Serialize, Clone)]
struct Report {
    #[serde(flatten)]
    quality: Quality,
    adapter: AdapterKind,
}

#[derive(Default)]
pub struct ConnectionWatch(Mutex<Option<JoinHandle<()>>>);

/// A STUN binding request, which the server answers with the same ID.
fn request(id: &[u8; 12]) -> Vec<u8> {
    [&[0, 1, 0, 0, 0x21, 0x12, 0xa4, 0x42][..], id].concat()
}

fn is_answer(packet: &[u8], id: &[u8; 12]) -> bool {
    packet.len() >= 20 && packet[..2] == [1, 1] && packet[8..20] == id[..]
}

async fn time_answer(socket: &UdpSocket) -> Option<f64> {
    let mut id = [0; 12];
    getrandom::fill(&mut id).ok()?;
    let start = Instant::now();
    socket.send(&request(&id)).await.ok()?;
    let wait = async {
        let mut buffer = [0; 512];
        loop {
            match socket.recv(&mut buffer).await {
                Ok(length) if is_answer(&buffer[..length], &id) => break,
                Ok(_) => {}
                // Windows reports an unreachable address here.
                Err(_) => sleep(Duration::from_millis(50)).await,
            }
        }
    };
    timeout(ANSWER_TIMEOUT, wait).await.ok()?;
    Some(start.elapsed().as_secs_f64() * 1000.0)
}

async fn connect() -> std::io::Result<(UdpSocket, Ipv4Addr)> {
    let found = lookup_host(SERVER)
        .await?
        .find_map(|address| match address {
            SocketAddr::V4(address) => Some(address),
            SocketAddr::V6(_) => None,
        });
    let address: SocketAddrV4 =
        found.ok_or_else(|| std::io::Error::other("no address for the ping server"))?;
    let socket = UdpSocket::bind("0.0.0.0:0").await?;
    socket.connect(address).await?;
    Ok((socket, *address.ip()))
}

/// Runs until it's dropped.
async fn watch(report: impl Fn(Report)) {
    let mut monitor = Monitor::default();
    let mut count = 0;
    loop {
        let Ok((socket, server)) = connect().await else {
            sleep(RECONNECT_WAIT).await;
            continue;
        };
        let mut tick = interval(CHECK_EVERY);
        // Otherwise it would catch up on every second the PC was asleep.
        tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
        let mut lost_in_a_row = 0;
        while lost_in_a_row < LOST_BEFORE_RECONNECT {
            tick.tick().await;
            let check = time_answer(&socket).await;
            lost_in_a_row = if check.is_some() {
                0
            } else {
                lost_in_a_row + 1
            };
            monitor.add(check);
            count += 1;
            if count % REPORT_EVERY == 0 {
                if let Some(quality) = monitor.quality() {
                    report(Report {
                        quality,
                        adapter: adapter_towards(server),
                    });
                }
            }
        }
    }
}

/// Starts over when it was already running, so a report comes soon for a page that just loaded.
#[tauri::command]
pub async fn watch_connection(
    app: AppHandle,
    state: State<'_, ConnectionWatch>,
) -> Result<(), String> {
    let task = tokio::spawn(watch(move |report| {
        let _ = app.emit("connection-quality", report);
    }));
    if let Some(previous) = state.0.lock().unwrap().replace(task) {
        previous.abort();
    }
    Ok(())
}

#[tauri::command]
pub async fn stop_watching_connection(state: State<'_, ConnectionWatch>) -> Result<(), String> {
    if let Some(task) = state.0.lock().unwrap().take() {
        task.abort();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_takes_its_own_answer() {
        let id = [7u8; 12];
        let mut answer = request(&id);
        assert!(!is_answer(&answer, &id));
        answer[0] = 1;
        assert!(is_answer(&answer, &id));
        assert!(!is_answer(&answer, &[8u8; 12]));
        assert!(!is_answer(&answer[..10], &id));
    }

    #[tokio::test]
    #[ignore = "needs the internet"]
    async fn watches_for_real() {
        let print = |report: Report| println!("{}", serde_json::to_string(&report).unwrap());
        let _ = timeout(Duration::from_secs(32), watch(print)).await;
    }
}
