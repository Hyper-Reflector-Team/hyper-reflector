import { API_URL } from './serverUrls'
import { parseRecording } from '../match/matchStart'
import type { Auth } from 'firebase/auth'
import type { PlayerMatch } from '../components/profile/types'
import { firebaseConfig } from '../private/firebase'
type TUserTitle = { title: string; bgColor?: string; border?: string; color?: string; [key: string]: any }
import { fetch } from '@tauri-apps/plugin-http';
import type { GameResult } from '../match/matchReport'

const UPLOAD_ATTEMPTS = 3
const UPLOAD_RETRY_MS = 2_000
const UPLOAD_TIMEOUT_MS = 10_000
const MOCK_START_TIMEOUT_MS = 5_000

// await fetch(`${API_URL}/logged-in`, {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({
//         idToken: await auth.currentUser?.getIdToken(),
//         userEmail: auth.currentUser?.email,
//     }),
// });

function checkCurrentAuthState(auth) {
    if (auth.currentUser != null) {
        return true // user is logged in successfully
    }
    console.log('--- access denied ---')
    return false
}

async function addLoggedInUser(auth) {
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            console.log('user attempting login test')
            fetch(`${API_URL}/logged-in`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    userEmail: auth.currentUser.email,
                }),
            })
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function getLoggedInUser(userEmail: string) {
    try {
        const response = await fetch(`${API_URL}/get-logged-in`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                userEmail: userEmail,
            }),
        })

        if (!response.ok) {
            return false
        }

        const data = await response.json()
        return data
    } catch (error) {
        console.log(error)
        console.error(error.message)
    }
}

async function removeLoggedInUser(auth) {
    if (checkCurrentAuthState(auth)) {
        console.log('test')
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        console.log(idToken)
        try {
            fetch(`${API_URL}/log-out`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    userEmail: auth.currentUser.email,
                }),
            }).catch((err) => console.log('error removing user from service.', err))
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function updateUserData(auth, userData) {
    if (!checkCurrentAuthState(auth)) throw new Error('not logged in')
    const idToken = await auth.currentUser.getIdToken()
    const response = await fetch(`${API_URL}/update-user-data`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ idToken, userData }),
    })
    if (!response.ok) throw new Error(`profile update refused with status ${response.status}`)
}

async function getUserData(auth, userId) {
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            const response = await fetch(`${API_URL}/get-user-data`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    userUID: userId,
                }),
            })

            if (!response.ok) {
                return false
            }

            const data = await response.json()
            return data
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function createAccount(auth, name, email) {
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            console.log('trying on main to create account', name, email)
            const response = await fetch(`${API_URL}/create-account`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    name,
                    email,
                }),
            })
            if (!response.ok) {
                const errorPayload = await response.text().catch(() => 'create-account-failed')
                throw new Error(errorPayload || 'create-account-failed')
            }
            return response.json().catch(() => null)
        } catch (error) {
            console.log(error)
            console.error(error.message)
            throw error
        }
    }
}

async function getUserByAuth(auth) {
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            const response = await fetch(`${API_URL}/get-user-auth`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                }),
            })

            if (!response.ok) {
                return false
            }

            const data = await response.json()
            return data
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function autoLogin(refreshToken: string) {
    if (!refreshToken) return
    const response = await fetch(
        `https://securetoken.googleapis.com/v1/token?key=${firebaseConfig.apiKey}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                grant_type: 'refresh_token',
                refresh_token: refreshToken,
            }),
        }
    )
    const decodeJwt = (token: string) => {
        const payload = token.split('.')[1] // Extract payload
        return JSON.parse(atob(payload)) // Decode and parse
    }
    const data = await response.json()
    if (data.id_token) {
        // console.log('Auto-login successful:', data)
        const userInfo = await decodeJwt(data.id_token)
        const loginObject = await getLoggedInUser(userInfo.email).catch((err) =>
            console.log('error checkig if user was loggin in', err)
        )
        // console.log(loginObject)
        return data
    }
}

async function getCustomToken(idToken: string) {
    try {
        const response = await fetch(`${API_URL}/get-custom-token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                idToken: idToken || 'not real',
            }),
        })

        if (!response.ok) {
            return false
        }

        const data = await response.json()
        return data
    } catch (error) {
        console.log(error)
        console.error(error.message)
    }
}

// match related
async function uploadMatchResult(auth, result: GameResult) {
    for (let attempt = 1; attempt <= UPLOAD_ATTEMPTS; attempt++) {
        if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, UPLOAD_RETRY_MS * attempt))
        if (!checkCurrentAuthState(auth)) return
        try {
            const idToken = await auth.currentUser.getIdToken()
            const response = await fetch(`${API_URL}/upload-match`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ idToken, ...result }),
                signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
            })
            if (response.ok) return
            console.error(`match upload refused with status ${response.status}`)
            if (response.status < 500 && response.status !== 429) return
        } catch (error) {
            console.error('match upload failed', error)
        }
    }
}

