//! Cloudflare's relay. Real matches are in game.rs. This file plays a mock match through it, with both players on
//! this PC, which shows how much data a match uses.
mod forward;
pub mod game;
pub mod pings;
mod stun;
mod turn;

use forward::{forward, measure, Activity};
use serde::Serialize;
use std::{
    fs,
    net::{Ipv4Addr, SocketAddr},
    path::PathBuf,
    sync::Arc,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::{
    net::{lookup_host, UdpSocket},
    sync::{oneshot, Mutex},
    task::JoinHandle,
    time::{interval, Instant},
};
pub use turn::Login;
use turn::{Relay, Traffic};

const HOST: &str = "turn.cloudflare.com";
const PORTS: [u16; 3] = [3478, 443, 3478];
const GAME_PORTS: [u16; 2] = [7000, 7001];
/// Leaves the relay tests under 100 MB in total, together with the ones made before this existed.
const TEST_LIMIT_BYTES: u64 = 44_000_000;
const USED_FILE: &str = "relay_test_bytes.txt";
// Long enough to answer the question about starting an emulator that isn't the bundled one.
const IDLE_LIMIT: Duration = Duration::from_secs(90);

#[derive(Default)]
pub struct RelayTest(Mutex<Option<Running>>);

struct Running {
    stop: oneshot::Sender<()>,
    task: JoinHandle<()>,
}

impl Running {
    async fn finish(self) {
        let _ = self.stop.send(());
        let _ = self.task.await;
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RelayTestStart {
    /// For the emulator on port 7000 and the one on 7001.
    remote_ports: [u16; 2],
    server_port: u16,
    ms: f64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct RelayTestEnd {
    match_id: String,
    reason: String,
    seconds: u64,
    sent: u64,
    received: u64,
    left: u64,
}

fn used_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(USED_FILE))
}

/// An unreadable file counts as all used, so it can't lift the limit.
fn read_used(file: &PathBuf) -> u64 {
    match fs::read_to_string(file) {
        Ok(text) => text.trim().parse().unwrap_or(TEST_LIMIT_BYTES),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => 0,
        Err(_) => TEST_LIMIT_BYTES,
    }
}

async fn relay_servers() -> Result<Vec<SocketAddr>, String> {
    let ip = lookup_host((HOST, PORTS[0]))
        .await
        .map_err(|e| e.to_string())?
        .find(SocketAddr::is_ipv4)
        .ok_or("no address for the relay")?
        .ip();
    Ok(PORTS.map(|port| SocketAddr::new(ip, port)).to_vec())
}

async fn open_pair(login: &Login, traffic: &Arc<Traffic>) -> Result<([Relay; 2], f64), String> {
    let servers = relay_servers().await?;
    let (mut first, mut second) = tokio::try_join!(
        Relay::open(&servers, login, traffic),
        Relay::open(&servers, login, traffic)
    )
    .map_err(|e| e.to_string())?;
    let addresses = [first.address, second.address];
    tokio::try_join!(first.connect(addresses[1]), second.connect(addresses[0]))
        .map_err(|e| e.to_string())?;
    let ms = measure(&mut first, &mut second)
        .await
        .ok_or("the relay connected, but no packets came through")?;
    Ok(([first, second], ms))
}

#[tauri::command]
pub async fn start_relay_test(
    app: AppHandle,
    state: State<'_, RelayTest>,
    login: Login,
    match_id: String,
) -> Result<RelayTestStart, String> {
    let mut running = state.0.lock().await;
    if let Some(previous) = running.take() {
        previous.finish().await;
    }
    let file = used_file(&app)?;
    let used_before = read_used(&file);
    if used_before >= TEST_LIMIT_BYTES {
        return Err("the data limit for relay tests is used up".into());
    }

    let traffic = Arc::new(Traffic::default());
    let used = {
        let traffic = traffic.clone();
        move || used_before + traffic.sent() + traffic.received()
    };
    let opened = open_pair(&login, &traffic).await;
    fs::write(&file, used().to_string()).map_err(|e| e.to_string())?;
    let ([mut first, mut second], ms) = opened?;

    let mut locals = Vec::new();
    for _ in GAME_PORTS {
        let socket = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0))
            .await
            .map_err(|e| e.to_string())?;
        locals.push(socket);
    }
    let port_of = |socket: &UdpSocket| {
        socket
            .local_addr()
            .map(|a| a.port())
            .map_err(|e| e.to_string())
    };
    let start = RelayTestStart {
        remote_ports: [port_of(&locals[0])?, port_of(&locals[1])?],
        server_port: first.server.port(),
        ms: (ms * 10.0).round() / 10.0,
    };

    let (stop, mut stopped) = oneshot::channel();
    let task = tokio::spawn(async move {
        let began = Instant::now();
        let activity = Activity::new();
        let (failed_first, failed_second) = (first.failure(), second.failure());
        let game = GAME_PORTS.map(|port| SocketAddr::from((Ipv4Addr::LOCALHOST, port)));
        let second_local = locals.pop().unwrap();
        let first_local = locals.pop().unwrap();
        let watch = async {
            let mut tick = interval(Duration::from_secs(1));
            loop {
                tick.tick().await;
                let _ = fs::write(&file, used().to_string());
                if used() >= TEST_LIMIT_BYTES {
                    return "limit".to_string();
                }
                if activity.idle() > IDLE_LIMIT {
                    return "idle".to_string();
                }
            }
        };
        let reason = tokio::select! {
            _ = &mut stopped => "stopped".to_string(),
            reason = watch => reason,
            error = failed_first => error.to_string(),
            error = failed_second => error.to_string(),
            _ = forward(&mut first, first_local, game[0], activity.clone()) => "ended".to_string(),
            _ = forward(&mut second, second_local, game[1], activity.clone()) => "ended".to_string(),
        };
        let seconds = began.elapsed().as_secs();
        tokio::join!(first.close(), second.close());
        let _ = fs::write(&file, used().to_string());
        let end = RelayTestEnd {
            match_id,
            reason,
            seconds,
            sent: traffic.sent(),
            received: traffic.received(),
            left: TEST_LIMIT_BYTES.saturating_sub(used()),
        };
        let _ = app.emit("relay-test-ended", end);
    });
    *running = Some(Running { stop, task });
    Ok(start)
}

#[tauri::command]
pub async fn stop_relay_test(state: State<'_, RelayTest>) -> Result<(), String> {
    if let Some(running) = state.0.lock().await.take() {
        running.finish().await;
    }
    Ok(())
}
