<script setup lang="ts">
import { computed, ref } from 'vue'
import { DEFAULT_RESET_SCORE } from '@/domain/constants'
import type { EloReset } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { getLatestEloReset } from '@/services/elo'
import { formatDate, formatDateTime, toLocalDateString } from '@/services/format'
import { useI18n } from '@/i18n'

const { t } = useI18n()

const props = defineProps<{
  eloResets: EloReset[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: {
    reset_date: string
    reset_score: number
    note: string
  }) => Promise<ActionResult<EloReset>>
  onUpdate: (input: {
    _id: string
    reset_date: string
    reset_score: number
    note: string
  }) => Promise<ActionResult<EloReset>>
  onDelete: (id: string) => Promise<ActionResult>
  onNotify: (message: string, type?: 'success' | 'error') => void
}>()

const searchQuery = ref('')
const showModal = ref(false)
const isEditing = ref(false)
const formError = ref('')
const form = ref({
  _id: '',
  reset_date: toLocalDateString(),
  reset_score: DEFAULT_RESET_SCORE,
  note: '',
})

const latestReset = computed(() => getLatestEloReset(props.eloResets))

const filteredResets = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = [...props.eloResets].sort(
    (a, b) =>
      b.reset_date.localeCompare(a.reset_date) || b.created_at.localeCompare(a.created_at),
  )
  if (!q) return list
  return list.filter(
    (r) =>
      r.reset_date.toLowerCase().includes(q) ||
      formatDate(r.reset_date).toLowerCase().includes(q) ||
      r.note.toLowerCase().includes(q),
  )
})

const openCreateModal = () => {
  isEditing.value = false
  formError.value = ''
  form.value = {
    _id: '',
    reset_date: toLocalDateString(),
    reset_score: DEFAULT_RESET_SCORE,
    note: '',
  }
  showModal.value = true
}

const openEditModal = (item: EloReset) => {
  isEditing.value = true
  formError.value = ''
  form.value = {
    _id: item._id,
    reset_date: item.reset_date,
    reset_score: item.reset_score,
    note: item.note,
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
    props.onNotify(t('adminResets.updatedToast', { date: formatDate(data.reset_date) }))
    showModal.value = false
  } else {
    const { data, error } = await props.onCreate({
      reset_date: form.value.reset_date,
      reset_score: form.value.reset_score,
      note: form.value.note,
    })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify(t('adminResets.addedToast', { date: formatDate(data.reset_date) }))
    showModal.value = false
  }
}

