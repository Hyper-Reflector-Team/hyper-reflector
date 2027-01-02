//! The STUN/TURN message format (RFC 8489 and 8656), limited to what talking to a relay needs.
use hmac::{Hmac, Mac};
use md5::{Digest, Md5};
use sha1::Sha1;
use std::net::{Ipv4Addr, SocketAddrV4};

pub type Id = [u8; 12];

pub const ALLOCATE: u16 = 0x0003;
pub const REFRESH: u16 = 0x0004;
pub const CREATE_PERMISSION: u16 = 0x0008;
pub const CHANNEL_BIND: u16 = 0x0009;
/// Data for and from any player, without a channel.
pub const SEND: u16 = 0x0016;
pub const RECEIVED: u16 = 0x0017;

pub const USERNAME: u16 = 0x0006;
pub const ERROR_CODE: u16 = 0x0009;
pub const CHANNEL_NUMBER: u16 = 0x000c;
pub const LIFETIME: u16 = 0x000d;
pub const PEER_ADDRESS: u16 = 0x0012;
pub const DATA: u16 = 0x0013;
pub const REALM: u16 = 0x0014;
pub const NONCE: u16 = 0x0015;
pub const RELAYED_ADDRESS: u16 = 0x0016;
pub const REQUESTED_TRANSPORT: u16 = 0x0019;
const MESSAGE_INTEGRITY: u16 = 0x0008;

const COOKIE: [u8; 4] = [0x21, 0x12, 0xa4, 0x42];
const HEADER: usize = 20;
const INTEGRITY_SIZE: usize = 24;

fn header(kind: u16, length: usize, id: &Id) -> Vec<u8> {
    let length = (length as u16).to_be_bytes();
    [&kind.to_be_bytes()[..], &length, &COOKIE, id].concat()
}

fn push_attribute(body: &mut Vec<u8>, kind: u16, value: &[u8]) {
    body.extend(kind.to_be_bytes());
    body.extend((value.len() as u16).to_be_bytes());
    body.extend(value);
    body.resize(body.len().next_multiple_of(4), 0);
}

pub fn password_key(username: &str, realm: &[u8], password: &str) -> [u8; 16] {
    Md5::new()
        .chain_update(username)
        .chain_update(":")
        .chain_update(realm)
        .chain_update(":")
        .chain_update(password)
        .finalize()
        .into()
}

/// Signed when there is a key.
pub fn request(kind: u16, id: &Id, attributes: &[(u16, &[u8])], key: Option<&[u8]>) -> Vec<u8> {
    let mut body = Vec::new();
    for (kind, value) in attributes {
        push_attribute(&mut body, *kind, value);
    }
    if let Some(key) = key {
        let mut mac = Hmac::<Sha1>::new_from_slice(key).expect("HMAC takes a key of any length");
        // The signed header already counts the signature itself.
        mac.update(&header(kind, body.len() + INTEGRITY_SIZE, id));
        mac.update(&body);
        let signature = mac.finalize().into_bytes();
        push_attribute(&mut body, MESSAGE_INTEGRITY, &signature);
    }
    let mut message = header(kind, body.len(), id);
    message.extend(body);
    message
}

/// The ID of an answer to one of our requests.
pub fn answer_id(packet: &[u8]) -> Option<Id> {
    let is_answer = packet.len() >= HEADER && packet[0] & 0xc1 == 0x01 && packet[4..8] == COOKIE;
    is_answer.then(|| packet[8..HEADER].try_into().unwrap())
}

pub fn attribute(message: &[u8], wanted: u16) -> Option<&[u8]> {
    let mut rest = message.get(HEADER..)?;
    while rest.len() >= 4 {
        let kind = u16::from_be_bytes([rest[0], rest[1]]);
        let length = u16::from_be_bytes([rest[2], rest[3]]) as usize;
        let value = rest.get(4..4 + length)?;
        if kind == wanted {
            return Some(value);
        }
        rest = rest.get(4 + length.next_multiple_of(4)..)?;
    }
    None
}

/// None when the request succeeded.
pub fn error_code(answer: &[u8]) -> Option<u16> {
    let is_error = answer[0] & 0x01 == 0x01 && answer[1] & 0x10 == 0x10;
    is_error.then(|| match attribute(answer, ERROR_CODE) {
        Some([_, _, hundreds, rest, ..]) => u16::from(hundreds & 7) * 100 + u16::from(*rest),
        _ => 0,
    })
}

pub fn encode_address(address: SocketAddrV4) -> [u8; 8] {
    let port = (address.port() ^ 0x2112).to_be_bytes();
    let ip = address.ip().octets();
    let mut value = [0, 1, port[0], port[1], 0, 0, 0, 0];
    for i in 0..4 {
        value[4 + i] = ip[i] ^ COOKIE[i];
    }
    value
}

pub fn decode_address(value: &[u8]) -> Option<SocketAddrV4> {
    let [_, 1, p0, p1, a, b, c, d] = *value else {
        return None;
    };
    let ip = Ipv4Addr::new(a ^ COOKIE[0], b ^ COOKIE[1], c ^ COOKIE[2], d ^ COOKIE[3]);
    Some(SocketAddrV4::new(ip, u16::from_be_bytes([p0, p1]) ^ 0x2112))
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: Id = [7; 12];

    #[test]
    fn addresses_survive_a_round_trip() {
        // The mapped address from the examples in RFC 5769.
        let address: SocketAddrV4 = "192.0.2.1:32853".parse().unwrap();
        let encoded = encode_address(address);
        assert_eq!(encoded, [0, 1, 0xa1, 0x47, 0xe1, 0x12, 0xa6, 0x43]);
        assert_eq!(decode_address(&encoded), Some(address));
        assert_eq!(decode_address(&encoded[..6]), None);
    }

    #[test]
    fn attributes_are_padded_and_found_again() {
        let message = request(ALLOCATE, &ID, &[(USERNAME, b"abcde"), (NONCE, b"xy")], None);
        assert_eq!(message.len() % 4, 0);
        assert_eq!(attribute(&message, USERNAME), Some(&b"abcde"[..]));
        assert_eq!(attribute(&message, NONCE), Some(&b"xy"[..]));
        assert_eq!(attribute(&message, REALM), None);
        assert_eq!(attribute(&message[..26], USERNAME), None);
    }

    #[test]
    fn reads_answers_and_their_errors() {
        let refused = request(0x0113, &ID, &[(ERROR_CODE, &[0, 0, 4, 37])], None);
        assert_eq!(answer_id(&refused), Some(ID));
        assert_eq!(error_code(&refused), Some(437));
        let accepted = request(0x0103, &ID, &[], None);
        assert_eq!(answer_id(&accepted), Some(ID));
        assert_eq!(error_code(&accepted), None);
        assert_eq!(answer_id(&request(ALLOCATE, &ID, &[], None)), None);
        assert_eq!(answer_id(&accepted[..19]), None);
    }
}
