import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  centsToInputValue,
  formatLocalDate,
  formatMoney,
  monthLabel,
  parseAmountToCents,
  todayInTimeZone,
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
