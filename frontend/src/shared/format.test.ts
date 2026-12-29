import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  addDaysIso,
  centsToInputValue,
  formatDateRangeIso,
  formatLocalDate,
  formatMoney,
  formatPercentHundredths,
  formatSignedMoney,
  inclusiveDayCountIso,
  last30DaysIso,
  monthBoundsIso,
  monthLabel,
  parseAmountToCents,
  previousMonthBoundsIso,
  todayInTimeZone,
  yearBoundsIso,
} from './format'

afterEach(() => {
  vi.useRealTimers()
})

describe('parseAmountToCents', () => {
  it('acepta coma o punto como separador decimal y hasta dos decimales', () => {
    expect(parseAmountToCents('25')).toBe(2500)
    expect(parseAmountToCents('25.5')).toBe(2550)
    expect(parseAmountToCents('25,50')).toBe(2550)
    expect(parseAmountToCents(' 0,01 ')).toBe(1)
    expect(parseAmountToCents('0.99')).toBe(99)
    expect(parseAmountToCents('0025.50')).toBe(2550)
  })

  it('respeta los límites de 1 céntimo y 99 999 999 999 céntimos', () => {
    expect(parseAmountToCents('0.01')).toBe(1)
    expect(parseAmountToCents('999999999.99')).toBe(99_999_999_999)
    expect(parseAmountToCents('0')).toBeNull()
    expect(parseAmountToCents('0.00')).toBeNull()
    expect(parseAmountToCents('1000000000')).toBeNull()
    expect(parseAmountToCents('999999999.99.9')).toBeNull()
  })

  it('rechaza formatos inválidos', () => {
    for (const value of [
      '',
      '   ',
      '-1',
      '+1',
      '1.234',
      '1,234',
      '1.2.3',
      '1,2,3',
      '25.',
      '.5',
      'abc',
      '1 000',
      '10,000.00',
      'NaN',
    ]) {
      expect(parseAmountToCents(value), value).toBeNull()
    }
  })
})

describe('centsToInputValue y formatMoney', () => {
  it('convierte céntimos a texto editable sin perder decimales', () => {
    expect(centsToInputValue(2550)).toBe('25.50')
    expect(centsToInputValue(1)).toBe('0.01')
    expect(centsToInputValue(99_999_999_999)).toBe('999999999.99')
    expect(parseAmountToCents(centsToInputValue(123456))).toBe(123456)
  })

  it('formatea moneda con Intl para es-PE', () => {
    const usd = formatMoney(2550, 'USD').replace(/\u00a0/g, ' ')
    const pen = formatMoney(1, 'PEN').replace(/\u00a0/g, ' ')
    expect(usd).toBe('USD 25.50')
    expect(pen).toBe('S/ 0.01')
  })
})

describe('porcentajes y dinero con signo', () => {
  it('formatea centésimas de punto porcentual con enteros sin coma flotante', () => {
    expect(formatPercentHundredths(7500)).toBe('75.00 %')
    expect(formatPercentHundredths(10000)).toBe('100.00 %')
    expect(formatPercentHundredths(1)).toBe('0.01 %')
    expect(formatPercentHundredths(9999)).toBe('99.99 %')
    expect(formatPercentHundredths(0)).toBe('0.00 %')
    expect(formatPercentHundredths(-5000)).toBe('-50.00 %')
  })

  it('añade el signo + solo a variaciones positivas cuando se pide', () => {
    expect(formatPercentHundredths(2500, { signed: true })).toBe('+25.00 %')
    expect(formatPercentHundredths(-5000, { signed: true })).toBe('-50.00 %')
    expect(formatPercentHundredths(0, { signed: true })).toBe('0.00 %')
  })

  it('formatea dinero con signo explícito y cero sin signo', () => {
    const signed = (cents: number, currency: string) =>
      formatSignedMoney(cents, currency).replace(/\u00a0/g, ' ')
    expect(signed(2550, 'USD')).toBe('+USD 25.50')
    expect(signed(-1000, 'PEN')).toBe('-S/ 10.00')
    expect(signed(0, 'USD')).toBe(formatMoney(0, 'USD').replace(/\u00a0/g, ' '))
  })
})

