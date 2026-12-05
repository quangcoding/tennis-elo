<script setup lang="ts">
import { computed, ref } from 'vue'
import { ELO_PER_MATCH, GUEST_NAME, isGuestId, makeGuestId } from '@/domain/constants'
import type { BatchSession, MatchRecord, Player, Season } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { formatDate, formatDateTime, toLocalDateTimeInput } from '@/services/format'

const SCORE_PRESETS = ['6-4', '6-3', '6-2', '6-1', '6-0', '7-5', '7-6']

const props = defineProps<{
  matches: MatchRecord[]
  players: Player[]
  sessions: BatchSession[]
  seasons: Season[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: {
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange?: number
  }) => Promise<ActionResult<MatchRecord>>
  onUpdate: (input: {
    id: string
    winnerIds: string[]
    loserIds: string[]
    score: string
    playedAt: string
    sessionId: string | null
    eloChange: number
  }) => Promise<ActionResult<MatchRecord>>
  onDelete: (id: string) => Promise<ActionResult>
  onNotify: (message: string, type?: 'success' | 'error') => void
}>()

const searchQuery = ref('')
const seasonFilter = ref<string>('all')
const sessionFilter = ref<string>('all')

const showModal = ref(false)
const isEditing = ref(false)
const formError = ref('')
const form = ref({
  id: '',
  winnerIds: [] as string[],
  loserIds: [] as string[],
  score: '6-4',
  playedAt: toLocalDateTimeInput(),
  sessionId: null as string | null,
  eloChange: ELO_PER_MATCH,
})

const sessionMap = computed(() => new Map(props.sessions.map((s) => [s._id, s])))
const sortedSessions = computed(() =>
  [...props.sessions].sort((a, b) => b.date.localeCompare(a.date)),
)

const filteredMatches = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return [...props.matches]
    .filter((m) => {
      if (seasonFilter.value !== 'all') {
        const sess = m.session_id ? sessionMap.value.get(m.session_id) : undefined
        if (seasonFilter.value === 'none') {
          if (sess?.season_id) return false
        } else if (sess?.season_id !== seasonFilter.value) {
          return false
        }
      }
      if (sessionFilter.value === 'none' && m.session_id !== null) return false
      if (
        sessionFilter.value !== 'all' &&
        sessionFilter.value !== 'none' &&
        m.session_id !== sessionFilter.value
      ) {
        return false
      }
      if (!q) return true
      const winners = (m.winner_names?.join(' ') ?? m.winner_name ?? '').toLowerCase()
      const losers = (m.loser_names?.join(' ') ?? m.loser_name ?? '').toLowerCase()
      return (
        winners.includes(q) ||
        losers.includes(q) ||
        m.score.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
      )
    })
    .sort((a, b) => b.played_at.localeCompare(a.played_at))
})

const winnerLabel = (m: MatchRecord) => m.winner_names?.join(' & ') ?? m.winner_name ?? ''
const loserLabel = (m: MatchRecord) => m.loser_names?.join(' & ') ?? m.loser_name ?? ''
const isDoubles = (m: MatchRecord) =>
  (m.winner_ids?.length ?? 1) > 1 || (m.loser_ids?.length ?? 1) > 1

const sessionLabel = (sessionId: string | null) => {
  if (!sessionId) return '—'
  const s = sessionMap.value.get(sessionId)
  return s ? `${formatDate(s.date)} · ${s.note}` : sessionId
}

const getParticipantName = (id: string) =>
  isGuestId(id) ? GUEST_NAME : (props.players.find((p) => p._id === id)?.name ?? id)

const toggleWinner = (id: string) => {
  const idx = form.value.winnerIds.indexOf(id)
  if (idx === -1) {
    if (form.value.winnerIds.length < 2) form.value.winnerIds.push(id)
  } else {
    form.value.winnerIds.splice(idx, 1)
  }
}

const toggleLoser = (id: string) => {
  const idx = form.value.loserIds.indexOf(id)
  if (idx === -1) {
    if (form.value.loserIds.length < 2) form.value.loserIds.push(id)
  } else {
    form.value.loserIds.splice(idx, 1)
  }
}

const addGuestWinner = () => {
  if (form.value.winnerIds.length < 2) form.value.winnerIds.push(makeGuestId())
}

const addGuestLoser = () => {
  if (form.value.loserIds.length < 2) form.value.loserIds.push(makeGuestId())
}

const removeWinner = (id: string) => {
  form.value.winnerIds = form.value.winnerIds.filter((x) => x !== id)
}

