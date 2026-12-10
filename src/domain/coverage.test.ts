import { describe, expect, it } from 'vitest'
import { DEFAULT_USD_EXCHANGE_RATE, calculateCollectionAmount, calculateEmissionAmount, modalidadStepMonths, penToUsd, usdToPen } from './coverage'

describe('calculateEmissionAmount', () => {
  it('suma solo las coberturas obligatorias', () => {
    const coverages = [
      { coverageCode: 'fallecimiento' as const, amount: 50 },
      { coverageCode: 'invalidez_total_adelanto_capital' as const, amount: 30 },
      { coverageCode: 'fallecimiento_accidente' as const, amount: 20 },
    ]
    expect(calculateEmissionAmount(coverages)).toBe(80)
  })

  it('devuelve 0 si no hay coberturas', () => {
    expect(calculateEmissionAmount([])).toBe(0)
  })
})

describe('calculateCollectionAmount', () => {
  it('suma todas las coberturas marcadas (obligatorias y adicionales) y divide entre 10', () => {
    const coverages = [
      { coverageCode: 'fallecimiento' as const, amount: 50 },
      { coverageCode: 'invalidez_total_adelanto_capital' as const, amount: 30 },
      { coverageCode: 'fallecimiento_accidente' as const, amount: 20 },
    ]
    expect(calculateCollectionAmount(coverages)).toBe(10)
  })

  it('con el caso real reportado: 19944.90 en coberturas obligatorias da 1994.49 de cobranza', () => {
    const coverages = [
      { coverageCode: 'fallecimiento' as const, amount: 12000 },
      { coverageCode: 'invalidez_total_adelanto_capital' as const, amount: 7944.9 },
    ]
    expect(calculateCollectionAmount(coverages)).toBeCloseTo(1994.49, 5)
  })

  it('ya no es igual a calculateEmissionAmount cuando solo hay obligatorias (queda dividido entre 10)', () => {
    const coverages = [
      { coverageCode: 'fallecimiento' as const, amount: 50 },
      { coverageCode: 'invalidez_total_adelanto_capital' as const, amount: 30 },
    ]
    expect(calculateCollectionAmount(coverages)).toBe(8)
    expect(calculateEmissionAmount(coverages)).toBe(80)
  })

  it('devuelve 0 si no hay coberturas', () => {
    expect(calculateCollectionAmount([])).toBe(0)
  })
})

describe('modalidadStepMonths', () => {
  it('mapea cada modalidad a su cantidad de meses', () => {
    expect(modalidadStepMonths('mensual')).toBe(1)
    expect(modalidadStepMonths('trimestral')).toBe(3)
    expect(modalidadStepMonths('semestral')).toBe(6)
    expect(modalidadStepMonths('anual')).toBe(12)
  })
})

describe('conversión soles / dólares', () => {
  it('el tipo de cambio por defecto es 3.472', () => {
    expect(DEFAULT_USD_EXCHANGE_RATE).toBe(3.472)
  })
  it('convierte dólares a soles redondeando a 2 decimales', () => {
    expect(usdToPen(100, 3.472)).toBe(347.2)
    expect(usdToPen(33.33, 3.472)).toBe(115.72)
  })
  it('convierte soles a dólares redondeando a 2 decimales', () => {
    expect(penToUsd(347.2, 3.472)).toBe(100)
    expect(penToUsd(100, 3.472)).toBe(28.8)
  })
  it('con tipo de cambio inválido devuelve 0 en vez de Infinity', () => {
    expect(penToUsd(100, 0)).toBe(0)
  })
})