describe('helpers de fechas ISO', () => {
  it('suma y resta días cruzando meses, años y años bisiestos', () => {
    expect(addDaysIso('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDaysIso('2024-02-28', 2)).toBe('2024-03-01')
    expect(addDaysIso('2025-02-28', 1)).toBe('2025-03-01')
    expect(addDaysIso('2025-12-31', 1)).toBe('2026-01-01')
    expect(addDaysIso('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDaysIso('no-es-fecha', 1)).toBe('no-es-fecha')
    expect(addDaysIso('2026-02-30', 1)).toBe('2026-02-30')
  })

  it('calcula los límites del mes y del mes anterior', () => {
    expect(monthBoundsIso('2026-12-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(monthBoundsIso('2024-02-10')).toEqual({ from: '2024-02-01', to: '2024-02-29' })
    expect(monthBoundsIso('2025-02-10')).toEqual({ from: '2025-02-01', to: '2025-02-28' })

    expect(previousMonthBoundsIso('2026-01-15')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
    expect(previousMonthBoundsIso('2024-03-10')).toEqual({
      from: '2024-02-01',
      to: '2024-02-29',
    })
    expect(previousMonthBoundsIso('2026-12-31')).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    })
  })

  it('calcula el año y los últimos 30 días', () => {
    expect(yearBoundsIso('2024-06-15')).toEqual({ from: '2024-01-01', to: '2024-12-31' })
    expect(last30DaysIso('2026-03-30')).toEqual({ from: '2026-03-01', to: '2026-03-30' })
    expect(last30DaysIso('2024-03-01')).toEqual({ from: '2024-02-01', to: '2024-03-01' })
  })

  it('cuenta días inclusivos y formatea rangos', () => {
    expect(inclusiveDayCountIso('2026-12-01', '2026-12-01')).toBe(1)
    expect(inclusiveDayCountIso('2026-12-01', '2026-12-31')).toBe(31)
    expect(inclusiveDayCountIso('2024-01-01', '2024-12-31')).toBe(366)
    expect(inclusiveDayCountIso('2024-01-01', '2025-01-01')).toBe(367)
    expect(inclusiveDayCountIso('2026-12-31', '2026-12-01')).toBeNull()
    expect(inclusiveDayCountIso('', '2026-12-01')).toBeNull()

    expect(formatDateRangeIso('2026-12-31', '2026-12-31')).toBe('31/12/2026')
    expect(formatDateRangeIso('2026-12-01', '2026-12-31')).toBe('01/12/2026 – 31/12/2026')
  })
})

describe('fechas locales y etiquetas de mes', () => {
  it('formatea fechas YYYY-MM-DD sin desplazamiento UTC', () => {
    expect(formatLocalDate('2026-12-31')).toBe('31/12/2026')
    expect(formatLocalDate('2025-01-01')).toBe('01/01/2025')
    expect(formatLocalDate('otro')).toBe('otro')
  })

  it('etiqueta los meses en español', () => {
    expect(monthLabel('2026-01')).toBe('enero de 2026')
    expect(monthLabel('2025-12')).toBe('diciembre de 2025')
    expect(monthLabel('inválido')).toBe('inválido')
  })
})

describe('todayInTimeZone', () => {
  it('calcula el día local de America/Lima y Asia/Tokyo', () => {
    // 2026-01-01 02:00 UTC: en Lima aún es 31 de diciembre; en Tokio ya es 1 de enero.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T02:00:00Z'))
    expect(todayInTimeZone('America/Lima')).toBe('2025-12-31')
    expect(todayInTimeZone('Asia/Tokyo')).toBe('2026-01-01')

    vi.setSystemTime(new Date('2026-06-15T23:30:00Z'))
    expect(todayInTimeZone('America/Lima')).toBe('2026-06-15')
    expect(todayInTimeZone('Asia/Tokyo')).toBe('2026-06-16')
  })
})
