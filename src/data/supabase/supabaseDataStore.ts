import { supabase } from '@/utils/supabase'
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

const players: PlayerRepository = {
  async getAll() {
    const { data, error } = await supabase.from('players').select('*')
    if (error) throw error
    return (data ?? []) as Player[]
  },

  async saveAll(list) {
    if (list.length === 0) return
    const rows = list.map((player) => ({
      _id: player._id,
      name: player.name,
      initial_score: player.initial_score,
      current_score: player.current_score,
      created_at: player.created_at,
      matches_played: player.matches_played,
      wins: player.wins,
      losses: player.losses,
      history: player.history,
    }))
    const { error } = await supabase.from('players').upsert(rows, { onConflict: '_id' })
    if (error) throw error
  },

  async create(player) {
    const { error } = await supabase.from('players').insert([player])
    if (error) throw error
  },

  async update(player) {
    const { error } = await supabase
      .from('players')
      .update({
        name: player.name,
        initial_score: player.initial_score,
        current_score: player.current_score,
        matches_played: player.matches_played,
        wins: player.wins,
        losses: player.losses,
        history: player.history,
      })
      .eq('_id', player._id)
    if (error) throw error
  },

  async updateAvatar(id, avatarUrl) {
    const { error } = await supabase
      .from('players')
      .update({ avatar_url: avatarUrl })
      .eq('_id', id)
    if (error) throw error
  },

  async updateProfile(id, profile) {
    const { error } = await supabase
      .from('players')
      .update({
        name: profile.name,
        strengths: profile.strengths,
        play_style: profile.play_style,
      })
      .eq('_id', id)
    if (error) throw error
  },

  async remove(id) {
    const { error } = await supabase.from('players').delete().eq('_id', id)
    if (error) throw error
  },
}

const sessions: SessionRepository = {
  async getAll() {
    const { data, error } = await supabase.from('sessions').select('*')
    if (error) throw error
    return (data ?? []) as BatchSession[]
  },

  async add(session) {
    const { error } = await supabase.from('sessions').insert([session])
    if (error) throw error
  },

  async update(session) {
    const { error } = await supabase
      .from('sessions')
      .update({
        date: session.date,
        quarter: session.quarter,
        note: session.note,
        season_id: session.season_id,
        changes: session.changes,
      })
      .eq('_id', session._id)
    if (error) throw error
  },

  async remove(id) {
    const { error } = await supabase.from('sessions').delete().eq('_id', id)
    if (error) throw error
  },
}

const seasons: SeasonRepository = {
  async getAll() {
    const { data, error } = await supabase.from('seasons').select('*')
    if (error) throw error
    return (data ?? []) as Season[]
  },

  async create(season) {
    const { error } = await supabase.from('seasons').insert([season])
    if (error) throw error
  },

  async update(season) {
    const { error } = await supabase
      .from('seasons')
      .update({
        name: season.name,
        start_date: season.start_date,
        end_date: season.end_date,
        description: season.description,
      })
      .eq('_id', season._id)
    if (error) throw error
  },

  async remove(id) {
    const { error } = await supabase.from('seasons').delete().eq('_id', id)
    if (error) throw error
  },
}

const matches: MatchRepository = {
  async getAll() {
    const { data, error } = await supabase
      .from('matches')
      .select('*')
      .order('played_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as MatchRecord[]
  },

  async add(match) {
    const { error } = await supabase.from('matches').insert([match])
    if (error) throw error
  },

  async update(match) {
    const { error } = await supabase
      .from('matches')
      .update({
        winner_ids: match.winner_ids,
        winner_names: match.winner_names,
        loser_ids: match.loser_ids,
        loser_names: match.loser_names,
        score: match.score,
        elo_change: match.elo_change,
        played_at: match.played_at,
        session_id: match.session_id,
      })
      .eq('id', match.id)
    if (error) throw error
  },

  async remove(id) {
    const { error } = await supabase.from('matches').delete().eq('id', id)
    if (error) throw error
  },

  async clearSession(sessionId) {
    const { error } = await supabase
      .from('matches')
      .update({ session_id: null })
      .eq('session_id', sessionId)
    if (error) throw error
  },
}

const tournaments: TournamentRepository = {
  async getAll() {
    const { data, error } = await supabase
      .from('tournaments')
      .select('*')
      .order('held_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false, nullsFirst: false })
    if (error) throw error
    return (data ?? []) as Tournament[]
  },

  async create(tournament) {
    const { error } = await supabase.from('tournaments').insert([tournament])
    if (error) throw error
  },

  async update(tournament) {
    const { error } = await supabase
      .from('tournaments')
      .update({
        name: tournament.name,
        held_date: tournament.held_date,
        location: tournament.location,
        type: tournament.type,
        first_place_ids: tournament.first_place_ids,
        first_place_names: tournament.first_place_names,
        second_place_ids: tournament.second_place_ids,
        second_place_names: tournament.second_place_names,
        third_place_ids: tournament.third_place_ids,
        third_place_names: tournament.third_place_names,
        mvp_id: tournament.mvp_id,
        mvp_name: tournament.mvp_name,
      })
      .eq('_id', tournament._id)
    if (error) throw error
  },

  async remove(id) {
    const { error } = await supabase.from('tournaments').delete().eq('_id', id)
    if (error) throw error
  },
}

const eloResets: EloResetRepository = {
  async getAll() {
    const { data, error } = await supabase
      .from('elo_resets')
      .select('*')
      .order('reset_date', { ascending: false })
    if (error) throw error
    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      _id: String(row._id),
      reset_date: String(row.reset_date),
      reset_score: Number(row.reset_score),
      note: typeof row.note === 'string' ? row.note : '',
      created_at: String(row.created_at),
    })) as EloReset[]
  },

  async create(reset) {
    const { error } = await supabase.from('elo_resets').insert([reset])
    if (error) throw error
  },

  async update(reset) {
    const { error } = await supabase
      .from('elo_resets')
      .update({
        reset_date: reset.reset_date,
        reset_score: reset.reset_score,
        note: reset.note,
      })
      .eq('_id', reset._id)
    if (error) throw error
  },

  async remove(id) {
    const { error } = await supabase.from('elo_resets').delete().eq('_id', id)
    if (error) throw error
  },
}

export const createSupabaseDataStore = (): DataStore => ({
  players,
  sessions,
  matches,
  seasons,
  tournaments,
  eloResets,
})
