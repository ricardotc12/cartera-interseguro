import { describe, it, expect } from 'vitest'
import { calculatePeriodForDate, calculateDaysUntil, getCalendarMonthRange, calculateCalendarMonthEmissionHistory } from './period'
import type { IncentivePeriod } from '@/types/domain'

const basePeriod = (overrides: Partial<IncentivePeriod>): IncentivePeriod => ({
  id: 'p1',
  name: 'Período',
  startDate: '2026-08-16',
  endDate: '2026-09-15',
  status: 'active',
  vidaEmissionGoal: 13999,
  vidaEmissionMultiplier: 10,
  icvGoal: null,
  collectionGoal: null,
  notes: null,
  ...overrides,
})

describe('calculatePeriodForDate', () => {
  const periodA = basePeriod({ id: 'A', startDate: '2026-08-16', endDate: '2026-09-15' })
  const periodB = basePeriod({ id: 'B', startDate: '2026-09-16', endDate: '2026-10-15' })
  const periods = [periodA, periodB]

  it('15/08/2026 no pertenece a ningún período (un día antes del inicio de A)', () => {
    expect(calculatePeriodForDate('2026-08-15', periods)).toBeNull()
  })

  it('16/08/2026 pertenece al período A (límite inferior inclusivo)', () => {
    expect(calculatePeriodForDate('2026-08-16', periods)?.id).toBe('A')
  })

  it('15/09/2026 pertenece al período A (límite superior inclusivo)', () => {
    expect(calculatePeriodForDate('2026-09-15', periods)?.id).toBe('A')
  })

  it('16/09/2026 pertenece al período B, no al A', () => {
    expect(calculatePeriodForDate('2026-09-16', periods)?.id).toBe('B')
  })

  it('devuelve null si no hay ningún período configurado que cubra la fecha', () => {
    expect(calculatePeriodForDate('2027-01-01', periods)).toBeNull()
  })
})

describe('calculateDaysUntil (sección 45)', () => {
  it('5 días antes de que termine el período', () => {
    expect(calculateDaysUntil('2026-09-15', '2026-09-10')).toBe(5)
  })

  it('0 cuando la fecha objetivo es hoy', () => {
    expect(calculateDaysUntil('2026-09-15', '2026-09-15')).toBe(0)
  })

  it('negativo cuando la fecha objetivo ya pasó', () => {
    expect(calculateDaysUntil('2026-09-15', '2026-09-20')).toBe(-5)
  })
})

describe('getCalendarMonthRange (Periodo Mes Ponderado)', () => {
  it('va del día 1 al último día del mes (31 días)', () => {
    expect(getCalendarMonthRange('2026-01-15')).toEqual({ startDate: '2026-01-01', endDate: '2026-01-31' })
  })

  it('respeta meses de 30 días', () => {
    expect(getCalendarMonthRange('2026-04-01')).toEqual({ startDate: '2026-04-01', endDate: '2026-04-30' })
  })

  it('respeta febrero bisiesto', () => {
    expect(getCalendarMonthRange('2028-02-10')).toEqual({ startDate: '2028-02-01', endDate: '2028-02-29' })
  })
})

describe('calculateCalendarMonthEmissionHistory (historial mensual)', () => {
  const periods = [
    basePeriod({ id: 'A', startDate: '2026-10-16', endDate: '2026-11-15', vidaEmissionMultiplier: 10 }),
    basePeriod({ id: 'B', startDate: '2026-11-16', endDate: '2026-12-15', vidaEmissionMultiplier: 12 }),
  ]

  it('sin pólizas devuelve lista vacía', () => {
    expect(calculateCalendarMonthEmissionHistory([], periods, '2026-12-01')).toEqual([])
  })

  it('va del mes de la primera póliza hasta el mes de referencia, del más reciente al más antiguo, con ceros en meses vacíos', () => {
    const rows = calculateCalendarMonthEmissionHistory([{ startDate: '2026-10-20', emissionAmount: 100 }], periods, '2026-12-01')
    expect(rows.map((r) => r.startDate)).toEqual(['2026-12-01', '2026-11-01', '2026-10-01'])
    expect(rows[0]!.policiesCount).toBe(0)
    expect(rows[0]!.vidaEmission).toBe(0)
    expect(rows[2]!.policiesCount).toBe(1)
  })

  it('usa el multiplicador del período de la Fecha de Emisión de cada póliza (no uno solo para todo el mes)', () => {
    const rows = calculateCalendarMonthEmissionHistory(
      [
        { startDate: '2026-11-10', emissionAmount: 100 }, // período A (×10)
        { startDate: '2026-11-20', emissionAmount: 100 }, // período B (×12)
      ],
      periods,
      '2026-11-30',
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]!.emissionAmount).toBe(200)
    expect(rows[0]!.vidaEmission).toBe(100 * 10 + 100 * 12)
    expect(rows[0]!.endDate).toBe('2026-11-30')
  })

  it('una póliza fuera de todo período se cuenta aparte y no suma Emisión Vida (no se inventa multiplicador)', () => {
    const rows = calculateCalendarMonthEmissionHistory([{ startDate: '2026-08-05', emissionAmount: 50 }], periods, '2026-08-31')
    expect(rows[0]!.policiesCount).toBe(1)
    expect(rows[0]!.policiesWithoutPeriod).toBe(1)
    expect(rows[0]!.vidaEmission).toBe(0)
  })
})
