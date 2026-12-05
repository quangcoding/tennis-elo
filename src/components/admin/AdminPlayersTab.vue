<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Player } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { formatDate, getAvatarGradient, getInitials } from '@/services/format'

type SortKey = 'name' | 'elo_desc' | 'elo_asc' | 'matches_desc'

const props = defineProps<{
  players: Player[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: { name: string; initial_score: number }) => Promise<ActionResult<Player>>
  onUpdate: (input: {
    _id: string
    name: string
    initial_score: number
    current_score: number
    matches_played: number
    wins: number
    losses: number
  }) => Promise<ActionResult<Player>>
  onDelete: (id: string) => Promise<ActionResult>
  onNotify: (message: string, type?: 'success' | 'error') => void
}>()

const searchQuery = ref('')
const sortBy = ref<SortKey>('elo_desc')

const showModal = ref(false)
const isEditing = ref(false)
const formError = ref('')
const form = ref({
  _id: '',
  name: '',
  initial_score: 6.0,
  current_score: 6.0,
  matches_played: 0,
  wins: 0,
  losses: 0,
})

const filteredPlayers = computed(() => {
  let list = [...props.players]
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (p) => p.name.toLowerCase().includes(q) || p._id.toLowerCase().includes(q),
    )
  }

  if (sortBy.value === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  else if (sortBy.value === 'elo_desc') list.sort((a, b) => b.current_score - a.current_score)
  else if (sortBy.value === 'elo_asc') list.sort((a, b) => a.current_score - b.current_score)
  else if (sortBy.value === 'matches_desc')
    list.sort((a, b) => b.matches_played - a.matches_played)

  return list
})

const winRate = (p: Player) =>
  p.matches_played > 0 ? Math.round((p.wins / p.matches_played) * 100) : 0

const openCreateModal = () => {
  isEditing.value = false
  formError.value = ''
  form.value = {
    _id: '',
    name: '',
    initial_score: 6.0,
    current_score: 6.0,
    matches_played: 0,
    wins: 0,
    losses: 0,
  }
  showModal.value = true
}

const openEditModal = (player: Player) => {
  isEditing.value = true
  formError.value = ''
  form.value = {
    _id: player._id,
    name: player.name,
    initial_score: player.initial_score,
    current_score: player.current_score,
    matches_played: player.matches_played,
    wins: player.wins,
    losses: player.losses,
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
    props.onNotify(`Đã cập nhật tuyển thủ ${data.name}!`)
    showModal.value = false
  } else {
    const { data, error } = await props.onCreate({
      name: form.value.name,
      initial_score: form.value.initial_score,
    })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify(`Đã thêm tuyển thủ ${data.name}!`)
    showModal.value = false
  }
}

