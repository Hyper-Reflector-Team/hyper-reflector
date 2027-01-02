//! Real matches through Cloudflare. First each app opens its side and the server swaps the two addresses.
//! Then both make sure that packets get through in both directions, and only after that the emulator starts.
use super::{
    forward::{forward, Activity, ANSWER, ASK},
    relay_servers,
    turn::{Login, Messenger, Relay, Traffic},
};
use std::{
    net::{Ipv4Addr, SocketAddr, SocketAddrV4},
    sync::Arc,
    time::Duration,
};
use tauri::State;
use tokio::{
    net::UdpSocket,
    sync::{oneshot, Mutex},
    time::{interval, timeout},
};

const ASK_EVERY: Duration = Duration::from_millis(200);
/// The opponent's app may need a moment longer to get here.
const GREETING_LIMIT: Duration = Duration::from_secs(12);

#[derive(Default)]
pub struct MatchRelay(Mutex<Option<(String, Relay)>>);

impl MatchRelay {
    async fn take(&self, match_id: &str) -> Option<Relay> {
        let mut open = self.0.lock().await;
        let (_, relay) = open.take_if(|(id, _)| id == match_id)?;
        Some(relay)
    }
}

/// Returns where the opponent reaches us.
#[tauri::command]
pub async fn open_match_relay(
    state: State<'_, MatchRelay>,
    match_id: String,
    login: Login,
) -> Result<String, String> {
    *state.0.lock().await = None;
    let servers = relay_servers().await?;
    let relay = Relay::open(&servers, &login, &Arc::new(Traffic::default()))
        .await
        .map_err(|e| e.to_string())?;
    let address = relay.address.to_string();
    *state.0.lock().await = Some((match_id, relay));
    Ok(address)
}

/// For a match that ended before the emulator started.
#[tauri::command]
pub async fn close_match_relay(
    state: State<'_, MatchRelay>,
    match_id: String,
) -> Result<(), String> {
    if let Some(relay) = state.take(&match_id).await {
        relay.close().await;
    }
    Ok(())
}

/// Waits until one of our packets came back from the opponent.
async fn greet(relay: &mut Relay) -> Result<(), String> {
    let exchange = async {
        let mut tick = interval(ASK_EVERY);
        loop {
            tokio::select! {
                _ = tick.tick() => { let _ = relay.send(ASK).await; }
                Some(packet) = relay.packets.recv() => match &packet[..] {
                    ASK => { let _ = relay.send(ANSWER).await; }
                    ANSWER => return,
                    _ => {}
                }
            }
        }
    };
    timeout(GREETING_LIMIT, exchange)
        .await
        .map_err(|_| "no packets from the opponent came through".to_string())
}

/// A match that is being carried. Dropping it ends that and closes the relay.
pub struct Carried {
    /// Where the emulator has to send to.
    pub address: SocketAddr,
    messenger: Messenger,
    _stop: oneshot::Sender<()>,
}

impl Carried {
    /// Logins only last minutes, so a running match needs new ones.
    pub fn messenger(&self) -> Messenger {
        self.messenger.clone()
    }
}

async fn carry(
    mut relay: Relay,
    opponent: &str,
    game_port: u16,
    on_lost: impl FnOnce(String) + Send + 'static,
) -> Result<Carried, String> {
    let opponent: SocketAddrV4 = opponent.parse().map_err(|_| "not a relay address")?;
    relay.connect(opponent).await.map_err(|e| e.to_string())?;
    greet(&mut relay).await?;
    let local = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0))
        .await
        .map_err(|e| e.to_string())?;
    let address = local.local_addr().map_err(|e| e.to_string())?;
    let game = SocketAddr::from((Ipv4Addr::LOCALHOST, game_port));
    let messenger = relay.messenger();
    let (stop, stopped) = oneshot::channel();
    tokio::spawn(async move {
        let failure = relay.failure();
        tokio::select! {
            _ = stopped => {}
            error = failure => on_lost(error.to_string()),
            _ = forward(&mut relay, local, game, Activity::new()) => {}
        }
        relay.close().await;
    });
    Ok(Carried {
        address,
        messenger,
        _stop: stop,
    })
}

impl MatchRelay {
    pub async fn start(
        &self,
        match_id: &str,
        opponent: &str,
        game_port: u16,
        on_lost: impl FnOnce(String) + Send + 'static,
    ) -> Result<Carried, String> {
        let relay = self
            .take(match_id)
            .await
            .ok_or("the relay for this match is not open")?;
        carry(relay, opponent, game_port, on_lost).await
    }
}

#[cfg(test)]
mod tests {
    use super::{super::turn::RelayError, *};