/** Asks the server to save a mock match. Resolves to null for accounts it doesn't do that for. */
async function startMockMatch(auth: Auth, match: { gameName: string | null; playerSlot: 0 | 1; playerName: string }) {
    if (!auth.currentUser) return null
    try {
        const idToken = await auth.currentUser.getIdToken()
        const response = await fetch(`${API_URL}/start-mock-match`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken, ...match }),
            signal: AbortSignal.timeout(MOCK_START_TIMEOUT_MS),
        })
        if (!response.ok) return null
        const { matchId, ticket, replay } = await response.json()
        return { matchId: String(matchId), ticket: String(ticket), replay: parseRecording(replay) }
    } catch (error) {
        console.error('could not save the mock match', error)
        return null
    }
}

async function postReplayRequest(auth: Auth, route: 'list' | 'file', body: Record<string, unknown>) {
    if (!auth.currentUser) throw new Error('you are not signed in')
    const idToken = await auth.currentUser.getIdToken()
    const response = await fetch(`${API_URL}/replays/${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, ...body }),
    })
    if (response.ok) return response
    const { error } = await response.json().catch(() => ({ error: undefined }))
    throw new Error(error ?? `the server answered with ${response.status}`)
}

async function getReplays(
    auth: Auth,
    options: { query: string; cursor: number | null }
): Promise<{ matches: PlayerMatch[]; nextCursor: number | null }> {
    return (await postReplayRequest(auth, 'list', options)).json()
}

/** Watching counts as a view, downloading doesn't. */
async function getReplayFile(auth: Auth, replayId: number, watch: boolean) {
    const response = await postReplayRequest(auth, 'file', { replayId, watch })
    const views = Number(response.headers.get('x-replay-views')) || 0
    return { bytes: new Uint8Array(await response.arrayBuffer()), views }
}

async function getUserMatches(auth, userId, lastMatchId = null, firstMatchId = null) {
    console.log('last match', lastMatchId)
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            const response = await fetch(`${API_URL}/get-user-matches`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    lastMatchId,
                    userUID: userId,
                    firstMatchId,
                }),
            })

            if (!response.ok) {
                console.log(response)
                return false
            }

            const data = await response.json()
            return data
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function getGlobalSet(auth, userId, matchId = null) {
    console.log('trying to fetch global set')
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            const response = await fetch(`${API_URL}/get-global-set`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    userUID: userId,
                    matchId,
                }),
            })

            if (!response.ok) {
                console.log(response)
                return false
            }

            const data = await response.json()
            return data
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function getGlobalStats(auth, userId) {
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            const response = await fetch(`${API_URL}/get-global-stats`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    userUID: userId,
                }),
            })

            if (!response.ok) {
                console.log(response)
                return false
            }

            const data = await response.json()
            return data
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function getPlayerStats(auth, userId) {
    console.log('trying to fetch player stats')
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            const response = await fetch(`${API_URL}/get-player-stats`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    userUID: userId,
                }),
            })

            if (!response.ok) {
                console.log(response)
                return false
            }

            const data = await response.json()
            return data
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function getAllTitles(auth, userId) {
    console.log('trying to fetch titles')
    if (checkCurrentAuthState(auth)) {
        const idToken = await auth.currentUser.getIdToken().then((res) => res)
        try {
            const response = await fetch(`${API_URL}/get-titles`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    userUID: userId,
                }),
            })

            if (!response.ok) {
                console.log(response)
                return false
            }

            const data = await response.json()
            return data
        } catch (error) {
            console.log(error)
            console.error(error.message)
        }
    }
}

async function getConditionalFlairs(auth) {
    if (!checkCurrentAuthState(auth)) return null
    const idToken = await auth.currentUser.getIdToken().then((res) => res)
    try {
        const response = await fetch(
            `${API_URL}/admin/get-conditional-flairs`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                }),
            }
        )

        if (!response.ok) {
            console.log('getConditionalFlairs failed', response)
            return null
        }

        const data = await response.json()
        return data
    } catch (error) {
        console.log(error)
        console.error(error.message)
    }
}

async function createTitleFlair(auth, flair: TUserTitle) {
    if (!checkCurrentAuthState(auth)) return false
    const idToken = await auth.currentUser.getIdToken().then((res) => res)
    try {
        const response = await fetch(
            `${API_URL}/admin/create-title-flair`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    flair,
                }),
            }
        )
        if (!response.ok) {
            console.log('createTitleFlair failed', response)
            return false
        }
        const data = await response.json()
        return data
    } catch (error) {
        console.log(error)
        console.error(error.message)
        return false
    }
}

async function createConditionalFlair(auth, flair: TUserTitle) {
    if (!checkCurrentAuthState(auth)) return false
    const idToken = await auth.currentUser.getIdToken().then((res) => res)
    try {
        const response = await fetch(
            `${API_URL}/admin/create-conditional-flair`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    flair,
                }),
            }
        )
        if (!response.ok) {
            console.log('createConditionalFlair failed', response)
            return false
        }
        const data = await response.json()
        return data
    } catch (error) {
        console.log(error)
        console.error(error.message)
        return false
    }
}

async function grantConditionalFlair(auth, targetUid: string, flair: TUserTitle) {
    if (!checkCurrentAuthState(auth) || !targetUid) return false
    const idToken = await auth.currentUser.getIdToken().then((res) => res)
    try {
        const response = await fetch(
            `${API_URL}/admin/grant-conditional-flair`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    idToken: idToken || 'not real',
                    targetUid,
                    flair,
                }),
            }
        )
        if (!response.ok) {
            console.log('grantConditionalFlair failed', response)
            return false
        }
        return await response.json()
    } catch (error) {
        console.log(error)
        console.error(error.message)
        return false
    }
}

async function searchUsers(auth, query: string, cursor?: string | null, limit = 25) {
    if (!checkCurrentAuthState(auth)) return
    const idToken = await auth.currentUser.getIdToken().then((res) => res)
    try {
        const response = await fetch(`${API_URL}/search-users`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                idToken: idToken || 'not real',
                query,
                limit,
                cursor,
            }),
        })
        if (!response.ok) {
            return { users: [], nextCursor: null }
        }
        const data = await response.json()
        return data
    } catch (error) {
        console.log(error)
        console.error(error.message)
        return { users: [], nextCursor: null }
    }
}

async function setSidePreference(
    auth,
    params: { opponentUid: string; side: 'player1' | 'player2' }
) {
    if (!checkCurrentAuthState(auth) || !params?.opponentUid) return null
    const idToken = await auth.currentUser.getIdToken().then((res) => res)
    try {
        const response = await fetch(`${API_URL}/mini-game/side-selection`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                idToken: idToken || 'not real',
                opponentUid: params.opponentUid,
                side: params.side,
            }),
        })
        if (!response.ok) {
            return null
        }
        return await response.json()
    } catch (error) {
        console.log(error)
        console.error(error.message)
        return null
    }
}

async function getPlayerTournamentHistory(auth, uid: string, limit = 10, cursor: string | null = null) {
    if (!checkCurrentAuthState(auth)) return { error: 'not-logged-in' }
    try {
        const response = await fetch(`${API_URL}/tournament/player-history`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: await auth.currentUser.getIdToken(), uid, limit, cursor }),
        })
        const data = await response.json()
        return response.ok ? data : { error: data?.error || 'Server error' }
    } catch (error) {
        console.error(error.message)
        return { error: error.message || 'Server error' }
    }
}

async function getLeaderboard(
    auth,
    options: { sortBy?: 'elo' | 'wins'; cursor?: string | null; country?: string | null; limit?: number } = {}
) {
    if (!checkCurrentAuthState(auth)) return
    const { sortBy = 'elo', cursor = null, country = null, limit = 25 } = options
    const idToken = await auth.currentUser.getIdToken().then((res) => res)
    try {
        const response = await fetch(`${API_URL}/get-leaderboard`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                idToken: idToken || 'not real',
                sortBy,
                cursor,
                country,
                limit,
            }),
        })
        if (!response.ok) {
            return { entries: [], nextCursor: null }
        }
        const data = await response.json()
        return data
    } catch (error) {
        console.log(error)
        console.error(error.message)
        return { entries: [], nextCursor: null }
    }
}

export default {
    addLoggedInUser,
    getLoggedInUser,
    removeLoggedInUser,
    autoLogin,
    getCustomToken,
    //profile
    updateUserData,
    createAccount,
    getUserByAuth,
    getUserData,
    getAllTitles,
    createTitleFlair,
    getConditionalFlairs,
    createConditionalFlair,
    grantConditionalFlair,
    getPlayerStats,
    searchUsers,
    getLeaderboard,
    setSidePreference,
    //matches
    uploadMatchResult,
    startMockMatch,
    getReplays,
    getReplayFile,
    getUserMatches,
    getGlobalSet,
    getGlobalStats,
    getPlayerTournamentHistory,
}
