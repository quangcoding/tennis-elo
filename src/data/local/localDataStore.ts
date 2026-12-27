import {
  DEFAULT_PLAYERS,
  LOCAL_STORAGE_ELO_RESETS_KEY,
  LOCAL_STORAGE_MATCHES_KEY,
  LOCAL_STORAGE_PLAYERS_KEY,
  LOCAL_STORAGE_SEASONS_KEY,
  LOCAL_STORAGE_SESSIONS_KEY,
  LOCAL_STORAGE_TOURNAMENTS_KEY,
} from '@/domain/constants'
import type { BatchSession, EloReset, MatchRecord, Player, Season, Tournament } from '@/domain/types'
import type {
  DataStore,
  EloResetRepository,
  MatchRepository,
  PlayerRepository,
  SeasonRepository,
  SessionRepository,
  TournamentRepository,
} from '../types'

// A localStorage-backed DataStore. Kept as a drop-in alternative to the
// Supabase implementation to demonstrate that storage is swappable via DI.

const read = <T>(key: string, fallback: T): T => {
  const raw = localStorage.getItem(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

const write = (key: string, value: unknown) => {
  localStorage.setItem(key, JSON.stringify(value))
}

const players: PlayerRepository = {
  async getAll() {
    const cached = localStorage.getItem(LOCAL_STORAGE_PLAYERS_KEY)
    if (cached) return JSON.parse(cached) as Player[]
    const seeded = structuredClone(DEFAULT_PLAYERS)
    write(LOCAL_STORAGE_PLAYERS_KEY, seeded)
    return seeded
  },

  async saveAll(list) {
    write(LOCAL_STORAGE_PLAYERS_KEY, list)
  },

  async create(player) {
    const list = read<Player[]>(LOCAL_STORAGE_PLAYERS_KEY, [])
    list.push(player)
    write(LOCAL_STORAGE_PLAYERS_KEY, list)
  },

  async update(player) {
    const list = read<Player[]>(LOCAL_STORAGE_PLAYERS_KEY, [])
    const idx = list.findIndex((p) => p._id === player._id)
    if (idx !== -1) list[idx] = player
    write(LOCAL_STORAGE_PLAYERS_KEY, list)
  },

  async updateAvatar(id, avatarUrl) {
    const list = read<Player[]>(LOCAL_STORAGE_PLAYERS_KEY, [])
    const idx = list.findIndex((p) => p._id === id)
    if (idx !== -1 && list[idx]) {
      list[idx] = { ...list[idx], avatar_url: avatarUrl }
      write(LOCAL_STORAGE_PLAYERS_KEY, list)
    }
  },

  async updateProfile(id, profile) {
    const list = read<Player[]>(LOCAL_STORAGE_PLAYERS_KEY, [])
    const idx = list.findIndex((p) => p._id === id)
    if (idx !== -1 && list[idx]) {
      list[idx] = {
        ...list[idx],
        name: profile.name,
        strengths: profile.strengths,
        play_style: profile.play_style,
      }
      write(LOCAL_STORAGE_PLAYERS_KEY, list)
    }
  },

  async remove(id) {
    const list = read<Player[]>(LOCAL_STORAGE_PLAYERS_KEY, [])
    write(
      LOCAL_STORAGE_PLAYERS_KEY,
      list.filter((p) => p._id !== id),
    )
  },
}

const sessions: SessionRepository = {
  async getAll() {
    return read<BatchSession[]>(LOCAL_STORAGE_SESSIONS_KEY, [])
  },

  async add(session) {
    const list = read<BatchSession[]>(LOCAL_STORAGE_SESSIONS_KEY, [])
    list.unshift(session)
    write(LOCAL_STORAGE_SESSIONS_KEY, list)
  },

  async update(session) {
    const list = read<BatchSession[]>(LOCAL_STORAGE_SESSIONS_KEY, [])
    const idx = list.findIndex((s) => s._id === session._id)
    if (idx !== -1) list[idx] = session
    write(LOCAL_STORAGE_SESSIONS_KEY, list)
  },

  async remove(id) {
    const list = read<BatchSession[]>(LOCAL_STORAGE_SESSIONS_KEY, [])
    write(
      LOCAL_STORAGE_SESSIONS_KEY,
      list.filter((s) => s._id !== id),
    )
  },
}

const seasons: SeasonRepository = {
  async getAll() {
    return read<Season[]>(LOCAL_STORAGE_SEASONS_KEY, [])
  },

  async create(season) {
    const list = read<Season[]>(LOCAL_STORAGE_SEASONS_KEY, [])
    list.push(season)
    write(LOCAL_STORAGE_SEASONS_KEY, list)
  },

  async update(season) {
    const list = read<Season[]>(LOCAL_STORAGE_SEASONS_KEY, [])
    const idx = list.findIndex((s) => s._id === season._id)
    if (idx !== -1) list[idx] = season
    write(LOCAL_STORAGE_SEASONS_KEY, list)
  },

  async remove(id) {
    const list = read<Season[]>(LOCAL_STORAGE_SEASONS_KEY, [])
    write(
      LOCAL_STORAGE_SEASONS_KEY,
      list.filter((s) => s._id !== id),
    )
  },
}

const matches: MatchRepository = {
  async getAll() {
    const list = read<MatchRecord[]>(LOCAL_STORAGE_MATCHES_KEY, [])
    return [...list].sort((a, b) => b.played_at.localeCompare(a.played_at))
  },

  async add(match) {
    const list = read<MatchRecord[]>(LOCAL_STORAGE_MATCHES_KEY, [])
    list.unshift(match)
    write(LOCAL_STORAGE_MATCHES_KEY, list)
  },

  async update(match) {
    const list = read<MatchRecord[]>(LOCAL_STORAGE_MATCHES_KEY, [])
    const idx = list.findIndex((m) => m.id === match.id)
    if (idx !== -1) list[idx] = match
    write(LOCAL_STORAGE_MATCHES_KEY, list)
  },

  async remove(id) {
    const list = read<MatchRecord[]>(LOCAL_STORAGE_MATCHES_KEY, [])
    write(
      LOCAL_STORAGE_MATCHES_KEY,
      list.filter((m) => m.id !== id),
    )
  },

  async clearSession(sessionId) {
    const list = read<MatchRecord[]>(LOCAL_STORAGE_MATCHES_KEY, [])
    write(
      LOCAL_STORAGE_MATCHES_KEY,
      list.map((m) => (m.session_id === sessionId ? { ...m, session_id: null } : m)),
    )
  },
}

const tournaments: TournamentRepository = {
  async getAll() {
    const list = read<Tournament[]>(LOCAL_STORAGE_TOURNAMENTS_KEY, [])
    return [...list].sort(
      (a, b) =>
        (b.held_date ?? '').localeCompare(a.held_date ?? '') ||
        (b.created_at ?? '').localeCompare(a.created_at ?? ''),
    )
  },

  async create(tournament) {
    const list = read<Tournament[]>(LOCAL_STORAGE_TOURNAMENTS_KEY, [])
    list.unshift(tournament)
    write(LOCAL_STORAGE_TOURNAMENTS_KEY, list)
  },

  async update(tournament) {
    const list = read<Tournament[]>(LOCAL_STORAGE_TOURNAMENTS_KEY, [])
    const idx = list.findIndex((t) => t._id === tournament._id)
    if (idx !== -1) list[idx] = tournament
    write(LOCAL_STORAGE_TOURNAMENTS_KEY, list)
  },

  async remove(id) {
    const list = read<Tournament[]>(LOCAL_STORAGE_TOURNAMENTS_KEY, [])
    write(
      LOCAL_STORAGE_TOURNAMENTS_KEY,
      list.filter((t) => t._id !== id),
    )
  },
}

const eloResets: EloResetRepository = {
  async getAll() {
    const list = read<EloReset[]>(LOCAL_STORAGE_ELO_RESETS_KEY, [])
    return [...list].sort(
      (a, b) =>
        b.reset_date.localeCompare(a.reset_date) || b.created_at.localeCompare(a.created_at),
    )
  },

  async create(reset) {
    const list = read<EloReset[]>(LOCAL_STORAGE_ELO_RESETS_KEY, [])
    list.unshift(reset)
    write(LOCAL_STORAGE_ELO_RESETS_KEY, list)
  },

  async update(reset) {
    const list = read<EloReset[]>(LOCAL_STORAGE_ELO_RESETS_KEY, [])
    const idx = list.findIndex((r) => r._id === reset._id)
    if (idx !== -1) list[idx] = reset
    write(LOCAL_STORAGE_ELO_RESETS_KEY, list)
  },

  async remove(id) {
    const list = read<EloReset[]>(LOCAL_STORAGE_ELO_RESETS_KEY, [])
    write(
      LOCAL_STORAGE_ELO_RESETS_KEY,
      list.filter((r) => r._id !== id),
    )
  },
}

export const createLocalDataStore = (): DataStore => ({
  players,
  sessions,
  matches,
  seasons,
  tournaments,
  eloResets,
})
