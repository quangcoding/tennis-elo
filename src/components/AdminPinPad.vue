<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{
    error?: string
    errorKey?: number
    showDefaultHint?: boolean
  }>(),
  {
    error: '',
    errorKey: 0,
    showDefaultHint: false,
  },
)

const emit = defineEmits<{
  submit: [pin: string]
  clearError: []
}>()

const digits = ref<string[]>([])
const showPin = ref(false)
const isShaking = ref(false)
const isSubmitting = ref(false)

let submitTimer: ReturnType<typeof setTimeout> | null = null
let resetTimer: ReturnType<typeof setTimeout> | null = null

const clearTimers = () => {
  if (submitTimer) {
    clearTimeout(submitTimer)
    submitTimer = null
  }
  if (resetTimer) {
    clearTimeout(resetTimer)
    resetTimer = null
  }
}

const triggerSubmitIfComplete = () => {
  if (digits.value.length !== 6 || isSubmitting.value) return
  isSubmitting.value = true
  const code = digits.value.join('')
  submitTimer = setTimeout(() => {
    isSubmitting.value = false
    emit('submit', code)
  }, 120)
}

const pressDigit = (d: string) => {
  if (isShaking.value || isSubmitting.value || digits.value.length >= 6) return
  if (props.error) emit('clearError')
  digits.value.push(d)
  triggerSubmitIfComplete()
}

const backspace = () => {
  if (isShaking.value || isSubmitting.value || digits.value.length === 0) return
  if (props.error) emit('clearError')
  digits.value.pop()
}

const clearAll = () => {
  if (isShaking.value || isSubmitting.value) return
  if (props.error) emit('clearError')
  digits.value = []
}

watch(
  () => props.errorKey,
  (val) => {
    if (!val) return
    clearTimers()
    isSubmitting.value = false
    isShaking.value = true
    resetTimer = setTimeout(() => {
      isShaking.value = false
      digits.value = []
    }, 420)
  },
)

const handleKeyDown = (e: KeyboardEvent) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (/^[0-9]$/.test(e.key)) {
    e.preventDefault()
    pressDigit(e.key)
  } else if (e.key === 'Backspace') {
    e.preventDefault()
    backspace()
  } else if (e.key === 'Delete') {
    e.preventDefault()
    clearAll()
  }
}

const handlePaste = (e: ClipboardEvent) => {
  const text = e.clipboardData?.getData('text') ?? ''
  const pasted = text.replace(/\D/g, '').slice(0, 6)
  if (!pasted) return
  e.preventDefault()
  if (isShaking.value || isSubmitting.value) return
  if (props.error) emit('clearError')
  digits.value = pasted.split('')
  triggerSubmitIfComplete()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('paste', handlePaste)
})

onBeforeUnmount(() => {
  clearTimers()
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('paste', handlePaste)
})
</script>

<template>
  <div class="space-y-4 select-none">
    <!-- 6 Banking-style PIN Boxes -->
    <div :class="['grid grid-cols-6 gap-2 sm:gap-2.5', { 'pin-shake': isShaking }]">
      <div
        v-for="idx in 6"
        :key="idx"
        :class="[
          'h-12 sm:h-13 rounded-2xl border-2 flex items-center justify-center transition-all duration-150',
          isShaking || error
            ? 'bg-red-950/40 border-red-500/70 shadow-sm shadow-red-500/15'
            : idx - 1 < digits.length
              ? 'bg-slate-950 border-lime-400/70 shadow-sm shadow-lime-500/15'
              : idx - 1 === digits.length
                ? 'bg-slate-950 border-lime-400 ring-2 ring-lime-400/20'
                : 'bg-slate-950/70 border-slate-800',
        ]">
        <template v-if="idx - 1 < digits.length">
          <span
            v-if="showPin"
            class="font-mono text-xl font-black text-slate-100 leading-none">
            {{ digits[idx - 1] }}
          </span>
          <span
            v-else
            class="w-3 h-3 rounded-full bg-lime-400 shadow-sm shadow-lime-400/50 transition-transform scale-100" />
        </template>
        <span
          v-else-if="idx - 1 === digits.length"
          class="w-0.5 h-5 bg-lime-400/80 animate-pulse rounded-full" />
      </div>
    </div>

    <!-- Error / Status + Show/Hide Toggle -->
    <div class="flex flex-col items-center gap-1.5 min-h-[40px] justify-center">
      <p v-if="error" class="text-xs font-bold text-red-400 text-center">
        {{ error }}
      </p>
      <button
        type="button"
        @click="showPin = !showPin"
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 hover:bg-slate-800 text-[11px] font-bold text-slate-300 border border-slate-700/70 transition-colors cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
          <path
            v-if="showPin"
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
          <template v-else>
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </template>
        </svg>
        <span>{{ showPin ? t('pinPad.hidePin') : t('pinPad.showPin') }}</span>
      </button>
      <p v-if="showDefaultHint" class="text-[11px] text-amber-400/90 text-center">
        {{ t('pinPad.defaultPinHint') }}
      </p>
    </div>

    <!-- 3x4 Banking Numeric Keypad -->
    <div class="grid grid-cols-3 gap-2.5 pt-1">
      <button
        v-for="num in ['1', '2', '3', '4', '5', '6', '7', '8', '9']"
        :key="num"
        type="button"
        @click="pressDigit(num)"
        class="h-12 sm:h-14 rounded-2xl bg-slate-800/90 hover:bg-slate-800 active:scale-95 active:bg-lime-500/20 border border-slate-700/70 text-xl font-extrabold text-slate-100 transition-all cursor-pointer flex items-center justify-center shadow-sm">
        {{ num }}
      </button>

      <button
        type="button"
        @click="clearAll"
        :disabled="digits.length === 0"
        class="h-12 sm:h-14 rounded-2xl bg-slate-900/80 hover:bg-slate-800 active:scale-95 border border-slate-800 text-xs font-bold text-slate-400 hover:text-slate-200 transition-all cursor-pointer flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed">
        {{ t('pinPad.clearAll') }}
      </button>

      <button
        type="button"
        @click="pressDigit('0')"
        class="h-12 sm:h-14 rounded-2xl bg-slate-800/90 hover:bg-slate-800 active:scale-95 active:bg-lime-500/20 border border-slate-700/70 text-xl font-extrabold text-slate-100 transition-all cursor-pointer flex items-center justify-center shadow-sm">
        0
      </button>

      <button
        type="button"
        @click="backspace"
        :disabled="digits.length === 0"
        :aria-label="t('pinPad.backspace')"
        class="h-12 sm:h-14 rounded-2xl bg-slate-900/80 hover:bg-slate-800 active:scale-95 border border-slate-800 text-slate-300 hover:text-slate-100 transition-all cursor-pointer flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M12 9.75L14.25 12m0 0l2.25 2.25M14.25 12l2.25-2.25M14.25 12L12 14.25m-2.58 4.92l-6.375-6.375a1.125 1.125 0 010-1.59L9.42 4.83c.211-.211.498-.33.796-.33H19.5a2.25 2.25 0 012.25 2.25v10.5a2.25 2.25 0 01-2.25 2.25h-9.284c-.298 0-.585-.119-.796-.33z" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
@keyframes pin-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  20%,
  60% {
    transform: translateX(-8px);
  }
  40%,
  80% {
    transform: translateX(8px);
  }
}

.pin-shake {
  animation: pin-shake 0.36s ease-in-out;
}
</style>