const removeLoser = (id: string) => {
  form.value.loserIds = form.value.loserIds.filter((x) => x !== id)
}

const openCreateModal = () => {
  isEditing.value = false
  formError.value = ''
  form.value = {
    id: '',
    winnerIds: [],
    loserIds: [],
    score: '6-4',
    playedAt: toLocalDateTimeInput(),
    sessionId: sortedSessions.value[0]?._id ?? null,
    eloChange: ELO_PER_MATCH,
  }
  showModal.value = true
}

const openEditModal = (match: MatchRecord) => {
  isEditing.value = true
  formError.value = ''
  form.value = {
    id: match.id,
    winnerIds: [...(match.winner_ids ?? (match.winner_id ? [match.winner_id] : []))],
    loserIds: [...(match.loser_ids ?? (match.loser_id ? [match.loser_id] : []))],
    score: match.score,
    playedAt: toLocalDateTimeInput(match.played_at),
    sessionId: match.session_id,
    eloChange: match.elo_change,
  }
  showModal.value = true
}

const closeModal = () => {
  if (props.isSaving) return
  showModal.value = false
}

const handleSubmit = async () => {
  if (props.isSaving) return
  formError.value = ''

  if (isEditing.value) {
    const { data, error } = await props.onUpdate({ ...form.value })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify('Đã cập nhật trận đấu và tính lại Elo!')
    showModal.value = false
  } else {
    const { data, error } = await props.onCreate({
      winnerIds: form.value.winnerIds,
      loserIds: form.value.loserIds,
      score: form.value.score,
      playedAt: form.value.playedAt,
      sessionId: form.value.sessionId,
      eloChange: form.value.eloChange,
    })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify('Đã thêm trận đấu và cập nhật Elo!')
    showModal.value = false
  }
}

