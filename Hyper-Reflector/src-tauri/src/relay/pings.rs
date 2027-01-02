//! Measures the real ping to other players through Cloudflare, which is also how matches travel. Nobody
//! learns anyone's address, because everyone only sees where the others leave Cloudflare.
use super::{
    relay_servers,
    turn::{Login, Messenger, Relay, RelayError, Traffic},
};
use serde::Serialize;
use std::{
    collections::HashMap,
    net::{Ipv4Addr, SocketAddrV4},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Emitter, State};
use tokio::{
    sync::mpsc,
    task::JoinHandle,
    time::{interval, sleep, Instant},
};

const TAG: &[u8; 3] = b"HRP";
const ASK: u8 = 1;
const ANSWER: u8 = 2;
/// The other player did the measuring and tells us the result, so we don't repeat it.
const RESULT: u8 = 3;
const MESSAGE_SIZE: usize = 13;

const SAMPLES: u8 = 10;
const SPACING: Duration = Duration::from_millis(100);
const LAST_ANSWER: Duration = Duration::from_millis(1000);
const MIN_ANSWERS: usize = 5;
const MAX_MS: u32 = 5000;
// Enough for a lobby of 50 measuring a newcomer at once, and too little to be worth abusing.
const ANSWER_BURST: f64 = 600.0;
const ANSWERS_PER_SECOND: f64 = 5.0;

type Session = [u8; 8];
type Waiting = Arc<Mutex<HashMap<Session, mpsc::UnboundedSender<u8>>>>;

fn message(kind: u8, session: &Session, number: u8) -> [u8; MESSAGE_SIZE] {
    let mut packet = [0; MESSAGE_SIZE];
    packet[..3].copy_from_slice(TAG);
    packet[3] = kind;
    packet[4..12].copy_from_slice(session);
    packet[12] = number;
    packet
}

fn read_message(packet: &[u8]) -> Option<(u8, Session, u8)> {
    if packet.len() != MESSAGE_SIZE || packet[..3] != TAG[..] {
        return None;
    }
    Some((packet[3], packet[4..12].try_into().unwrap(), packet[12]))
}

/// A result has no session, so the ping goes in its place.
fn result_message(ms: u32) -> [u8; MESSAGE_SIZE] {
    let mut session = [0; 8];
    session[..4].copy_from_slice(&ms.to_be_bytes());
    message(RESULT, &session, 0)
}

fn read_result(session: &Session) -> Option<u32> {
    let ms = u32::from_be_bytes(session[..4].try_into().unwrap());
    (1..=MAX_MS).contains(&ms).then_some(ms)
}

struct Allowance {
    left: f64,
    at: Instant,
}

impl Allowance {
    fn new() -> Self {
        Self {
            left: ANSWER_BURST,
            at: Instant::now(),
        }
    }

    fn take(&mut self) -> bool {
        let earned = self.at.elapsed().as_secs_f64() * ANSWERS_PER_SECOND;
        self.at = Instant::now();
        self.left = (self.left + earned).min(ANSWER_BURST);
        let has_one = self.left >= 1.0;
        if has_one {
            self.left -= 1.0;
        }
        has_one
    }
}

/// Answers other players and passes on their results. Ends when the relay does.
async fn serve(relay: &mut Relay, waiting: Waiting, on_result: impl Fn(SocketAddrV4, u32)) {
    let messenger = relay.messenger();
    let mut allowance = Allowance::new();
    while let Some((from, packet)) = relay.messages.recv().await {
        match read_message(&packet) {
            Some((ASK, session, number)) if allowance.take() => {
                let _ = messenger
                    .send(from, &message(ANSWER, &session, number))
                    .await;
            }
            Some((ANSWER, session, number)) => {
                if let Some(answers) = waiting.lock().unwrap().get(&session) {
                    let _ = answers.send(number);
                }
            }
            Some((RESULT, session, _)) => {
                if let Some(ms) = read_result(&session) {
                    on_result(from, ms);
                }
            }
            _ => {}
        }
    }
}

