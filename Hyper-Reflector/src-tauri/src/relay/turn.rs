//! One player's place on Cloudflare's relay. Packets sent here leave from an address at Cloudflare, so the
//! opponent never learns where they really came from.
use super::stun::{self, Id};
use std::{
    collections::HashMap,
    fmt,
    net::{Ipv4Addr, SocketAddr, SocketAddrV4},
    sync::{
        atomic::{AtomicU64, Ordering::Relaxed},
        Arc, Mutex,
    },
    time::Duration,
};
use tokio::{
    net::UdpSocket,
    sync::{mpsc, oneshot, watch},
    task::JoinHandle,
    time::{sleep, timeout, Instant},
};

const CHANNEL: u16 = 0x4000;
const UDP: [u8; 4] = [17, 0, 0, 0];
const PACKET_OVERHEAD: u64 = 28; // IP and UDP headers
const SEND_TRIES: u32 = 4;
const ANSWER_TIMEOUT: Duration = Duration::from_millis(500);
const LIFETIME_SECONDS: u32 = 600;
// The relay forgets the opponent after 5 minutes without a renewal.
const RENEW_EVERY: Duration = Duration::from_secs(150);
const RENEW_RETRY: Duration = Duration::from_secs(10);
const RENEW_DEADLINE: Duration = Duration::from_secs(290);
const WAITING_PACKETS: usize = 256;
const ADDRESSES_PER_REQUEST: usize = 20;

#[derive(Debug, Clone, PartialEq)]
pub enum RelayError {
    Silent,
    Refused(u16),
    Broken(String),
    Flooded,
}

impl RelayError {
    /// Another port gets around a blocked port, and around 437, which means this one was used before.
    fn is_worth_another_port(&self) -> bool {
        !matches!(self, Self::Refused(code) if *code != 437)
    }
}

impl fmt::Display for RelayError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Silent => write!(f, "the relay did not answer"),
            Self::Refused(401) => write!(f, "the relay did not accept the login"),
            Self::Refused(code) => write!(f, "the relay refused with code {code}"),
            Self::Flooded => write!(f, "someone sent far too much data"),
            Self::Broken(reason) => write!(f, "the relay connection broke: {reason}"),
        }
    }
}

impl From<std::io::Error> for RelayError {
    fn from(error: std::io::Error) -> Self {
        Self::Broken(error.to_string())
    }
}

#[derive(Clone, serde::Deserialize)]
pub struct Login {
    pub username: String,
    pub credential: String,
}

/// Bytes to and from the relay, shared between connections that should be counted together.
#[derive(Default)]
pub struct Traffic {
    sent: AtomicU64,
    received: AtomicU64,
}

impl Traffic {
    pub fn sent(&self) -> u64 {
        self.sent.load(Relaxed)
    }

    /// The part Cloudflare charges for.
    pub fn received(&self) -> u64 {
        self.received.load(Relaxed)
    }
}

#[derive(Default, Clone)]
struct Session {
    realm: Vec<u8>,
    nonce: Vec<u8>,
}

struct Connection {
    socket: UdpSocket,
    login: Mutex<Login>,
    session: Mutex<Session>,
    waiting: Mutex<HashMap<Id, oneshot::Sender<Vec<u8>>>>,
    traffic: Arc<Traffic>,
    opponent: Mutex<Option<SocketAddrV4>>,
    allowed: Mutex<Vec<Ipv4Addr>>,
}

impl Connection {
    async fn send(&self, packet: &[u8]) -> std::io::Result<()> {
        self.socket.send(packet).await?;
        self.traffic
            .sent
            .fetch_add(packet.len() as u64 + PACKET_OVERHEAD, Relaxed);
        Ok(())
    }

    async fn exchange(&self, id: Id, message: &[u8]) -> Result<Vec<u8>, RelayError> {
        let (sender, mut answer) = oneshot::channel();
        self.waiting.lock().unwrap().insert(id, sender);
        let mut result = Err(RelayError::Silent);
        for _ in 0..SEND_TRIES {
            if let Err(error) = self.send(message).await {
                result = Err(error.into());
            }
            if let Ok(Ok(found)) = timeout(ANSWER_TIMEOUT, &mut answer).await {
                result = Ok(found);
                break;
            }
        }
        self.waiting.lock().unwrap().remove(&id);
        result
    }

