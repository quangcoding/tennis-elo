<script setup lang="ts">
import { computed } from 'vue'
import type { BatchSession, MatchRecord } from '@/domain/types'
import { formatDateTime } from '@/services/format'
import { useI18n } from '@/i18n'

const { t, displayParticipantName } = useI18n()

const props = defineProps<{
  session: BatchSession
  matches: MatchRecord[]
  isSaving: boolean
  deletingId: string | null
}>()

const emit = defineEmits<{
  addMatch: [sessionId: string]
  editMatch: [match: MatchRecord]
  deleteMatch: [match: MatchRecord]
}>()

const sessionMatches = computed(() =>
  props.matches
    .filter((m) => m.session_id === props.session._id)
    .sort((a, b) => b.played_at.localeCompare(a.played_at)),
)

const winnerLabel = (m: MatchRecord) =>
  m.winner_names?.map(displayParticipantName).join(' & ') ??
  (m.winner_name ? displayParticipantName(m.winner_name) : '')
const loserLabel = (m: MatchRecord) =>
  m.loser_names?.map(displayParticipantName).join(' & ') ??
  (m.loser_name ? displayParticipantName(m.loser_name) : '')
const isDoubles = (m: MatchRecord) =>
  (m.winner_ids?.length ?? 1) > 1 || (m.loser_ids?.length ?? 1) > 1
</script>

<template>
  <div class="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-2.5">
    <div class="flex items-center justify-between gap-2">
      <p class="text-xs uppercase font-bold text-slate-400 tracking-wider">
        {{ t('adminMatches.sessionMatchesTitle', { count: sessionMatches.length }) }}
      </p>
      <button
        type="button"
        @click.stop="emit('addMatch', session._id)"
        :disabled="isSaving || deletingId !== null"
        class="px-2.5 py-1 rounded-lg bg-lime-500/15 hover:bg-lime-500/25 text-lime-400 text-xs font-bold border border-lime-500/30 flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
        <span>{{ t('adminMatches.addMatchShort') }}</span>
      </button>
    </div>

    <div
      v-if="sessionMatches.length === 0"
      class="py-4 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-lg">
      {{ t('adminMatches.noMatchesInSession') }}
    </div>

    <div v-else class="space-y-2">
      <div
        v-for="match in sessionMatches"
        :key="match.id"
        class="bg-slate-900/90 border border-slate-800/90 rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-mono text-slate-400">{{ formatDateTime(match.played_at) }}</span>
            <span
              class="px-2 py-0.5 rounded-full text-[11px] font-bold border"
              :class="
                isDoubles(match)
                  ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                  : 'bg-lime-500/15 border-lime-500/30 text-lime-300'
              ">
              {{ isDoubles(match) ? t('common.doublesShort') : t('common.singlesShort') }}
            </span>
            <span
              class="px-2 py-0.5 rounded-md bg-slate-950 font-mono font-black text-lime-400 border border-lime-500/20">
              {{ match.score }}
            </span>
            <span class="font-mono text-slate-400">±{{ match.elo_change.toFixed(2) }}</span>
          </div>

          <div class="text-xs sm:text-sm flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span class="font-bold text-emerald-400">{{ winnerLabel(match) }}</span>
            <span class="text-slate-500">{{ t('common.beats') }}</span>
            <span class="font-semibold text-red-400">{{ loserLabel(match) }}</span>
          </div>
        </div>

        <div class="flex items-center justify-end gap-1.5 shrink-0">
          <button
            type="button"
            @click.stop="emit('editMatch', match)"
            :disabled="isSaving || deletingId !== null"
            class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-bold border border-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            {{ t('common.edit') }}
          </button>
          <button
            type="button"
            @click.stop="emit('deleteMatch', match)"
            :disabled="deletingId !== null || isSaving"
            class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/40 text-slate-300 hover:text-red-400 text-xs font-bold border border-slate-700 flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            <svg
              v-if="deletingId === match.id"
              class="w-3 h-3 animate-spin"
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
            <span>{{ deletingId === match.id ? t('common.deleting') : t('common.delete') }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
