<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Player, Tournament, TournamentType } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import { formatDate, toLocalDateString } from '@/services/format'
import { useI18n } from '@/i18n'

const { t: tr } = useI18n()

const props = defineProps<{
  tournaments: Tournament[]
  players: Player[]
  isSaving: boolean
  deletingId: string | null
  onCreate: (input: {
    name?: string | null
    held_date?: string | null
    location?: string | null
    type?: TournamentType | null
    first_place_ids?: string[] | null
    second_place_ids?: string[] | null
    third_place_ids?: string[] | null
    mvp_id?: string | null
  }) => Promise<ActionResult<Tournament>>
  onUpdate: (input: {
    _id: string
    name?: string | null
    held_date?: string | null
    location?: string | null
    type?: TournamentType | null
    first_place_ids?: string[] | null
    second_place_ids?: string[] | null
    third_place_ids?: string[] | null
    mvp_id?: string | null
  }) => Promise<ActionResult<Tournament>>
  onDelete: (id: string) => Promise<ActionResult>
  onNotify: (message: string, type?: 'success' | 'error') => void
}>()

const searchQuery = ref('')
const typeFilter = ref<'all' | TournamentType>('all')

const showModal = ref(false)
const isEditing = ref(false)
const formError = ref('')
const form = ref({
  _id: '',
  name: '',
  held_date: toLocalDateString(),
  location: '',
  type: 'doubles' as TournamentType | null,
  first_place_ids: [] as string[],
  second_place_ids: [] as string[],
  third_place_ids: [] as string[],
  mvp_id: null as string | null,
})

const maxCount = computed(() => (form.value.type === 'singles' ? 1 : 2))

const sortedPlayers = computed(() =>
  [...props.players].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
)

const playerNameById = (id: string) =>
  props.players.find((p) => p._id === id)?.name ?? id

// Switching from doubles -> singles trims excess picks cleanly
watch(
  () => form.value.type,
  (nextType) => {
    const max = nextType === 'singles' ? 1 : 2
    if (form.value.first_place_ids.length > max)
      form.value.first_place_ids = form.value.first_place_ids.slice(0, max)
    if (form.value.second_place_ids.length > max)
      form.value.second_place_ids = form.value.second_place_ids.slice(0, max)
    if (form.value.third_place_ids.length > max)
      form.value.third_place_ids = form.value.third_place_ids.slice(0, max)
  },
)