    async fn request(&self, kind: u16, extra: &[(u16, &[u8])]) -> Result<Vec<u8>, RelayError> {
        let mut last = RelayError::Silent;
        for _ in 0..3 {
            let session = self.session.lock().unwrap().clone();
            let is_signed = !session.nonce.is_empty();
            let Login {
                username,
                credential,
            } = self.login.lock().unwrap().clone();
            let mut attributes = extra.to_vec();
            let key = stun::password_key(&username, &session.realm, &credential);
            if is_signed {
                attributes.push((stun::USERNAME, username.as_bytes()));
                attributes.push((stun::REALM, &session.realm));
                attributes.push((stun::NONCE, &session.nonce));
            }
            let mut id: Id = [0; 12];
            getrandom::fill(&mut id).map_err(|e| RelayError::Broken(e.to_string()))?;
            let message = stun::request(kind, &id, &attributes, is_signed.then_some(&key[..]));
            let answer = self.exchange(id, &message).await?;
            let Some(code) = stun::error_code(&answer) else {
                return Ok(answer);
            };
            last = RelayError::Refused(code);
            // The first request always fails this way, to hand out what the next one is signed with.
            if code != 438 && (code != 401 || is_signed) {
                break;
            }
            let mut session = self.session.lock().unwrap();
            if let Some(realm) = stun::attribute(&answer, stun::REALM) {
                session.realm = realm.to_vec();
            }
            if let Some(nonce) = stun::attribute(&answer, stun::NONCE) {
                session.nonce = nonce.to_vec();
            }
        }
        Err(last)
    }

    async fn renew(&self) -> Result<(), RelayError> {
        let lifetime = LIFETIME_SECONDS.to_be_bytes();
        self.request(stun::REFRESH, &[(stun::LIFETIME, &lifetime)])
            .await?;
        let opponent = *self.opponent.lock().unwrap();
        if let Some(opponent) = opponent {
            self.bind(opponent).await?;
        }
        let allowed = self.allowed.lock().unwrap().clone();
        self.permit(&allowed).await
    }

    /// Lets packets from these addresses through to us.
    async fn permit(&self, addresses: &[Ipv4Addr]) -> Result<(), RelayError> {
        for group in addresses.chunks(ADDRESSES_PER_REQUEST) {
            let encoded: Vec<_> = group
                .iter()
                .map(|ip| stun::encode_address(SocketAddrV4::new(*ip, 0)))
                .collect();
            let attributes: Vec<_> = encoded
                .iter()
                .map(|address| (stun::PEER_ADDRESS, &address[..]))
                .collect();
            self.request(stun::CREATE_PERMISSION, &attributes).await?;
        }
        Ok(())
    }

    async fn keep_open(&self) -> RelayError {
        let mut renewed = Instant::now();
        loop {
            sleep(RENEW_EVERY).await;
            while let Err(error) = self.renew().await {
                if renewed.elapsed() > RENEW_DEADLINE {
                    return error;
                }
                sleep(RENEW_RETRY).await;
            }
            renewed = Instant::now();
        }
    }

    async fn bind(&self, peer: SocketAddrV4) -> Result<(), RelayError> {
        let channel = [CHANNEL.to_be_bytes(), [0, 0]].concat();
        let address = stun::encode_address(peer);
        let attributes = [
            (stun::CHANNEL_NUMBER, &channel[..]),
            (stun::PEER_ADDRESS, &address[..]),
        ];
        self.request(stun::CHANNEL_BIND, &attributes).await?;
        Ok(())
    }

    /// Everything that arrives counts as our data, so `on_flood` is told when it is far more than we ever ask for.
    /// It keeps reading after that, since closing at Cloudflare needs its answers.
    async fn receive(
        &self,
        packets: mpsc::Sender<Vec<u8>>,
        messages: mpsc::Sender<(SocketAddrV4, Vec<u8>)>,
        on_flood: impl Fn(),
    ) {
        let mut buffer = vec![0u8; 4096];
        let mut flood = Flood::new();
        loop {
            let Ok(length) = self.socket.recv(&mut buffer).await else {
                // Windows reports an unreachable address here, and it can pass.
                sleep(Duration::from_millis(20)).await;
                continue;
            };
            self.traffic
                .received
                .fetch_add(length as u64 + PACKET_OVERHEAD, Relaxed);
            if flood.is_too_much(length as u64 + PACKET_OVERHEAD) {
                on_flood();
            }
            let packet = &buffer[..length];
            if let Some(data) = channel_data(packet) {
                let _ = packets.try_send(data.to_vec());
            } else if let Some(message) = received_message(packet) {
                let _ = messages.try_send(message);
            } else if let Some(id) = stun::answer_id(packet) {
                if let Some(waiting) = self.waiting.lock().unwrap().remove(&id) {
                    let _ = waiting.send(packet.to_vec());
                }
            }
        }
    }
}

