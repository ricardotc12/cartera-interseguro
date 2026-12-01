import type { IncentivePeriod } from '@/types/domain'

/**
 * Resuelve a qué período de incentivo pertenece una fecha (límites inclusivos
 * en ambos extremos: `startDate <= date <= endDate`). Los períodos NO son
 * necesariamente meses calendario. Devuelve null cuando la fecha no cae en
 * ningún período configurado — la UI debe advertir y pedir configurar el
 * período correspondiente, nunca inventar uno.
 *
 * Las fechas deben venir en formato ISO 'YYYY-MM-DD', que ordena
 * lexicográficamente igual que cronológicamente, evitando ambigüedades de zona horaria.
 */
export function calculatePeriodForDate<T extends Pick<IncentivePeriod, 'startDate' | 'endDate'>>(date: string, periods: T[]): T | null {
  return periods.find((period) => date >= period.startDate && date <= period.endDate) ?? null
}

/**
 * Días que faltan de `referenceDate` a `targetDate` (positivo si `targetDate` es
 * futuro, 0 si es hoy, negativo si ya pasó). Sirve para avisar con anticipación
 * que un período está por finalizar (sección 45), en vez de esperar a que se
 * abra un vacío y recién ahí mostrar la advertencia de "sin período configurado".
 */
export function calculateDaysUntil(targetDate: string, referenceDate: string): number {
  return Math.round((new Date(targetDate).getTime() - new Date(referenceDate).getTime()) / 86_400_000)
}

/**
 * Meta fija del "Periodo Mes Ponderado" (control de renovación de contrato):
 * la Emisión Vida del mes calendario debe llegar a S/ 13,500. Confirmado por
 * la asesora como un monto fijo, no configurable por período (a diferencia
 * de `vidaEmissionGoal`).
 */
export const MES_PONDERADO_GOAL = 13500

/**
 * Rango del mes calendario (1 al último día del mes) al que pertenece
 * `referenceDate` — el "Periodo Mes Ponderado" (distinto del período de
 * incentivo del agente, que corre del 16 al 15). Ambas fechas ISO 'YYYY-MM-DD'.
 */
export function getCalendarMonthRange(referenceDate: string): { startDate: string; endDate: string } {
  const [year, month] = referenceDate.slice(0, 7).split('-').map(Number) as [number, number]
  const lastDay = new Date(year, month, 0).getDate()
  const mm = String(month).padStart(2, '0')
  return { startDate: `${year}-${mm}-01`, endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}` }
}

export interface CalendarMonthEmission {
  startDate: string
  endDate: string
  policiesCount: number
  /** Suma del Monto de Emisión de las pólizas del mes, sin multiplicar. */
  emissionAmount: number
  /** Emisión Vida = Monto de Emisión × multiplicador del período al que pertenece la Fecha de Emisión de cada póliza. */
  vidaEmission: number
  /** Pólizas cuya Fecha de Emisión no cae en ningún período configurado: no se les inventa multiplicador, quedan fuera de `vidaEmission`. */
  policiesWithoutPeriod: number
}

type MonthlyPolicy = { startDate: string; emissionAmount: number }
type MonthlyPeriod = Pick<IncentivePeriod, 'startDate' | 'endDate' | 'vidaEmissionMultiplier'>

/**
 * Historial de Emisión Vida por mes calendario (1 al último día), del mes de la
 * primera póliza hasta el mes de `referenceDate`, del más reciente al más antiguo.
 * Cuenta por Fecha de Emisión de la póliza (no por cuándo se registró), así que una
 * póliza de noviembre ingresada en diciembre sigue sumando a noviembre. Los meses
 * sin pólizas dentro de ese rango salen con ceros.
 */
export function calculateCalendarMonthEmissionHistory(
  policies: MonthlyPolicy[],
  periods: MonthlyPeriod[],
  referenceDate: string,
): CalendarMonthEmission[] {
  if (policies.length === 0) return []

  const firstMonth = policies.reduce((min, p) => (p.startDate < min ? p.startDate : min), policies[0]!.startDate).slice(0, 7)
  const lastMonth = referenceDate.slice(0, 7)

  const rows: CalendarMonthEmission[] = []
  let [year, month] = firstMonth.split('-').map(Number) as [number, number]
  const [lastYear, lastMonthNumber] = lastMonth.split('-').map(Number) as [number, number]

  while (year < lastYear || (year === lastYear && month <= lastMonthNumber)) {
    const range = getCalendarMonthRange(`${year}-${String(month).padStart(2, '0')}-01`)
    const monthPolicies = policies.filter((p) => p.startDate >= range.startDate && p.startDate <= range.endDate)

    let emissionAmount = 0
    let vidaEmission = 0
    let policiesWithoutPeriod = 0
    for (const policy of monthPolicies) {
      emissionAmount += policy.emissionAmount
      const period = calculatePeriodForDate(policy.startDate, periods)
      if (period) vidaEmission += policy.emissionAmount * period.vidaEmissionMultiplier
      else policiesWithoutPeriod += 1
    }

    rows.push({
      startDate: range.startDate,
      endDate: range.endDate,
      policiesCount: monthPolicies.length,
      emissionAmount,
      vidaEmission,
      policiesWithoutPeriod,
    })

    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }

  return rows.reverse()
}
