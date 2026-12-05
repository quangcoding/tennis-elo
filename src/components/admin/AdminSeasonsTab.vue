<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BatchSession, Season } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { formatDate } from '@/services/format'

const props = defineProps<{
  seasons: Season[]
  sessions: BatchSession[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: {
    name: string
    start_date: string
    end_date: string
    description: string
  }) => Promise<ActionResult<Season>>
  onUpdate: (input: {
    _id: string
    name: string
    start_date: string
    end_date: string
    description: string
  }) => Promise<ActionResult<Season>>
  onDelete: (id: string) => Promise<ActionResult>
  onNotify: (message: string, type?: 'success' | 'error') => void
}>()

const searchQuery = ref('')
const showModal = ref(false)
const isEditing = ref(false)
const formError = ref('')
const form = ref({
  _id: '',
  name: '',
  start_date: '',
  end_date: '',
  description: '',
})

const filteredSeasons = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = q
    ? props.seasons.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.description ?? '').toLowerCase().includes(q),
      )
    : [...props.seasons]
  return list.sort((a, b) => b.start_date.localeCompare(a.start_date))
})

const sessionCountFor = (seasonId: string) =>
  props.sessions.filter((s) => s.season_id === seasonId).length

const openCreateModal = () => {
  isEditing.value = false
  formError.value = ''
  form.value = { _id: '', name: '', start_date: '', end_date: '', description: '' }
  showModal.value = true
}

const openEditModal = (season: Season) => {
  isEditing.value = true
  formError.value = ''
  form.value = {
    _id: season._id,
    name: season.name,
    start_date: season.start_date,
    end_date: season.end_date,
    description: season.description ?? '',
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
    props.onNotify(`Đã cập nhật mùa giải ${data.name}!`)
    showModal.value = false
  } else {
    const { data, error } = await props.onCreate({
      name: form.value.name,
      start_date: form.value.start_date,
      end_date: form.value.end_date,
      description: form.value.description,
    })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify(`Đã thêm mùa giải ${data.name}!`)
    showModal.value = false
  }
}

const handleDelete = async (season: Season) => {
  if (props.deletingId !== null || props.isSaving) return
  if (!confirm(`Bạn có chắc chắn muốn xóa mùa giải "${season.name}"?`)) return

  const { deleted, error } = await props.onDelete(season._id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify(`Đã xóa mùa giải ${season.name}!`)
}
</script>

<template>
  <div class="space-y-4">
    <!-- Toolbar -->
    <div
      class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
          placeholder="Tìm theo tên hoặc mô tả mùa giải..."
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

      <button
        type="button"
        @click="openCreateModal"
        :disabled="isSaving || deletingId !== null"
        class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-lime-400 to-emerald-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0">
        <svg class="w-4 h-4 stroke-current" fill="none" stroke-width="2.6" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        <span>Thêm mùa giải</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredSeasons.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-400">
      Chưa có mùa giải phù hợp.
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">Tên mùa giải</th>
              <th class="py-3.5 px-4 font-bold">Thời gian</th>
              <th class="py-3.5 px-4 font-bold">Mô tả</th>
              <th class="py-3.5 px-4 font-bold text-center">Buổi chơi</th>
              <th class="py-3.5 px-4 font-bold text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <tr
              v-for="season in filteredSeasons"
              :key="season._id"
              class="hover:bg-slate-800/35 transition-colors">
              <td class="py-3.5 px-4">
                <p class="font-bold text-slate-100">{{ season.name }}</p>
                <p class="text-xs font-mono text-slate-500">{{ season._id }}</p>
              </td>
              <td class="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                {{ formatDate(season.start_date) }} – {{ formatDate(season.end_date) }}
              </td>
              <td class="py-3.5 px-4 text-slate-400 max-w-xs truncate">
                {{ season.description || '—' }}
              </td>
              <td class="py-3.5 px-4 text-center">
                <span
                  class="inline-block px-2.5 py-1 rounded-lg bg-lime-500/15 text-lime-400 font-bold text-xs border border-lime-500/25">
                  {{ sessionCountFor(season._id) }} buổi
                </span>
              </td>
              <td class="py-3.5 px-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    @click="openEditModal(season)"
                    :disabled="isSaving || deletingId !== null"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    Sửa
                  </button>
                  <button
                    type="button"
                    @click="handleDelete(season)"
                    :disabled="deletingId !== null || isSaving"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg
                      v-if="deletingId === season._id"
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
                    <span>{{ deletingId === season._id ? 'Đang xóa...' : 'Xóa' }}</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredSeasons.length > 0" class="md:hidden space-y-3">
      <div
        v-for="season in filteredSeasons"
        :key="season._id"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="font-bold text-slate-100">{{ season.name }}</p>
            <p class="text-xs text-slate-400 mt-0.5">
              {{ formatDate(season.start_date) }} – {{ formatDate(season.end_date) }}
            </p>
          </div>
          <span
            class="px-2.5 py-1 rounded-lg bg-lime-500/15 text-lime-400 font-bold text-xs border border-lime-500/25 shrink-0">
            {{ sessionCountFor(season._id) }} buổi
          </span>
        </div>
        <p v-if="season.description" class="text-xs text-slate-300">{{ season.description }}</p>
        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            @click="openEditModal(season)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            Sửa
          </button>
          <button
            type="button"
            @click="handleDelete(season)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === season._id"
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
            <span>{{ deletingId === season._id ? 'Đang xóa...' : 'Xóa' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Create / Edit Season -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      @click.self="closeModal">
      <div
        class="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 class="text-base font-extrabold text-slate-100">
            {{ isEditing ? 'Sửa mùa giải' : 'Thêm mùa giải mới' }}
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
              >Tên mùa giải</label
            >
            <input
              v-model="form.name"
              type="text"
              placeholder="Ví dụ: Mùa hè 2026"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Bắt đầu</label
              >
              <input
                v-model="form.start_date"
                type="date"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
                >Kết thúc</label
              >
              <input
                v-model="form.end_date"
                type="date"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider"
              >Mô tả</label
            >
            <textarea
              v-model="form.description"
              rows="2"
              placeholder="Ghi chú về mùa giải (tùy chọn)"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70 resize-none"></textarea>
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
                isSaving ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Thêm mùa giải'
              }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