/// A match needs about 5 kB a second, and a full lobby measuring us at once about 100 kB in total.
const FLOOD_BYTES: u64 = 1_000_000;
const FLOOD_WINDOW: Duration = Duration::from_secs(10);

struct Flood {
    bytes: u64,
    since: Instant,
}

impl Flood {
    fn new() -> Self {
        Self {
            bytes: 0,
            since: Instant::now(),
        }
    }

    fn is_too_much(&mut self, bytes: u64) -> bool {
        if self.since.elapsed() > FLOOD_WINDOW {
            *self = Self::new();
        }
        self.bytes += bytes;
        self.bytes > FLOOD_BYTES
    }
}

fn channel_data(packet: &[u8]) -> Option<&[u8]> {
    if packet.len() < 4 || packet[..2] != CHANNEL.to_be_bytes() {
        return None;
    }
    let length = u16::from_be_bytes([packet[2], packet[3]]) as usize;
    packet.get(4..4 + length)
}

fn received_message(packet: &[u8]) -> Option<(SocketAddrV4, Vec<u8>)> {
    if packet.len() < 20 || packet[..2] != stun::RECEIVED.to_be_bytes() {
        return None;
    }
    let from = stun::decode_address(stun::attribute(packet, stun::PEER_ADDRESS)?)?;
    Some((from, stun::attribute(packet, stun::DATA)?.to_vec()))
}

/// Sends to players other than the opponent. They have to be allowed first, and so do we on their side.
#[derive(Clone)]
pub struct Messenger(Arc<Connection>);

impl Messenger {
    pub async fn send(&self, to: SocketAddrV4, data: &[u8]) -> std::io::Result<()> {
        let mut id: Id = [0; 12];
        let _ = getrandom::fill(&mut id);
        let address = stun::encode_address(to);
        let attributes = [(stun::PEER_ADDRESS, &address[..]), (stun::DATA, data)];
        self.0
            .send(&stun::request(stun::SEND, &id, &attributes, None))
            .await
    }

    /// Logins only last minutes. The connection goes on with the new one, without a gap.
    pub async fn renew_login(&self, login: Login) -> Result<(), RelayError> {
        *self.0.login.lock().unwrap() = login;
        self.0.renew().await
    }

    /// Replaces who may send to us. Addresses left out stop working within 5 minutes.
    pub async fn allow_only(&self, addresses: Vec<Ipv4Addr>) -> Result<(), RelayError> {
        let new: Vec<_> = {
            let mut allowed = self.0.allowed.lock().unwrap();
            let previous = std::mem::replace(&mut *allowed, addresses.clone());
            addresses
                .into_iter()
                .filter(|ip| !previous.contains(ip))
                .collect()
        };
        let result = self.0.permit(&new).await;
        if result.is_err() {
            self.0
                .allowed
                .lock()
                .unwrap()
                .retain(|ip| !new.contains(ip));
        }
        result
    }
}

pub struct Relay {
    /// Where the opponent's relay has to send to.
    pub address: SocketAddrV4,
    pub server: SocketAddr,
    /// From the opponent.
    pub packets: mpsc::Receiver<Vec<u8>>,
    /// From anyone else who is allowed.
    pub messages: mpsc::Receiver<(SocketAddrV4, Vec<u8>)>,
    connection: Arc<Connection>,
    failed: watch::Receiver<Option<RelayError>>,
    tasks: Vec<JoinHandle<()>>,
}

impl Relay {
    /// Tries the servers in order until one gives us an address.
    pub async fn open(
        servers: &[SocketAddr],
        login: &Login,
        traffic: &Arc<Traffic>,
    ) -> Result<Self, RelayError> {
        let mut last = RelayError::Silent;
        for server in servers {
            match Self::open_at(*server, login, traffic).await {
                Ok(relay) => return Ok(relay),
                Err(error) if error.is_worth_another_port() => last = error,
                Err(error) => return Err(error),
            }
        }
        Err(last)
    }

