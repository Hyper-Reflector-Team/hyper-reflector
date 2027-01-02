//! Which kind of adapter the internet connection goes through.
use serde::Serialize;
use std::net::Ipv4Addr;

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(not(windows), allow(dead_code))]
pub enum AdapterKind {
    Wifi,
    Wired,
    /// A VPN, a virtual adapter or something we can't tell.
    Unknown,
}

#[cfg(windows)]
pub fn adapter_towards(ip: Ipv4Addr) -> AdapterKind {
    use windows::Win32::NetworkManagement::IpHelper::{
        GetBestInterface, GetIfEntry2, IF_TYPE_ETHERNET_CSMACD, IF_TYPE_IEEE80211, MIB_IF_ROW2,
    };
    const IS_HARDWARE: u8 = 1;

    let mut index = 0;
    // The address is expected in network byte order.
    let found = unsafe { GetBestInterface(u32::from_ne_bytes(ip.octets()), &mut index) };
    if found != 0 {
        return AdapterKind::Unknown;
    }
    let mut row = MIB_IF_ROW2 {
        InterfaceIndex: index,
        ..Default::default()
    };
    if unsafe { GetIfEntry2(&mut row) }.is_err() {
        return AdapterKind::Unknown;
    }
    let is_hardware = row.InterfaceAndOperStatusFlags._bitfield & IS_HARDWARE != 0;
    match row.Type {
        IF_TYPE_IEEE80211 => AdapterKind::Wifi,
        // VPNs often pretend to be a network card.
        IF_TYPE_ETHERNET_CSMACD if is_hardware => AdapterKind::Wired,
        _ => AdapterKind::Unknown,
    }
}

#[cfg(not(windows))]
pub fn adapter_towards(_ip: Ipv4Addr) -> AdapterKind {
    AdapterKind::Unknown
}
