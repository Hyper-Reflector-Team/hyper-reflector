import { fetch } from '@tauri-apps/plugin-http'
import { createOnlineTournaments } from '../tournaments/onlineTournaments'
import { auth } from '../utils/firebase'
import { API_URL } from './serverUrls'

export const onlineTournaments = createOnlineTournaments({
  fetch,
  apiUrl: API_URL,
  getIdToken: async () => auth.currentUser?.getIdToken(),
})