const handleDelete = async (item: EloReset) => {
  if (props.deletingId !== null || props.isSaving) return
  if (!confirm(t('adminResets.deleteConfirm', { date: formatDate(item.reset_date) }))) return

  const { deleted, error } = await props.onDelete(item._id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify(t('adminResets.deletedToast', { date: formatDate(item.reset_date) }))
}
</script>

<template>
  <div class="space-y-4">
    <!-- Active Reset Summary Banner -->
    <div
      class="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      :class="
        latestReset
          ? 'bg-lime-500/10 border-lime-500/30'
          : 'bg-slate-900/70 border-slate-800'
      ">
      <div class="space-y-0.5 min-w-0">
        <p
          class="text-sm font-extrabold"
          :class="latestReset ? 'text-lime-300' : 'text-slate-200'">
          {{
            latestReset
              ? t('adminResets.activeBannerTitle', { date: formatDate(latestReset.reset_date) })
              : t('adminResets.noActiveTitle')
          }}
        </p>
        <p class="text-xs text-slate-300">
          {{
            latestReset
              ? t('adminResets.activeBannerSubtitle', { score: latestReset.reset_score.toFixed(2) })
              : t('adminResets.noActiveSubtitle')
          }}
          <template v-if="latestReset?.note"> · {{ latestReset.note }}</template>
        </p>
      </div>
      <span
        v-if="latestReset"
        class="px-3 py-1 rounded-full bg-lime-500/20 border border-lime-500/40 text-lime-300 text-xs font-extrabold shrink-0 self-start sm:self-center">
        {{ latestReset.reset_score.toFixed(2) }}
      </span>
    </div>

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
          :placeholder="t('adminResets.searchPlaceholder')"
          class="w-full bg-slate-950 text-sm text-slate-100 pl-10 pr-9 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
        <button
          v-if="searchQuery"
          type="button"
          @click="searchQuery = ''"
          class="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-200 cursor-pointer"
          :aria-label="t('common.clearSearch')">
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
        <span>{{ t('adminResets.addButton') }}</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredResets.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 px-4 text-center text-sm text-slate-400">
      {{ t('adminResets.empty') }}
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">{{ t('adminResets.colDate') }}</th>
              <th class="py-3.5 px-4 font-bold text-center">{{ t('adminResets.colScore') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminResets.colNote') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ t('adminResets.colCreatedAt') }}</th>
              <th class="py-3.5 px-4 font-bold text-right">{{ t('adminResets.colActions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <tr
              v-for="item in filteredResets"
              :key="item._id"
              class="hover:bg-slate-800/35 transition-colors">
              <td class="py-3.5 px-4 whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <span class="font-bold font-mono text-slate-100">
                    {{ formatDate(item.reset_date) }}
                  </span>
                  <span
                    v-if="latestReset?._id === item._id"
                    class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-lime-500/15 border border-lime-500/30 text-lime-300">
                    {{ t('adminResets.activeBadge') }}
                  </span>
                </div>
              </td>
              <td class="py-3.5 px-4 text-center">
                <span
                  class="inline-block px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-xs font-black text-lime-400 border border-lime-500/25">
                  {{ item.reset_score.toFixed(2) }}
                </span>
              </td>
              <td class="py-3.5 px-4 text-slate-300 max-w-xs truncate">
                {{ item.note || '—' }}
              </td>
              <td class="py-3.5 px-4 text-xs font-mono text-slate-400 whitespace-nowrap">
                {{ formatDateTime(item.created_at) }}
              </td>
              <td class="py-3.5 px-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    @click="openEditModal(item)"
                    :disabled="isSaving || deletingId !== null"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    {{ t('common.edit') }}
                  </button>
                  <button
                    type="button"
                    @click="handleDelete(item)"
                    :disabled="deletingId !== null || isSaving"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg
                      v-if="deletingId === item._id"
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
                    <span>{{ deletingId === item._id ? t('common.deleting') : t('common.delete') }}</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredResets.length > 0" class="md:hidden space-y-3">
      <div
        v-for="item in filteredResets"
        :key="`mob-${item._id}`"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <p class="font-bold font-mono text-slate-100">{{ formatDate(item.reset_date) }}</p>
              <span
                v-if="latestReset?._id === item._id"
                class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-lime-500/15 border border-lime-500/30 text-lime-300">
                {{ t('adminResets.activeBadge') }}
              </span>
            </div>
            <p class="text-xs text-slate-300 mt-1">{{ item.note || '—' }}</p>
            <p class="text-[11px] font-mono text-slate-500 mt-1">
              {{ formatDateTime(item.created_at) }}
            </p>
          </div>
          <span
            class="px-2.5 py-1 rounded-lg bg-slate-950 font-mono text-sm font-black text-lime-400 border border-lime-500/25 shrink-0">
            {{ item.reset_score.toFixed(2) }}
          </span>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            @click="openEditModal(item)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            {{ t('common.edit') }}
          </button>
          <button
            type="button"
            @click="handleDelete(item)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === item._id"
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
            <span>{{ deletingId === item._id ? t('common.deleting') : t('common.delete') }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Create / Edit Elo Reset -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      @click.self="closeModal">
      <div
        class="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 class="text-base font-extrabold text-slate-100">
            {{ isEditing ? t('adminResets.editTitle') : t('adminResets.addTitle') }}
          </h3>
          <button
            type="button"
            @click="closeModal"
            :disabled="isSaving"
            class="w-8 h-8 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-50"
            :aria-label="t('common.close')">
            ✕
          </button>
        </div>

        <form class="p-5 space-y-4" @submit.prevent="handleSubmit">
          <div
            v-if="formError"
            class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
            {{ formError }}
          </div>

          <div
            class="p-3 bg-amber-500/10 border border-amber-500/25 text-amber-200 rounded-xl text-xs leading-relaxed">
            {{ t('adminResets.infoHint') }}
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
              {{ t('adminResets.dateLabel') }}
            </label>
            <input
              v-model="form.reset_date"
              type="date"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
              {{ t('adminResets.scoreLabel') }}
            </label>
            <input
              v-model.number="form.reset_score"
              type="number"
              step="0.05"
              min="0"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            <p class="text-[11px] text-slate-400">{{ t('adminResets.scoreHint') }}</p>
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
              {{ t('adminResets.noteLabel') }}
            </label>
            <input
              v-model="form.note"
              type="text"
              :placeholder="t('adminResets.notePlaceholder')"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              @click="closeModal"
              :disabled="isSaving"
              class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-bold cursor-pointer disabled:opacity-50">
              {{ t('common.cancel') }}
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
                isSaving
                  ? t('common.saving')
                  : isEditing
                    ? t('common.saveChanges')
                    : t('adminResets.addButton')
              }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
