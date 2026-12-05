import { getLocale, t } from '@/i18n'

// --- Pure presentation & local-date helpers (no persistence) ---

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Parse either a date-only string (`YYYY-MM-DD`) in local time or an ISO timestamp.
 * Avoids JS's UTC-midnight parsing pitfall for `new Date('YYYY-MM-DD')`.
 */
export const parseLocalDate = (dateStr: string): Date => {
  const match = DATE_ONLY_RE.exec(dateStr.trim())
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    return new Date(year, month - 1, day)
  }
  return new Date(dateStr)
}

/**
 * Convert a `Date` or ISO/date string to `YYYY-MM-DD` in the user's local timezone
 * (e.g. `Asia/Ho_Chi_Minh` UTC+7), instead of UTC (`toISOString().slice(0, 10)`).
 */
export const toLocalDateString = (input: Date | string = new Date()): string => {
  if (typeof input === 'string' && DATE_ONLY_RE.test(input.trim())) {
    return input.trim()
  }
  const d = input instanceof Date ? input : parseLocalDate(input)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Convert a local `YYYY-MM-DD` date string to its local start-of-day ISO timestamp. */
export const localDateToIso = (dateStr: string): string => parseLocalDate(dateStr).toISOString()

/** Compute initials for avatar (e.g. "Nguyễn Văn Hùng" -> "NVH"). */
export const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 0 || !parts[0]) return ''
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase()
  const first = parts[0][0] || ''
  const middle = parts[parts.length - 2]?.[0] || ''
  const last = parts[parts.length - 1]?.[0] || ''
  return (first + middle + last).toUpperCase()
}

const AVATAR_GRADIENTS = [
  'from-blue-600 to-indigo-700',
  'from-emerald-500 to-teal-600',
  'from-purple-600 to-pink-600',
  'from-amber-500 to-orange-600',
  'from-cyan-500 to-blue-600',
  'from-rose-500 to-pink-600',
]

/** Deterministic avatar gradient class derived from the name. */
export const getAvatarGradient = (name: string): string => {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  const idx = Math.abs(hash) % AVATAR_GRADIENTS.length
  return AVATAR_GRADIENTS[idx]!
}

/** Format an ISO or YYYY-MM-DD string as dd/mm/yyyy in local time. */
export const formatDate = (isoString: string): string => {
  const d = parseLocalDate(isoString)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

/** Relative date for recent matches (e.g. "2 giờ trước" / "2h ago"). */
export const formatRelativeDate = (isoString: string): string => {
  const d = parseLocalDate(isoString)
  const now = new Date()
  const diffTime = Math.abs(now.getTime() - d.getTime())
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))

  if (diffDays === 0) {
    const diffHours = Math.floor(diffTime / (1000 * 60 * 60))
    if (diffHours === 0) {
      const diffMins = Math.floor(diffTime / (1000 * 60))
      return diffMins <= 1 ? t('relativeTime.justNow') : t('relativeTime.minutesAgo', { count: diffMins })
    }
    return t('relativeTime.hoursAgo', { count: diffHours })
  }
  if (diffDays === 1) return t('relativeTime.yesterday')
  if (diffDays < 7) return t('relativeTime.daysAgo', { count: diffDays })
  return formatDate(isoString)
}

/** Quarter label for a date string in local time, e.g. "2026-Q3". */
export const getQuarter = (dateStr: string): string => {
  const d = parseLocalDate(dateStr)
  const q = Math.ceil((d.getMonth() + 1) / 3)
  return `${d.getFullYear()}-Q${q}`
}

/** Format a `Date` or ISO string as `YYYY-MM-DDTHH:mm` in local time for datetime-local inputs. */
export const toLocalDateTimeInput = (input: Date | string = new Date()): string => {
  const d = input instanceof Date ? input : parseLocalDate(input)
  const datePart = toLocalDateString(d)
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${datePart}T${hours}:${minutes}`
}

/** Format an ISO string as `dd/mm/yyyy HH:mm` in local time. */
export const formatDateTime = (isoString: string): string => {
  const d = parseLocalDate(isoString)
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${formatDate(isoString)} ${hours}:${minutes}`
}

/** Return `YYYY-MM` in local time for a `Date` or ISO/date string. */
export const toLocalMonthString = (input: Date | string = new Date()): string =>
  toLocalDateString(input).slice(0, 7)

/** Format `'YYYY-MM'` as `'Tháng MM/YYYY'` (vi) or `'MMM YYYY'` (en). */
export const formatMonthYear = (monthKey: string): string => {
  const [year = '', month = ''] = monthKey.split('-')
  if (getLocale() === 'en') {
    const d = new Date(Number(year), Number(month) - 1, 1)
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(d)
    }
  }
  return `Tháng ${month}/${year}`
}

/** Shift a `'YYYY-MM'` string by `deltaMonths` and return the new `'YYYY-MM'`. */
export const shiftMonth = (monthKey: string, deltaMonths: number): string => {
  const [yearStr, monthStr] = monthKey.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const d = new Date(year, month - 1 + deltaMonths, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
