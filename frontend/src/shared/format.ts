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

/** Formatea dinero con signo explícito para variaciones; cero sin signo. */
export function formatSignedMoney(cents: number, currencyCode: string): string {
  if (!Number.isSafeInteger(cents) || cents === 0) {
    return formatMoney(cents, currencyCode)
  }
  const formatted = formatMoney(Math.abs(cents), currencyCode)
  return `${cents > 0 ? '+' : '-'}${formatted}`
}

/**
 * Formatea un porcentaje entero en centésimas de punto porcentual sin coma flotante.
 * 7500 → "75.00 %"; con `signed`, los positivos llevan "+".
 */
export function formatPercentHundredths(
  hundredths: number,
  options: { signed?: boolean } = {},
): string {
  if (!Number.isSafeInteger(hundredths)) return '—'
  const negative = hundredths < 0
  const absolute = BigInt(Math.abs(hundredths))
  const whole = absolute / 100n
  const fraction = String(absolute % 100n).padStart(2, '0')
  const sign = negative ? '-' : options.signed && hundredths > 0 ? '+' : ''
  return `${sign}${whole.toString()}.${fraction} %`
}

/** Formatea una fecha calendario `YYYY-MM-DD` como `DD/MM/YYYY` sin pasar por UTC. */
export function formatLocalDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  return `${match[3]}/${match[2]}/${match[1]}`
}

function parseIsoParts(isoDate: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const check = makeUtcDate(year, month, day)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return [year, month, day]
}

/** Construye una fecha UTC permitiendo desbordes de mes/día (comportamiento de Date). */
function makeUtcDate(year: number, month: number, day: number): Date {
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)
  return date
}

function isoFromUtcDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Suma (o resta) días a una fecha `YYYY-MM-DD` con aritmética calendario pura. */
export function addDaysIso(isoDate: string, days: number): string {
  const parts = parseIsoParts(isoDate)
  if (!parts || !Number.isInteger(days)) return isoDate
  const date = makeUtcDate(parts[0], parts[1], parts[2] + days)
  return isoFromUtcDate(date)
}

/** Primer y último día del mes que contiene `isoDate`. */
export function monthBoundsIso(isoDate: string): { from: string; to: string } {
  const parts = parseIsoParts(isoDate)
  if (!parts) return { from: isoDate, to: isoDate }
  const [year, month] = parts
  return {
    from: isoFromUtcDate(makeUtcDate(year, month, 1)),
    to: isoFromUtcDate(makeUtcDate(year, month + 1, 0)),
  }
}

/** Primer y último día del mes anterior al de `isoDate`. */
export function previousMonthBoundsIso(isoDate: string): { from: string; to: string } {
  const parts = parseIsoParts(isoDate)
  if (!parts) return { from: isoDate, to: isoDate }
  const [year, month] = parts
  return {
    from: isoFromUtcDate(makeUtcDate(year, month - 1, 1)),
    to: isoFromUtcDate(makeUtcDate(year, month, 0)),
  }
}

/** Primer y último día del año de `isoDate`. */
export function yearBoundsIso(isoDate: string): { from: string; to: string } {
  const parts = parseIsoParts(isoDate)
  if (!parts) return { from: isoDate, to: isoDate }
  return {
    from: isoFromUtcDate(makeUtcDate(parts[0], 1, 1)),
    to: isoFromUtcDate(makeUtcDate(parts[0], 12, 31)),
  }
}

/** Periodo de 30 días que termina en `isoDate` (incluido). */
export function last30DaysIso(isoDate: string): { from: string; to: string } {
  const parts = parseIsoParts(isoDate)
  if (!parts) return { from: isoDate, to: isoDate }
  return { from: addDaysIso(isoDate, -29), to: isoDate }
}

/** Cantidad de días calendario inclusivos entre dos fechas; null si alguna es inválida o el rango es inverso. */
export function inclusiveDayCountIso(fromIso: string, toIso: string): number | null {
  const fromParts = parseIsoParts(fromIso)
  const toParts = parseIsoParts(toIso)
  if (!fromParts || !toParts) return null
  const fromDate = makeUtcDate(fromParts[0], fromParts[1], fromParts[2])
  const toDate = makeUtcDate(toParts[0], toParts[1], toParts[2])
  const days = Math.round((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1
  return days >= 1 ? days : null
}

/** Rango legible `DD/MM/YYYY – DD/MM/YYYY`; con un solo día devuelve `DD/MM/YYYY`. */
export function formatDateRangeIso(fromIso: string, toIso: string): string {
  if (fromIso === toIso) return formatLocalDate(fromIso)
  return `${formatLocalDate(fromIso)} – ${formatLocalDate(toIso)}`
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