/// The middle of the times in milliseconds, or None when too few came back.
fn summarize(times: &mut [f64]) -> Option<u32> {
    if times.len() < MIN_ANSWERS {
        return None;
    }
    times.sort_by(f64::total_cmp);
    Some((times[times.len() / 2].round() as u32).max(1))
}

async fn measure(messenger: &Messenger, waiting: &Waiting, to: SocketAddrV4) -> Option<u32> {
    let mut session = [0; 8];
    getrandom::fill(&mut session).ok()?;
    let (sender, mut answers) = mpsc::unbounded_channel();
    waiting.lock().unwrap().insert(session, sender);

    let mut sent: Vec<Option<Instant>> = Vec::new();
    let mut times = Vec::new();
    let mut tick = interval(SPACING);
    let deadline = sleep(SPACING * u32::from(SAMPLES) + LAST_ANSWER);
    tokio::pin!(deadline);
    while times.len() < SAMPLES as usize {
        tokio::select! {
            _ = tick.tick(), if sent.len() < SAMPLES as usize => {
                let number = sent.len() as u8;
                sent.push(Some(Instant::now()));
                let _ = messenger.send(to, &message(ASK, &session, number)).await;
            }
            Some(number) = answers.recv() => {
                if let Some(start) = sent.get_mut(number as usize).and_then(Option::take) {
                    times.push(start.elapsed().as_secs_f64() * 1000.0);
                }
            }
            _ = &mut deadline => break,
        }
    }
    waiting.lock().unwrap().remove(&session);
    let ms = summarize(&mut times)?;
    for _ in 0..2 {
        let _ = messenger.send(to, &result_message(ms)).await;
    }
    Some(ms)
}

#[derive(Default)]
pub struct PingRelay(tokio::sync::Mutex<Option<Open>>);

struct Open {
    messenger: Messenger,
    waiting: Waiting,
    task: JoinHandle<()>,
}

