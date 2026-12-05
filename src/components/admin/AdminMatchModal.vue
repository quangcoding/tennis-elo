<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ELO_PER_MATCH, isGuestId, makeGuestId } from '@/domain/constants'
import type { BatchSession, MatchRecord, Player } from '@/domain/types'
import type { ActionResult } from '@/composables/useAdminManager'
import {
  formatDate,
  toLocalDateString,
  toLocalDateTimeInput,
} from '@/services/format'
import { useI18n } from '@/i18n'

const { t } = useI18n()

const SCORE_PRESETS = ['6-4', '6-3', '6-2', '6-1', '6-0', '7-5', '7-6']

const props = withDefaults(
  defineProps<{
    open: boolean
    match: MatchRecord | null
    defaultSessionId?: string | null
    players: Player[]
    sessions: BatchSession[]
    isSaving: boolean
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
    onNotify: (message: string, type?: 'success' | 'error') => void
  }>(),
  {
    defaultSessionId: null,
  },
)

const emit = defineEmits<{
  close: []
}>()

const isEditing = computed(() => props.match !== null)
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

const sortedSessions = computed(() =>
  [...props.sessions].sort((a, b) => b.date.localeCompare(a.date)),
)

const resolveDefaultPlayedAt = (sessionId: string | null): string => {
  if (!sessionId) return toLocalDateTimeInput()
  const session = props.sessions.find((s) => s._id === sessionId)
  if (!session) return toLocalDateTimeInput()
  const sessionDay = toLocalDateString(session.date)
  if (sessionDay === toLocalDateString()) return toLocalDateTimeInput()
  return `${sessionDay}T18:00`
}

watch(
  () => [props.open, props.match, props.defaultSessionId] as const,
  ([open, match, defaultSessionId]) => {
    if (!open) return
    formError.value = ''
    if (match) {
      form.value = {
        id: match.id,
        winnerIds: [...(match.winner_ids ?? (match.winner_id ? [match.winner_id] : []))],
        loserIds: [...(match.loser_ids ?? (match.loser_id ? [match.loser_id] : []))],
        score: match.score,
        playedAt: toLocalDateTimeInput(match.played_at),
        sessionId: match.session_id,
        eloChange: match.elo_change,
      }
    } else {
      const targetSessionId = defaultSessionId ?? sortedSessions.value[0]?._id ?? null
      form.value = {
        id: '',
        winnerIds: [],
        loserIds: [],
        score: '6-4',
        playedAt: resolveDefaultPlayedAt(targetSessionId),
        sessionId: targetSessionId,
        eloChange: ELO_PER_MATCH,
      }
    }
  },
  { immediate: true },
)

const getParticipantName = (id: string) =>
  isGuestId(id) ? t('common.guest') : (props.players.find((p) => p._id === id)?.name ?? id)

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

const closeModal = () => {
  if (props.isSaving) return
  emit('close')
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
    props.onNotify(t('adminMatches.updatedToast'))
    emit('close')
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
    props.onNotify(t('adminMatches.addedToast'))
    emit('close')
  }
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
    @click.self="closeModal">
    <div
      class="w-full max-w-xl max-h-[92vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
      <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
        <h3 class="text-base font-extrabold text-slate-100">
          {{ isEditing ? t('adminMatches.modalEditTitle') : t('adminMatches.modalAddTitle') }}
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

      <form class="p-5 space-y-4 overflow-y-auto" @submit.prevent="handleSubmit">
        <div
          v-if="formError"
          class="p-3 bg-red-950/80 border border-red-500/30 text-red-300 rounded-xl text-sm font-semibold">
          {{ formError }}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              t('adminMatches.playedAt')
            }}</label>
            <input
              v-model="form.playedAt"
              type="datetime-local"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              t('adminMatches.session')
            }}</label>
            <select
              v-model="form.sessionId"
              class="w-full bg-slate-950 border border-slate-700/80 text-sm font-medium text-slate-100 px-3.5 py-2.5 rounded-xl focus:outline-none focus:border-lime-500/70">
              <option :value="null">{{ t('adminMatches.noSessionOption') }}</option>
              <option v-for="s in sortedSessions" :key="s._id" :value="s._id">
                {{ formatDate(s.date) }} · {{ s.note }}
              </option>
            </select>
          </div>
        </div>

        <!-- Winners -->
        <div class="space-y-2">
          <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
            {{ t('home.winnersTeam') }}
            <span class="text-slate-500 normal-case">{{ t('home.pickOneToTwo') }}</span>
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
              <span>{{ t('common.guest') }}</span>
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
              + {{ t('common.guest') }}
            </button>
          </div>
          <p v-if="form.winnerIds.length > 0" class="text-xs text-emerald-400 font-semibold">
            {{ t('common.selected') }}: {{ form.winnerIds.map(getParticipantName).join(' & ') }}
          </p>
        </div>

        <!-- Losers -->
        <div class="space-y-2">
          <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">
            {{ t('home.losersTeam') }}
            <span class="text-slate-500 normal-case">{{ t('home.pickOneToTwo') }}</span>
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
              <span>{{ t('common.guest') }}</span>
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
              + {{ t('common.guest') }}
            </button>
          </div>
          <p v-if="form.loserIds.length > 0" class="text-xs text-red-400 font-semibold">
            {{ t('common.selected') }}: {{ form.loserIds.map(getParticipantName).join(' & ') }}
          </p>
        </div>

        <!-- Score & Elo Change -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              t('adminMatches.score')
            }}</label>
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
              :placeholder="t('adminMatches.scorePlaceholder')"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs uppercase font-bold text-slate-400 tracking-wider">{{
              t('adminMatches.eloChange')
            }}</label>
            <input
              v-model.number="form.eloChange"
              type="number"
              step="0.05"
              min="0"
              class="w-full bg-slate-950 text-sm text-slate-100 px-3.5 py-2.5 rounded-xl border border-slate-700/80 focus:outline-none focus:border-lime-500/70" />
            <p class="text-[11px] text-slate-500">
              {{ t('adminMatches.eloDefaultHint', { value: ELO_PER_MATCH }) }}
            </p>
          </div>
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
                  ? t('adminMatches.saveAndRecalc')
                  : t('adminMatches.addButton')
            }}</span>
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