const filteredTournaments = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return [...props.tournaments]
    .filter((t) => {
      if (typeFilter.value !== 'all' && t.type !== typeFilter.value) return false
      if (!q) return true
      const haystack = [
        t.name ?? '',
        t.location ?? '',
        ...(t.first_place_names ?? []),
        ...(t.second_place_names ?? []),
        ...(t.third_place_names ?? []),
        t.mvp_name ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
    .sort(
      (a, b) =>
        (b.held_date ?? '').localeCompare(a.held_date ?? '') ||
        (b.created_at ?? '').localeCompare(a.created_at ?? ''),
    )
})

const togglePodiumPlayer = (
  slot: 'first_place_ids' | 'second_place_ids' | 'third_place_ids',
  playerId: string,
) => {
  const list = form.value[slot]
  const idx = list.indexOf(playerId)
  if (idx !== -1) {
    list.splice(idx, 1)
    return
  }
  if (list.length < maxCount.value) {
    list.push(playerId)
  }
}

const isUsedInOtherPodium = (
  currentSlot: 'first_place_ids' | 'second_place_ids' | 'third_place_ids',
  playerId: string,
): boolean => {
  const slots: Array<'first_place_ids' | 'second_place_ids' | 'third_place_ids'> = [
    'first_place_ids',
    'second_place_ids',
    'third_place_ids',
  ]
  return slots.some((s) => s !== currentSlot && form.value[s].includes(playerId))
}

const openCreateModal = () => {
  isEditing.value = false
  formError.value = ''
  form.value = {
    _id: '',
    name: '',
    held_date: toLocalDateString(),
    location: '',
    type: 'doubles',
    first_place_ids: [],
    second_place_ids: [],
    third_place_ids: [],
    mvp_id: null,
  }
  showModal.value = true
}

const openEditModal = (t: Tournament) => {
  isEditing.value = true
  formError.value = ''
  form.value = {
    _id: t._id,
    name: t.name ?? '',
    held_date: t.held_date ?? '',
    location: t.location ?? '',
    type: t.type ?? null,
    first_place_ids: [...(t.first_place_ids ?? [])],
    second_place_ids: [...(t.second_place_ids ?? [])],
    third_place_ids: [...(t.third_place_ids ?? [])],
    mvp_id: t.mvp_id ?? null,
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
    props.onNotify(tr('adminTournaments.updatedToast', { name: data.name || tr('common.unnamedLower') }))
    showModal.value = false
  } else {
    const { data, error } = await props.onCreate({
      name: form.value.name,
      held_date: form.value.held_date,
      location: form.value.location,
      type: form.value.type,
      first_place_ids: form.value.first_place_ids,
      second_place_ids: form.value.second_place_ids,
      third_place_ids: form.value.third_place_ids,
      mvp_id: form.value.mvp_id,
    })
    if (error) {
      formError.value = error
      return
    }
    if (!data) return
    props.onNotify(tr('adminTournaments.addedToast', { name: data.name || tr('common.unnamedLower') }))
    showModal.value = false
  }
}

const handleDelete = async (t: Tournament) => {
  if (props.deletingId !== null || props.isSaving) return
  const label = t.name || tr('common.unnamedLower')
  if (!confirm(tr('adminTournaments.deleteConfirm', { name: label }))) return

  const { deleted, error } = await props.onDelete(t._id)
  if (error) {
    props.onNotify(error, 'error')
    return
  }
  if (deleted) props.onNotify(tr('adminTournaments.deletedToast', { name: label }))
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
            :placeholder="tr('adminTournaments.searchPlaceholder')"
            class="w-full bg-slate-950 text-sm text-slate-100 pl-10 pr-9 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            class="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-200 cursor-pointer"
            :aria-label="tr('common.clearSearch')">
            ✕
          </button>
        </div>

        <select
          v-model="typeFilter"
          class="bg-slate-950 border border-slate-700/80 text-sm font-semibold text-slate-200 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
          <option value="all">{{ tr('adminTournaments.allTypes') }}</option>
          <option value="singles">{{ tr('common.singles') }}</option>
          <option value="doubles">{{ tr('common.doubles') }}</option>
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
        <span>{{ tr('adminTournaments.addButton') }}</span>
      </button>
    </div>

    <!-- Empty state -->
    <div
      v-if="filteredTournaments.length === 0"
      class="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-sm text-slate-400">
      {{ tr('adminTournaments.empty') }}
    </div>

    <!-- Desktop Table -->
    <div
      v-else
      class="hidden md:block bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <th class="py-3.5 px-4 font-bold">{{ tr('adminTournaments.colNameLocation') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ tr('adminTournaments.colDate') }}</th>
              <th class="py-3.5 px-4 font-bold text-center">{{ tr('adminTournaments.colType') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ tr('adminTournaments.colPodium') }}</th>
              <th class="py-3.5 px-4 font-bold">{{ tr('adminTournaments.colMvp') }}</th>
              <th class="py-3.5 px-4 font-bold text-right">{{ tr('adminTournaments.colActions') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 text-sm">
            <tr
              v-for="t in filteredTournaments"
              :key="t._id"
              class="hover:bg-slate-800/35 transition-colors align-top">
              <td class="py-3.5 px-4">
                <p class="font-bold text-slate-100">{{ t.name || tr('common.unnamed') }}</p>
                <p class="text-xs text-slate-400 mt-0.5">{{ t.location || '—' }}</p>
              </td>
              <td class="py-3.5 px-4 text-xs font-mono text-slate-300 whitespace-nowrap">
                {{ t.held_date ? formatDate(t.held_date) : '—' }}
              </td>
              <td class="py-3.5 px-4 text-center">
                <span
                  v-if="t.type"
                  class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                  :class="
                    t.type === 'doubles'
                      ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                      : 'bg-lime-500/15 border-lime-500/30 text-lime-300'
                  ">
                  {{ t.type === 'doubles' ? tr('common.doubles') : tr('common.singles') }}
                </span>
                <span v-else class="text-slate-500 text-xs">—</span>
              </td>
              <td class="py-3.5 px-4 space-y-1 text-xs">
                <p>
                  <span class="mr-1">🥇</span>
                  <span class="font-bold text-amber-300">{{
                    t.first_place_names?.join(' & ') || '—'
                  }}</span>
                </p>
                <p>
                  <span class="mr-1">🥈</span>
                  <span class="font-semibold text-slate-200">{{
                    t.second_place_names?.join(' & ') || '—'
                  }}</span>
                </p>
                <p>
                  <span class="mr-1">🥉</span>
                  <span class="font-medium text-slate-300">{{
                    t.third_place_names?.join(' & ') || '—'
                  }}</span>
                </p>
              </td>
              <td class="py-3.5 px-4 whitespace-nowrap">
                <span
                  v-if="t.mvp_name"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                  <span>⭐</span>
                  <span>{{ t.mvp_name }}</span>
                </span>
                <span v-else class="text-slate-500 text-xs">—</span>
              </td>
              <td class="py-3.5 px-4">
                <div class="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    @click="openEditModal(t)"
                    :disabled="isSaving || deletingId !== null"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    {{ tr('common.edit') }}
                  </button>
                  <button
                    type="button"
                    @click="handleDelete(t)"
                    :disabled="deletingId !== null || isSaving"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                    <svg
                      v-if="deletingId === t._id"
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
                    <span>{{ deletingId === t._id ? tr('common.deleting') : tr('common.delete') }}</span>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile Cards -->
    <div v-if="filteredTournaments.length > 0" class="md:hidden space-y-3">
      <div
        v-for="t in filteredTournaments"
        :key="t._id"
        class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="font-bold text-slate-100">{{ t.name || tr('common.unnamed') }}</p>
            <p class="text-xs text-slate-400 mt-0.5">
              {{ t.held_date ? formatDate(t.held_date) : '—' }} · {{ t.location || '—' }}
            </p>
          </div>
          <span
            v-if="t.type"
            class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0"
            :class="
              t.type === 'doubles'
                ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                : 'bg-lime-500/15 border-lime-500/30 text-lime-300'
            ">
            {{ t.type === 'doubles' ? tr('common.doubles') : tr('common.singles') }}
          </span>
        </div>

        <div class="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 space-y-1.5 text-xs">
          <p>
            <span class="mr-1.5">🥇</span>
            <span class="font-bold text-amber-300">{{
              t.first_place_names?.join(' & ') || '—'
            }}</span>
          </p>
          <p>
            <span class="mr-1.5">🥈</span>
            <span class="font-semibold text-slate-200">{{
              t.second_place_names?.join(' & ') || '—'
            }}</span>
          </p>
          <p>
            <span class="mr-1.5">🥉</span>
            <span class="font-medium text-slate-300">{{
              t.third_place_names?.join(' & ') || '—'
            }}</span>
          </p>
          <p class="pt-1 border-t border-slate-800/80">
            <span class="mr-1.5">⭐</span>
            <span class="text-slate-400">MVP: </span>
            <span class="font-bold text-amber-300">{{ t.mvp_name || '—' }}</span>
          </p>
        </div>

        <div class="flex justify-end gap-2 pt-1">
          <button
            type="button"
            @click="openEditModal(t)"
            :disabled="isSaving || deletingId !== null"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50">
            {{ tr('common.edit') }}
          </button>
          <button
            type="button"
            @click="handleDelete(t)"
            :disabled="deletingId !== null || isSaving"
            class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <svg
              v-if="deletingId === t._id"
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
            <span>{{ deletingId === t._id ? tr('common.deleting') : tr('common.delete') }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Create / Edit Tournament -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      @click.self="closeModal">
      <div
        class="w-full max-w-2xl max-h-[92vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h3 class="text-base font-extrabold text-slate-100">
            {{ isEditing ? tr('adminTournaments.editTitle') : tr('adminTournaments.addTitle') }}
          </h3>
          <button
            type="button"
            @click="closeModal"
            :disabled="isSaving"
            class="w-8 h-8 rounded-full bg-slate-800 text-slate-300 hover:text-slate-100 flex items-center justify-center cursor-pointer disabled:opacity-50"
            :aria-label="tr('common.close')">
            ✕
          </button>
        </div>

        <form class="p-5 space-y-4 overflow-y-auto" @submit.prevent="handleSubmit">
          <div
            v-if="formError"
            class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
            {{ formError }}
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              tr('adminTournaments.nameLabel')
            }}</label>
            <input
              v-model="form.name"
              type="text"
              :placeholder="tr('adminTournaments.namePlaceholder')"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
                tr('adminTournaments.heldDateLabel')
              }}</label>
              <input
                v-model="form.held_date"
                type="date"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            </div>

            <div class="space-y-1.5">
              <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
                tr('adminTournaments.locationLabel')
              }}</label>
              <input
                v-model="form.location"
                type="text"
                :placeholder="tr('adminTournaments.locationPlaceholder')"
                class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 placeholder-slate-500 focus:outline-none focus:border-lime-500/70" />
            </div>
          </div>

          <!-- Tournament Type -->
          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              tr('adminTournaments.typeOptional')
            }}</label>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                @click="form.type = null"
                class="py-2.5 px-2 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer"
                :class="
                  form.type === null
                    ? 'bg-slate-700/60 border-slate-500 text-slate-100'
                    : 'bg-slate-950 border-slate-700/80 text-slate-400 hover:text-slate-200'
                ">
                {{ tr('adminTournaments.typeUnknown') }}
              </button>
              <button
                type="button"
                @click="form.type = 'singles'"
                class="py-2.5 px-2 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer"
                :class="
                  form.type === 'singles'
                    ? 'bg-lime-500/20 border-lime-500/60 text-lime-300'
                    : 'bg-slate-950 border-slate-700/80 text-slate-400 hover:text-slate-200'
                ">
                {{ tr('adminTournaments.typeSinglesLimit') }}
              </button>
              <button
                type="button"
                @click="form.type = 'doubles'"
                class="py-2.5 px-2 rounded-xl border text-xs sm:text-sm font-bold transition-all cursor-pointer"
                :class="
                  form.type === 'doubles'
                    ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300'
                    : 'bg-slate-950 border-slate-700/80 text-slate-400 hover:text-slate-200'
                ">
                {{ tr('adminTournaments.typeDoublesLimit') }}
              </button>
            </div>
            <p class="text-[11px] text-slate-400">
              {{ tr('adminTournaments.optionalHint') }}
            </p>
          </div>

          <!-- 1st Place -->
          <div class="space-y-2 p-3.5 rounded-xl bg-slate-950/60 border border-amber-500/20">
            <div class="flex items-center justify-between">
              <label class="text-xs uppercase font-bold text-amber-300 tracking-wider">
                {{ tr('adminTournaments.firstPlace', { max: maxCount }) }}
              </label>
              <span class="text-xs text-slate-400">
                {{ form.first_place_ids.length }}/{{ maxCount }}
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="p in sortedPlayers"
                :key="`1st-${p._id}`"
                type="button"
                @click="togglePodiumPlayer('first_place_ids', p._id)"
                :disabled="isUsedInOtherPodium('first_place_ids', p._id)"
                class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                :class="
                  form.first_place_ids.includes(p._id)
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                    : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-500'
                ">
                {{ p.name }}
              </button>
            </div>
            <p v-if="form.first_place_ids.length > 0" class="text-xs text-amber-300 font-semibold">
              {{ tr('common.selected') }}: {{ form.first_place_ids.map(playerNameById).join(' & ') }}
            </p>
          </div>

          <!-- 2nd Place -->
          <div class="space-y-2 p-3.5 rounded-xl bg-slate-950/60 border border-slate-700/60">
            <div class="flex items-center justify-between">
              <label class="text-xs uppercase font-bold text-slate-200 tracking-wider">
                {{ tr('adminTournaments.secondPlace', { max: maxCount }) }}
              </label>
              <span class="text-xs text-slate-400">
                {{ form.second_place_ids.length }}/{{ maxCount }}
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="p in sortedPlayers"
                :key="`2nd-${p._id}`"
                type="button"
                @click="togglePodiumPlayer('second_place_ids', p._id)"
                :disabled="isUsedInOtherPodium('second_place_ids', p._id)"
                class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                :class="
                  form.second_place_ids.includes(p._id)
                    ? 'bg-slate-200/20 border-slate-300/60 text-slate-100'
                    : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-500'
                ">
                {{ p.name }}
              </button>
            </div>
            <p v-if="form.second_place_ids.length > 0" class="text-xs text-slate-200 font-semibold">
              {{ tr('common.selected') }}: {{ form.second_place_ids.map(playerNameById).join(' & ') }}
            </p>
          </div>

          <!-- 3rd Place -->
          <div class="space-y-2 p-3.5 rounded-xl bg-slate-950/60 border border-orange-500/20">
            <div class="flex items-center justify-between">
              <label class="text-xs uppercase font-bold text-orange-300 tracking-wider">
                {{ tr('adminTournaments.thirdPlace', { max: maxCount }) }}
              </label>
              <span class="text-xs text-slate-400">
                {{ form.third_place_ids.length }}/{{ maxCount }}
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="p in sortedPlayers"
                :key="`3rd-${p._id}`"
                type="button"
                @click="togglePodiumPlayer('third_place_ids', p._id)"
                :disabled="isUsedInOtherPodium('third_place_ids', p._id)"
                class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                :class="
                  form.third_place_ids.includes(p._id)
                    ? 'bg-orange-500/25 border-orange-400/60 text-orange-200'
                    : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-500'
                ">
                {{ p.name }}
              </button>
            </div>
            <p v-if="form.third_place_ids.length > 0" class="text-xs text-orange-300 font-semibold">
              {{ tr('common.selected') }}: {{ form.third_place_ids.map(playerNameById).join(' & ') }}
            </p>
          </div>

          <!-- Tournament MVP (optional, 1 player from players table) -->
          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-amber-400 tracking-wider">
              {{ tr('adminTournaments.mvpOptional') }}
            </label>
            <select
              v-model="form.mvp_id"
              class="w-full bg-slate-950 border border-slate-700/80 text-sm font-semibold text-slate-100 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
              <option :value="null">{{ tr('adminTournaments.mvpNone') }}</option>
              <option v-for="p in sortedPlayers" :key="`mvp-${p._id}`" :value="p._id">
                {{ p.name }}
              </option>
            </select>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              @click="closeModal"
              :disabled="isSaving"
              class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-bold cursor-pointer disabled:opacity-50">
              {{ tr('common.cancel') }}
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
                  ? tr('common.saving')
                  : isEditing
                    ? tr('common.saveChanges')
                    : tr('adminTournaments.addButton')
              }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