impl Drop for Open {
    fn drop(&mut self) {
        self.task.abort();
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Closed {
    address: String,
    is_flooded: bool,
}

#[derive(Serialize, Clone)]
struct SharedPing {
    address: String,
    ms: u32,
}

fn parse_address(address: &str) -> Result<SocketAddrV4, String> {
    address
        .parse()
        .map_err(|_| "not a relay address".to_string())
}

/// Returns where other players reach us. Replaces the connection from before.
#[tauri::command]
pub async fn open_ping_relay(
    app: AppHandle,
    state: State<'_, PingRelay>,
    login: Login,
) -> Result<String, String> {
    let servers = relay_servers().await?;
    let traffic = Arc::new(Traffic::default());
    let mut relay = Relay::open(&servers, &login, &traffic)
        .await
        .map_err(|e| e.to_string())?;
    let address = relay.address.to_string();
    let messenger = relay.messenger();
    let waiting = Waiting::default();
    let task = tokio::spawn({
        let waiting = waiting.clone();
        let address = address.clone();
        async move {
            let failure = relay.failure();
            let on_result = |from: SocketAddrV4, ms| {
                let shared = SharedPing {
                    address: from.to_string(),
                    ms,
                };
                let _ = app.emit("relay-ping-shared", shared);
            };
            let is_flooded = tokio::select! {
                error = failure => error == RelayError::Flooded,
                _ = serve(&mut relay, waiting, on_result) => false,
            };
            relay.close().await;
            let closed = Closed {
                address,
                is_flooded,
            };
            let _ = app.emit("ping-relay-closed", closed);
        }
    });
    *state.0.lock().await = Some(Open {
        messenger,
        waiting,
        task,
    });
    Ok(address)
}

/// Everyone who may measure us or be measured.
#[tauri::command]
pub async fn allow_ping_peers(
    state: State<'_, PingRelay>,
    addresses: Vec<String>,
) -> Result<(), String> {
    let mut ips: Vec<Ipv4Addr> = Vec::new();
    for address in &addresses {
        let ip = *parse_address(address)?.ip();
        if !ips.contains(&ip) {
            ips.push(ip);
        }
    }
    let messenger = match &*state.0.lock().await {
        Some(open) => open.messenger.clone(),
        None => return Err("the ping relay is not open".into()),
    };
    messenger.allow_only(ips).await.map_err(|e| e.to_string())
}

/// The ping in milliseconds, or null when the other player did not answer.
#[tauri::command]
pub async fn measure_relay_ping(
    state: State<'_, PingRelay>,
    address: String,
) -> Result<Option<u32>, String> {
    let to = parse_address(&address)?;
    let (messenger, waiting) = match &*state.0.lock().await {
        Some(open) => (open.messenger.clone(), open.waiting.clone()),
        None => return Err("the ping relay is not open".into()),
    };
    Ok(measure(&messenger, &waiting, to).await)
}

/// Fails when nothing is open, or when Cloudflare refuses it.
#[tauri::command]
pub async fn renew_ping_login(state: State<'_, PingRelay>, login: Login) -> Result<(), String> {
    let messenger = match &*state.0.lock().await {
        Some(open) => open.messenger.clone(),
        None => return Err("the ping relay is not open".into()),
    };
    messenger
        .renew_login(login)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn close_ping_relay(state: State<'_, PingRelay>) -> Result<(), String> {
    *state.0.lock().await = None;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::time::timeout;

    #[test]
    fn messages_survive_a_round_trip() {
        let packet = message(ASK, &[5; 8], 9);
        assert_eq!(read_message(&packet), Some((ASK, [5; 8], 9)));
        assert_eq!(read_message(&packet[..12]), None);
        assert_eq!(read_message(b"something else"), None);
        let (_, value, _) = read_message(&result_message(117)).unwrap();
        assert_eq!(read_result(&value), Some(117));
        assert_eq!(read_result(&[0; 8]), None);
        assert_eq!(read_result(&[255; 8]), None);
    }

    #[test]
    fn needs_half_of_the_answers() {
        assert_eq!(summarize(&mut [20.0; 4]), None);
        assert_eq!(summarize(&mut [20.4, 21.0, 90.0, 20.0, 20.2]), Some(20));
        assert_eq!(summarize(&mut [0.1; 5]), Some(1));
    }

    #[tokio::test]
    async fn answers_run_out() {
        let mut allowance = Allowance::new();
        let given = (0..1000).filter(|_| allowance.take()).count();
        assert!((600..620).contains(&given), "{given}");
    }

    /// Two players on this PC. Needs LOGIN with a relay login as JSON.
    #[tokio::test]
    #[ignore = "needs the internet"]
    async fn measures_for_real() {
        let login: Login = serde_json::from_str(&std::env::var("LOGIN").unwrap()).unwrap();
        let servers = relay_servers().await.unwrap();
        let traffic = Arc::new(Traffic::default());
        let mut a = Relay::open(&servers, &login, &traffic).await.unwrap();
        let mut b = Relay::open(&servers, &login, &traffic).await.unwrap();
        let (from_a, from_b) = (a.messenger(), b.messenger());
        let (waiting_a, waiting_b) = (Waiting::default(), Waiting::default());
        let (to_a, to_b) = (a.address, b.address);
        let shared = Arc::new(Mutex::new(None));
        let seen = shared.clone();
        let serve_a = {
            let waiting = waiting_a.clone();
            tokio::spawn(async move { serve(&mut a, waiting, |_, _| {}).await })
        };
        let serve_b = tokio::spawn(async move {
            serve(&mut b, waiting_b, move |from, ms| {
                *seen.lock().unwrap() = Some((from, ms));
            })
            .await
        });
        from_b.allow_only(vec![*to_a.ip()]).await.unwrap();
        from_a.allow_only(vec![*to_b.ip()]).await.unwrap();
        let ms = measure(&from_a, &waiting_a, to_b).await;
        sleep(Duration::from_millis(200)).await;
        println!("PING {ms:?} through {to_a} and {to_b}");
        assert!(ms.is_some());
        assert_eq!(*shared.lock().unwrap(), Some((to_a, ms.unwrap())));
        println!("BYTES {}", traffic.sent() + traffic.received());
        serve_a.abort();
        serve_b.abort();
        let nobody = measure(&from_a, &waiting_a, to_b);
        assert_eq!(timeout(Duration::from_secs(4), nobody).await, Ok(None));
    }
}
