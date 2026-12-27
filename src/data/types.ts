import type { InjectionKey } from 'vue'
import type { BatchSession, EloReset, MatchRecord, Player, Season, Tournament } from '@/domain/types'

/**
 * Persistence contract for players. Swap the implementation (Supabase, REST,
 * localStorage, ...) without touching views or business logic.
 */
export interface PlayerRepository {
  getAll(): Promise<Player[]>
  /** Persist Elo-related fields for every given player (bulk update). */
  saveAll(players: Player[]): Promise<void>
  create(player: Player): Promise<void>
  update(player: Player): Promise<void>
  updateAvatar(id: string, avatarUrl: string | null): Promise<void>
  updateProfile(
    id: string,
    profile: { name: string; strengths: string | null; play_style: string | null },
  ): Promise<void>
  remove(id: string): Promise<void>
}

export interface SessionRepository {
  getAll(): Promise<BatchSession[]>
  add(session: BatchSession): Promise<void>
  update(session: BatchSession): Promise<void>
  remove(id: string): Promise<void>
}

export interface MatchRepository {
  getAll(): Promise<MatchRecord[]>
  add(match: MatchRecord): Promise<void>
  update(match: MatchRecord): Promise<void>
  remove(id: string): Promise<void>
  /** Detach all matches belonging to a session (`session_id = null`). */
  clearSession(sessionId: string): Promise<void>
}

export interface SeasonRepository {
  getAll(): Promise<Season[]>
  create(season: Season): Promise<void>
  update(season: Season): Promise<void>
  remove(id: string): Promise<void>
}

export interface TournamentRepository {
  getAll(): Promise<Tournament[]>
  create(tournament: Tournament): Promise<void>
  update(tournament: Tournament): Promise<void>
  remove(id: string): Promise<void>
}

export interface EloResetRepository {
  getAll(): Promise<EloReset[]>
  create(reset: EloReset): Promise<void>
  update(reset: EloReset): Promise<void>
  remove(id: string): Promise<void>
}

/** Aggregate root injected into the app. */
export interface DataStore {
  players: PlayerRepository
  sessions: SessionRepository
  matches: MatchRepository
  seasons: SeasonRepository
  tournaments: TournamentRepository
  eloResets: EloResetRepository
}

/** DI token used with Vue's provide/inject. */
export const DataStoreKey: InjectionKey<DataStore> = Symbol('DataStore')