    /// Two players on this PC. Needs LOGIN with a relay login as JSON.
    #[tokio::test]
    #[ignore = "needs the internet"]
    async fn carries_a_match_for_real() {
        let login: Login = serde_json::from_str(&std::env::var("LOGIN").unwrap()).unwrap();
        let servers = relay_servers().await.unwrap();
        let traffic = Arc::new(Traffic::default());
        let a = Relay::open(&servers, &login, &traffic).await.unwrap();
        let b = Relay::open(&servers, &login, &traffic).await.unwrap();
        let (to_a, to_b) = (a.address.to_string(), b.address.to_string());
        let game_a = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).await.unwrap();
        let game_b = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).await.unwrap();
        let (port_a, port_b) = (
            game_a.local_addr().unwrap().port(),
            game_b.local_addr().unwrap().port(),
        );
        // The second player's app is slower.
        let late = async {
            tokio::time::sleep(Duration::from_secs(2)).await;
            carry(b, &to_a, port_b, |_| {}).await
        };
        let (carried_a, carried_b) = tokio::join!(carry(a, &to_b, port_a, |_| {}), late);
        let (carried_a, carried_b) = (carried_a.unwrap(), carried_b.unwrap());
        game_a.connect(carried_a.address).await.unwrap();
        game_b.connect(carried_b.address).await.unwrap();

        let mut buffer = [0u8; 100];
        let mut back = 0;
        for number in 0..60u8 {
            game_a.send(&[7, number]).await.unwrap();
            let wait = Duration::from_millis(500);
            let Ok(Ok(length)) = timeout(wait, game_b.recv(&mut buffer)).await else {
                continue;
            };
            assert_eq!(
                buffer[..length],
                [7, number],
                "the emulator got something else"
            );
            game_b.send(&buffer[..length]).await.unwrap();
            if let Ok(Ok(length)) = timeout(wait, game_a.recv(&mut buffer)).await {
                assert_eq!(buffer[..length], [7, number]);
                back += 1;
            }
        }
        println!("BACK {back} of 60");
        assert!(back >= 58);
        drop(carried_a);
        drop(carried_b);
        tokio::time::sleep(Duration::from_millis(500)).await;
        println!("BYTES {}", traffic.sent() + traffic.received());
    }

    /// Uses about 2.5 MB.
    #[tokio::test]
    #[ignore = "needs the internet and a login"]
    async fn closes_when_flooded() {
        let login = serde_json::from_str::<Login>(&std::env::var("LOGIN").unwrap()).unwrap();
        let servers = relay_servers().await.unwrap();
        let traffic = Arc::new(Traffic::default());
        let mut a = Relay::open(&servers, &login, &traffic).await.unwrap();
        let mut b = Relay::open(&servers, &login, &traffic).await.unwrap();
        let (to_a, to_b) = (a.address, b.address);
        a.connect(to_b).await.unwrap();
        b.connect(to_a).await.unwrap();
        let failure = b.failure();
        for _ in 0..1_200 {
            a.send(&[7; 1_000]).await.unwrap();
            tokio::time::sleep(Duration::from_millis(1)).await;
        }
        let error = timeout(Duration::from_secs(5), failure).await.unwrap();
        assert_eq!(error, RelayError::Flooded);
        assert!(b.close().await, "still open at Cloudflare");
    }

    /// Needs LOGIN with a login for 60 seconds and NEXT with a longer one.
    #[tokio::test]
    #[ignore = "needs the internet and short logins"]
    async fn a_new_login_keeps_it_going() {
        let read = |name| serde_json::from_str::<Login>(&std::env::var(name).unwrap()).unwrap();
        let (login, next) = (read("LOGIN"), read("NEXT"));
        let servers = relay_servers().await.unwrap();
        let traffic = Arc::new(Traffic::default());
        let mut a = Relay::open(&servers, &login, &traffic).await.unwrap();
        let mut b = Relay::open(&servers, &login, &traffic).await.unwrap();
        let (to_a, to_b) = (a.address, b.address);
        a.connect(to_b).await.unwrap();
        b.connect(to_a).await.unwrap();
        for relay in [&a, &b] {
            relay.messenger().renew_login(next.clone()).await.unwrap();
        }
        let mut arrived = 0;
        for number in 0..95u8 {
            a.send(&[number]).await.unwrap();
            let wait = Duration::from_millis(1000);
            if let Ok(Some(packet)) = timeout(wait, b.packets.recv()).await {
                assert_eq!(packet, [number]);
                arrived += 1;
            }
            tokio::time::sleep(Duration::from_millis(1000)).await;
        }
        println!("ARRIVED {arrived} of 95");
        assert!(arrived >= 92);
    }

    #[tokio::test]
    #[ignore = "needs the internet"]
    async fn gives_up_without_an_opponent() {
        let login: Login = serde_json::from_str(&std::env::var("LOGIN").unwrap()).unwrap();
        let servers = relay_servers().await.unwrap();
        let traffic = Arc::new(Traffic::default());
        let a = Relay::open(&servers, &login, &traffic).await.unwrap();
        let b = Relay::open(&servers, &login, &traffic).await.unwrap();
        let result = carry(a, &b.address.to_string(), 7000, |_| {}).await;
        assert!(result.is_err());
        println!("BYTES {}", traffic.sent() + traffic.received());
    }
}
