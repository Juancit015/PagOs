const MIN_AMOUNT_CENTS = 1
const MAX_AMOUNT_CENTS = 99_999_999_999

const MONTH_NAMES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/**
 * Convierte texto como "25.50", "25,5" o "2550" a céntimos enteros.
 * Devuelve null si el formato o el rango no son válidos. No usa coma flotante.
 */
export function parseAmountToCents(text: string): number | null {
  const trimmed = text.trim()
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(trimmed)
  if (!match) return null

  const whole = BigInt(match[1])
  const fraction = BigInt((match[2] ?? '').padEnd(2, '0'))
  const cents = whole * 100n + fraction
  if (cents < BigInt(MIN_AMOUNT_CENTS) || cents > BigInt(MAX_AMOUNT_CENTS)) {
    return null
  }
  return Number(cents)
}

export function centsToInputValue(cents: number): string {
  const safe = Number.isSafeInteger(cents) && cents > 0 ? cents : 0
  const whole = Math.trunc(safe / 100)
  const fraction = String(safe % 100).padStart(2, '0')
  return `${whole}.${fraction}`
}

export function formatMoney(cents: number, currencyCode: string): string {
  const formatter = new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: currencyCode,
  })
  return formatter.format(cents / 100)
}

/** Formatea una fecha calendario `YYYY-MM-DD` como `DD/MM/YYYY` sin pasar por UTC. */
export function formatLocalDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  return `${match[3]}/${match[2]}/${match[1]}`
}

/** Devuelve el nombre del mes en español a partir de `YYYY-MM`. */
export function monthLabel(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  const monthIndex = Number(match[2]) - 1
  const monthName = MONTH_NAMES[monthIndex]
  if (!monthName) return month
  return `${monthName} de ${match[1]}`
}

/** Fecha de hoy `YYYY-MM-DD` en la zona horaria indicada. */
export function todayInTimeZone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}