const handleDelete = async (match: MatchRecord) => {
  if (props.deletingId !== null || props.isSaving) return
  if (
    !confirm(
      `Xóa trận ${winnerLabel(match)} vs ${loserLabel(match)} (${match.score})? Điểm Elo đã cộng/trừ sẽ được hoàn tác.`,
    )
  )
    return

  const { deleted, error } = await props.onDelete(match.id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify('Đã xóa trận đấu và hoàn tác Elo!')
}
</script>

<template>
  <div class="space-y-4">
    <!-- Toolbar -->
    <div
      class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
        <div class="relative">
          <span
            class="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
            <svg class="w-4 h-4 fill-none stroke-current" stroke-width="2.2" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </span>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Tìm tên người chơi, tỷ số..."
            class="w-full bg-slate-950 text-sm text-slate-100 pl-10 pr-9 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            class="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-200 cursor-pointer"
            aria-label="Xóa tìm kiếm">
            ✕
          </button>
        </div>

        <select
          v-model="seasonFilter"
          class="bg-slate-950 border border-slate-700/80 text-sm font-semibold text-slate-200 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
          <option value="all">Tất cả mùa giải</option>
          <option value="none">Chưa gắn mùa giải</option>
          <option v-for="season in seasons" :key="season._id" :value="season._id">
            {{ season.name }}
          </option>
        </select>

        <select
          v-model="sessionFilter"
          class="bg-slate-950 border border-slate-700/80 text-sm font-semibold text-slate-200 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
          <option value="all">Tất cả buổi chơi</option>
          <option value="none">Chưa gắn buổi chơi</option>
          <option v-for="s in sortedSessions" :key="s._id" :value="s._id">
            {{ formatDate(s.date) }} · {{ s.note }}
          </option>
        </select>
      </div>

      <button
        type="button"
        @click="openCreateModal"
        :disabled="isSaving || deletingId !== null"
        class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0">
        <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.6" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        <span>Thêm trận đấu</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredMatches.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-400">
      Không tìm thấy trận đấu phù hợp.
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">Thời gian</th>
              <th class="py-3.5 px-4 font-bold text-center">Loại</th>
              <th class="py-3.5 px-4 font-bold">Đội thắng</th>
              <th class="py-3.5 px-4 font-bold">Đội thua</th>
              <th class="py-3.5 px-4 font-bold text-center">Tỷ số</th>
              <th class="py-3.5 px-4 font-bold text-center">Elo</th>
              <th class="py-3.5 px-4 font-bold">Buổi chơi</th>
              <th class="py-3.5 px-4 font-bold text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <tr
              v-for="match in filteredMatches"
              :key="match.id"
              class="hover:bg-slate-800/35 transition-colors">
              <td class="py-3 px-4 text-xs text-slate-300 whitespace-nowrap font-mono">
                {{ formatDateTime(match.played_at) }}
              </td>
              <td class="py-3 px-4 text-center">
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                  :class="
                    isDoubles(match)
                      ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                      : 'bg-lime-500/15 border-lime-500/30 text-lime-300'
                  ">
                  {{ isDoubles(match) ? 'Đôi' : 'Đơn' }}
                </span>
              </td>
              <td class="py-3 px-4 font-bold text-emerald-400">{{ winnerLabel(match) }}</td>
              <td class="py-3 px-4 font-semibold text-red-400">{{ loserLabel(match) }}</td>
              <td class="py-3 px-4 text-center">
                <span
                  class="inline-block px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-xs font-black text-lime-400 border border-lime-500/20">
                  {{ match.score }}
                </span>
              </td>
              <td class="py-3 px-4 text-center font-mono text-xs text-slate-300">
                ±{{ match.elo_change.toFixed(2) }}
              </td>
              <td class="py-3 px-4 text-xs text-slate-400 max-w-[180px] truncate">
                {{ sessionLabel(match.session_id) }}
              </td>
              <td class="py-3 px-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    @click="openEditModal(match)"
                    :disabled="isSaving || deletingId !== null"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    Sửa
                  </button>
                  <button
                    type="button"
                    @click="handleDelete(match)"
                    :disabled="deletingId !== null || isSaving"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg
                      v-if="deletingId === match.id"
                      class="w-3.5 h-3.5 animate-spin"
                      fill="none"
                      viewBox="0 0 24 24">
                      <circle
                        class="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        stroke-width="4" />
                      <path
                        class="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>{{ deletingId === match.id ? 'Đang xóa...' : 'Xóa' }}</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredMatches.length > 0" class="md:hidden space-y-3">
      <div
        v-for="match in filteredMatches"
        :key="match.id"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="space-y-1 min-w-0">
            <p class="text-sm font-bold text-emerald-400 truncate">W: {{ winnerLabel(match) }}</p>
            <p class="text-sm font-semibold text-red-400 truncate">L: {{ loserLabel(match) }}</p>
          </div>
          <div class="text-right shrink-0">
            <span
              class="inline-block px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-xs font-black text-lime-400 border border-lime-500/20">
              {{ match.score }}
            </span>
            <p class="text-[11px] font-mono text-slate-400 mt-1">
              ±{{ match.elo_change.toFixed(2) }}
            </p>
          </div>
        </div>
        <div class="flex items-center justify-between text-xs text-slate-400">
          <span>{{ formatDateTime(match.played_at) }}</span>
          <span>{{ isDoubles(match) ? 'Đánh đôi' : 'Đánh đơn' }}</span>
        </div>
        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            @click="openEditModal(match)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            Sửa
          </button>
          <button
            type="button"
            @click="handleDelete(match)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === match.id"
              class="w-3.5 h-3.5 animate-spin"
              fill="none"
              viewBox="0 0 24 24">
              <circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4" />
              <path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span>{{ deletingId === match.id ? 'Đang xóa...' : 'Xóa' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Create / Edit Match -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      @click.self="closeModal">
      <div
        class="w-full max-w-xl max-h-[92vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h3 class="text-base font-extrabold text-slate-100">
            {{ isEditing ? 'Sửa trận đấu (tự động tính lại Elo)' : 'Thêm trận đấu mới' }}
          </h3>
          <button
            type="button"
            @click="closeModal"
            :disabled="isSaving"
            class="w-8 h-8 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-50"
            aria-label="Đóng">
            ✕
          </button>
        </div>

        <form class="p-5 space-y-4 overflow-y-auto" @submit.prevent="handleSubmit">
          <div
            v-if="formError"
            class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
            {{ formError }}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Thời gian thi đấu</label
              >
              <input
                v-model="form.playedAt"
                type="datetime-local"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Buổi chơi</label
              >
              <select
                v-model="form.sessionId"
                class="w-full bg-slate-950 border border-slate-700/80 text-sm font-medium text-slate-100 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
                <option :value="null">Không gắn buổi chơi</option>
                <option v-for="s in sortedSessions" :key="s._id" :value="s._id">
                  {{ formatDate(s.date) }} · {{ s.note }}
                </option>
              </select>
            </div>
          </div>

          <!-- Winners -->
          <div class="space-y-2">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
              Đội Thắng <span class="text-slate-500 normal-case">(chọn 1–2 người)</span>
            </label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="p in players"
                :key="`w-${p._id}`"
                type="button"
                @click="toggleWinner(p._id)"
                :disabled="form.loserIds.includes(p._id)"
                class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                :class="
                  form.winnerIds.includes(p._id)
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                    : 'bg-slate-950 border-slate-700/80 text-slate-300 hover:border-slate-500'
                ">
                {{ p.name }}
              </button>

              <span
                v-for="gid in form.winnerIds.filter((id) => isGuestId(id))"
                :key="gid"
                class="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-xl border text-xs font-bold bg-emerald-500/20 border-emerald-500/50 text-emerald-200">
                <span>Vãng lai</span>
                <button
                  type="button"
                  @click="removeWinner(gid)"
                  class="px-1 text-emerald-300 hover:text-white cursor-pointer">
                  ✕
                </button>
              </span>

              <button
                v-if="form.winnerIds.length < 2"
                type="button"
                @click="addGuestWinner"
                class="px-3 py-1.5 rounded-xl border border-dashed border-slate-600 text-xs font-bold text-slate-300 hover:border-lime-500/60 hover:text-lime-400 cursor-pointer">
                + Vãng lai
              </button>
            </div>
            <p v-if="form.winnerIds.length > 0" class="text-xs text-emerald-400 font-semibold">
              Đã chọn: {{ form.winnerIds.map(getParticipantName).join(' & ') }}
            </p>
          </div>

          <!-- Losers -->
          <div class="space-y-2">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
              Đội Thua <span class="text-slate-500 normal-case">(chọn 1–2 người)</span>
            </label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="p in players"
                :key="`l-${p._id}`"
                type="button"
                @click="toggleLoser(p._id)"
                :disabled="form.winnerIds.includes(p._id)"
                class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                :class="
                  form.loserIds.includes(p._id)
                    ? 'bg-red-500/20 border-red-500/50 text-red-200'
                    : 'bg-slate-950 border-slate-700/80 text-slate-300 hover:border-slate-500'
                ">
                {{ p.name }}
              </button>

              <span
                v-for="gid in form.loserIds.filter((id) => isGuestId(id))"
                :key="gid"
                class="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-xl border text-xs font-bold bg-red-500/20 border-red-500/50 text-red-200">
                <span>Vãng lai</span>
                <button
                  type="button"
                  @click="removeLoser(gid)"
                  class="px-1 text-red-300 hover:text-white cursor-pointer">
                  ✕
                </button>
              </span>

              <button
                v-if="form.loserIds.length < 2"
                type="button"
                @click="addGuestLoser"
                class="px-3 py-1.5 rounded-xl border border-dashed border-slate-600 text-xs font-bold text-slate-300 hover:border-red-500/60 hover:text-red-400 cursor-pointer">
                + Vãng lai
              </button>
            </div>
            <p v-if="form.loserIds.length > 0" class="text-xs text-red-400 font-semibold">
              Đã chọn: {{ form.loserIds.map(getParticipantName).join(' & ') }}
            </p>
          </div>

          <!-- Score & Elo Change -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Tỷ số</label
              >
              <div class="flex flex-wrap gap-1.5 mb-1.5">
                <button
                  v-for="sc in SCORE_PRESETS"
                  :key="sc"
                  type="button"
                  @click="form.score = sc"
                  class="px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer"
                  :class="
                    form.score === sc
                      ? 'bg-lime-500 border-lime-500 text-slate-950'
                      : 'bg-slate-950 border-slate-700/80 text-slate-300'
                  ">
                  {{ sc }}
                </button>
              </div>
              <input
                v-model="form.score"
                type="text"
                placeholder="VD: 6-4"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Điểm Elo cộng/trừ</label
              >
              <input
                v-model.number="form.eloChange"
                type="number"
                step="0.05"
                min="0"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
              <p class="text-[11px] text-slate-500">Mặc định hệ thống là {{ ELO_PER_MATCH }}</p>
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              @click="closeModal"
              :disabled="isSaving"
              class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-bold cursor-pointer disabled:opacity-50">
              Hủy
            </button>
            <button
              type="submit"
              :disabled="isSaving"
              class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">
              <svg v-if="isSaving" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle
                  class="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  stroke-width="4" />
                <path
                  class="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>{{
                isSaving ? 'Đang lưu...' : isEditing ? 'Lưu & tính lại Elo' : 'Thêm trận đấu'
              }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
