import keys from '../private/keys'

const SERVER_DOMAIN = 'server.hyper-reflector.com'

// Only a server on this computer is reached without encryption.
const isLocalServer = ['127.0.0.1', 'localhost'].includes(keys.COTURN_IP)

export const API_URL = isLocalServer ? `http://${keys.COTURN_IP}:${keys.API_PORT}` : `https://${SERVER_DOMAIN}`
export const SIGNAL_URL = isLocalServer
  ? `ws://${keys.COTURN_IP}:${keys.SIGNAL_PORT ?? '3004'}`
  : `wss://${SERVER_DOMAIN}/ws`