    async fn open_at(
        server: SocketAddr,
        login: &Login,
        traffic: &Arc<Traffic>,
    ) -> Result<Self, RelayError> {
        let socket = UdpSocket::bind("0.0.0.0:0").await?;
        socket.connect(server).await?;
        let connection = Arc::new(Connection {
            socket,
            login: Mutex::new(login.clone()),
            session: Mutex::default(),
            waiting: Mutex::default(),
            traffic: traffic.clone(),
            opponent: Mutex::default(),
            allowed: Mutex::default(),
        });
        let (packet_sender, packets) = mpsc::channel(WAITING_PACKETS);
        let (message_sender, messages) = mpsc::channel(WAITING_PACKETS);
        let (report_failure, failed) = watch::channel(None);
        let report_failure = Arc::new(report_failure);
        let report_flood = report_failure.clone();
        let receiver = connection.clone();
        let mut relay = Self {
            address: SocketAddrV4::new([0, 0, 0, 0].into(), 0),
            server,
            packets,
            messages,
            connection,
            failed,
            tasks: vec![tokio::spawn(async move {
                let on_flood = || {
                    let _ = report_flood.send(Some(RelayError::Flooded));
                };
                receiver
                    .receive(packet_sender, message_sender, on_flood)
                    .await
            })],
        };
        let answer = relay
            .connection
            .request(stun::ALLOCATE, &[(stun::REQUESTED_TRANSPORT, &UDP)])
            .await?;
        relay.address = stun::attribute(&answer, stun::RELAYED_ADDRESS)
            .and_then(stun::decode_address)
            .ok_or_else(|| RelayError::Broken("it gave no address".into()))?;
        let connection = relay.connection.clone();
        relay.tasks.push(tokio::spawn(async move {
            let error = connection.keep_open().await;
            let _ = report_failure.send(Some(error));
        }));
        Ok(relay)
    }

    /// Points the relay at the opponent.
    pub async fn connect(&mut self, peer: SocketAddrV4) -> Result<(), RelayError> {
        self.connection.bind(peer).await?;
        *self.connection.opponent.lock().unwrap() = Some(peer);
        Ok(())
    }

    pub fn messenger(&self) -> Messenger {
        Messenger(self.connection.clone())
    }

    pub async fn send(&self, data: &[u8]) -> std::io::Result<()> {
        let header = [CHANNEL.to_be_bytes(), (data.len() as u16).to_be_bytes()].concat();
        self.connection.send(&[&header[..], data].concat()).await
    }

    /// Resolves when the relay could not be kept open.
    pub fn failure(&self) -> impl std::future::Future<Output = RelayError> + Send + 'static {
        let mut failed = self.failed.clone();
        async move {
            let found = failed
                .wait_for(Option::is_some)
                .await
                .map(|error| error.clone());
            match found {
                Ok(error) => error.unwrap_or(RelayError::Silent),
                Err(_) => std::future::pending().await,
            }
        }
    }

    /// True once Cloudflare confirmed it.
    pub async fn close(self) -> bool {
        let now = 0u32.to_be_bytes();
        let attributes = [(stun::LIFETIME, &now[..])];
        let goodbye = self.connection.request(stun::REFRESH, &attributes);
        matches!(timeout(ANSWER_TIMEOUT * 2, goodbye).await, Ok(Ok(_)))
    }
}

impl Drop for Relay {
    fn drop(&mut self) {
        for task in &self.tasks {
            task.abort();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn notices_a_flood() {
        let mut flood = Flood::new();
        assert!(!(0..900).any(|_| flood.is_too_much(1_000)));
        assert!((0..200).any(|_| flood.is_too_much(1_000)));
    }

    #[test]
    fn only_takes_whole_packets_from_the_opponent() {
        assert_eq!(channel_data(&[0x40, 0, 0, 2, 8, 9]), Some(&[8, 9][..]));
        assert_eq!(
            channel_data(&[0x40, 0, 0, 2, 8, 9, 0, 0]),
            Some(&[8, 9][..])
        );
        assert_eq!(channel_data(&[0x40, 0, 0, 3, 8, 9]), None);
        assert_eq!(channel_data(&[0x40, 1, 0, 2, 8, 9]), None);
        assert_eq!(channel_data(&[0x40, 0, 0]), None);
    }

    #[test]
    fn reads_messages_with_their_sender() {
        let from: SocketAddrV4 = "192.0.2.1:5000".parse().unwrap();
        let address = stun::encode_address(from);
        let attributes = [
            (stun::PEER_ADDRESS, &address[..]),
            (stun::DATA, &b"hello"[..]),
        ];
        let packet = stun::request(stun::RECEIVED, &[1; 12], &attributes, None);
        assert_eq!(received_message(&packet), Some((from, b"hello".to_vec())));
        assert_eq!(received_message(&packet[..30]), None);
        let sent = stun::request(stun::SEND, &[1; 12], &attributes, None);
        assert_eq!(received_message(&sent), None);
    }

    #[test]
    fn a_wrong_login_is_not_retried_elsewhere() {
        assert!(!RelayError::Refused(401).is_worth_another_port());
        assert!(RelayError::Refused(437).is_worth_another_port());
        assert!(RelayError::Silent.is_worth_another_port());
    }
}