const handleDelete = async (player: Player) => {
  if (props.deletingId !== null || props.isSaving) return
  const msg =
    player.matches_played > 0
      ? `Tuyển thủ ${player.name} đã chơi ${player.matches_played} trận. Xóa sẽ giữ lại tên trong lịch sử trận đấu nhưng bỏ khỏi bảng xếp hạng. Tiếp tục?`
      : `Bạn có chắc chắn muốn xóa tuyển thủ ${player.name}?`
  if (!confirm(msg)) return

  const { deleted, error } = await props.onDelete(player._id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify(`Đã xóa tuyển thủ ${player.name}!`)
}
</script>

<template>
  <div class="space-y-4">
    <!-- Toolbar -->
    <div
      class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
        <div class="relative flex-1 max-w-sm">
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
            placeholder="Tìm theo tên hoặc ID..."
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
          v-model="sortBy"
          class="bg-slate-950 border border-slate-700/80 text-sm font-semibold text-slate-200 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
          <option value="elo_desc">Sắp xếp: Elo cao nhất</option>
          <option value="elo_asc">Sắp xếp: Elo thấp nhất</option>
          <option value="name">Sắp xếp: Tên (A-Z)</option>
          <option value="matches_desc">Sắp xếp: Nhiều trận nhất</option>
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
        <span>Thêm tuyển thủ</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredPlayers.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-400">
      Không tìm thấy tuyển thủ phù hợp.
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">Tuyển thủ</th>
              <th class="py-3.5 px-4 font-bold text-right">Elo gốc</th>
              <th class="py-3.5 px-4 font-bold text-right">Elo hiện tại</th>
              <th class="py-3.5 px-4 font-bold text-center">Trận (T - B)</th>
              <th class="py-3.5 px-4 font-bold text-center">Tỷ lệ</th>
              <th class="py-3.5 px-4 font-bold">Ngày tạo</th>
              <th class="py-3.5 px-4 font-bold text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <tr
              v-for="player in filteredPlayers"
              :key="player._id"
              class="hover:bg-slate-800/35 transition-colors">
              <td class="py-3 px-4">
                <div class="flex items-center gap-3">
                  <div
                    :class="[
                      'w-9 h-9 rounded-full bg-gradient-to-br flex items-center justify-center text-xs font-black text-white uppercase shrink-0',
                      getAvatarGradient(player.name),
                    ]">
                    {{ getInitials(player.name) }}
                  </div>
                  <div class="min-w-0">
                    <p class="font-bold text-slate-100 truncate">{{ player.name }}</p>
                    <p class="text-xs font-mono text-slate-500">{{ player._id }}</p>
                  </div>
                </div>
              </td>
              <td class="py-3 px-4 text-right font-mono text-slate-300">
                {{ player.initial_score.toFixed(2) }}
              </td>
              <td class="py-3 px-4 text-right font-mono font-extrabold text-lime-400">
                {{ player.current_score.toFixed(2) }}
              </td>
              <td class="py-3 px-4 text-center font-mono text-slate-200">
                {{ player.matches_played }}
                <span class="text-xs text-slate-400">
                  (<span class="text-emerald-400">{{ player.wins }}</span>-<span
                    class="text-red-400"
                    >{{ player.losses }}</span
                  >)
                </span>
              </td>
              <td class="py-3 px-4 text-center font-mono text-slate-300">{{ winRate(player) }}%</td>
              <td class="py-3 px-4 text-slate-400 text-xs">{{ formatDate(player.created_at) }}</td>
              <td class="py-3 px-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    @click="openEditModal(player)"
                    :disabled="isSaving || deletingId !== null"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    Sửa
                  </button>
                  <button
                    type="button"
                    @click="handleDelete(player)"
                    :disabled="deletingId !== null || isSaving"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg
                      v-if="deletingId === player._id"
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
                    <span>{{ deletingId === player._id ? 'Đang xóa...' : 'Xóa' }}</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredPlayers.length > 0" class="md:hidden space-y-3">
      <div
        v-for="player in filteredPlayers"
        :key="player._id"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div
              :class="[
                'w-10 h-10 rounded-full bg-gradient-to-br flex items-center justify-center text-xs font-black text-white uppercase shrink-0',
                getAvatarGradient(player.name),
              ]">
              {{ getInitials(player.name) }}
            </div>
            <div class="min-w-0">
              <p class="font-bold text-slate-100 truncate">{{ player.name }}</p>
              <p class="text-xs text-slate-400">
                {{ player.matches_played }} trận ({{ player.wins }}T - {{ player.losses }}B) ·
                {{ winRate(player) }}%
              </p>
            </div>
          </div>
          <div class="text-right shrink-0">
            <span
              class="inline-block px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-sm font-black text-lime-400 border border-lime-500/25">
              {{ player.current_score.toFixed(2) }}
            </span>
            <p class="text-[11px] text-slate-500 mt-0.5">
              Gốc {{ player.initial_score.toFixed(2) }}
            </p>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            @click="openEditModal(player)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            Sửa
          </button>
          <button
            type="button"
            @click="handleDelete(player)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === player._id"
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
            <span>{{ deletingId === player._id ? 'Đang xóa...' : 'Xóa' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Create / Edit Player -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      @click.self="closeModal">
      <div
        class="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 class="text-base font-extrabold text-slate-100">
            {{ isEditing ? 'Sửa thông tin tuyển thủ' : 'Thêm tuyển thủ mới' }}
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

        <form class="p-5 space-y-4" @submit.prevent="handleSubmit">
          <div
            v-if="formError"
            class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
            {{ formError }}
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
              >Họ và tên</label
            >
            <input
              v-model="form.name"
              type="text"
              placeholder="Ví dụ: Nguyễn Văn A"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="grid gap-3" :class="isEditing ? 'grid-cols-2' : 'grid-cols-1'">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Elo ban đầu</label
              >
              <input
                v-model.number="form.initial_score"
                type="number"
                step="0.05"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div v-if="isEditing" class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Elo hiện tại</label
              >
              <input
                v-model.number="form.current_score"
                type="number"
                step="0.01"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>
          </div>

          <div v-if="isEditing" class="grid grid-cols-3 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Số trận</label
              >
              <input
                v-model.number="form.matches_played"
                type="number"
                min="0"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Thắng</label
              >
              <input
                v-model.number="form.wins"
                type="number"
                min="0"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Thua</label
              >
              <input
                v-model.number="form.losses"
                type="number"
                min="0"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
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
                isSaving ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Thêm tuyển thủ'
              }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
