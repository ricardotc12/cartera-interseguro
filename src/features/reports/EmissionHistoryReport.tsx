import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { useAffiliates } from '@/hooks/useAffiliates'
import { usePeriodsAdmin } from '@/hooks/usePeriodsAdmin'
import { usePeriodsReport } from '@/hooks/usePeriodsReport'
import { calculateCalendarMonthEmissionHistory, calculateGoalProgress, MES_PONDERADO_GOAL } from '@/domain'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Tabs } from '@/components/ui/Tabs'
import { downloadCsv } from '@/lib/csv'
import { formatCurrency, formatDate, formatMonthYear, formatPoints } from '@/lib/format'
import { today } from '@/lib/date'

type EmissionView = 'mes' | 'periodo'

const VIEWS: { value: EmissionView; label: string }[] = [
  { value: 'mes', label: 'Por mes (1 al fin de mes)' },
  { value: 'periodo', label: 'Por período (16 al 15)' },
]

export interface HistoryRow {
  key: string
  label: string
  startDate: string
  endDate: string
  policiesCount: number
  policiesWithoutPeriod: number
  vidaEmission: number
  goal: number
}

export function EmissionHistoryReport() {
  const [view, setView] = useState<EmissionView>('mes')
  const { affiliates, loading: affiliatesLoading } = useAffiliates()
  const { periods, loading: periodsLoading } = usePeriodsAdmin()
  const { rows: periodRows, loading: reportLoading } = usePeriodsReport(periods)
  const loading = affiliatesLoading || periodsLoading || reportLoading

  const policies = useMemo(() => affiliates.flatMap((a) => a.policies), [affiliates])

  // Mes calendario: misma meta fija de S/ 13,500 que usa el Dashboard en "Periodo Mes Ponderado".
  const monthRows: HistoryRow[] = useMemo(
    () =>
      calculateCalendarMonthEmissionHistory(policies, periods, today()).map((m) => ({
        key: m.startDate,
        label: formatMonthYear(m.startDate),
        startDate: m.startDate,
        endDate: m.endDate,
        policiesCount: m.policiesCount,
        policiesWithoutPeriod: m.policiesWithoutPeriod,
        vidaEmission: m.vidaEmission,
        goal: MES_PONDERADO_GOAL,
      })),
    [policies, periods],
  )

  // Período de incentivo (16 al 15): misma Emisión Vida y meta que ya usa el reporte por períodos.
  const periodHistoryRows: HistoryRow[] = useMemo(
    () =>
      [...periodRows]
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
        .map((r) => ({
          key: r.periodId,
          label: r.name,
          startDate: r.startDate,
          endDate: r.endDate,
          policiesCount: policies.filter((p) => p.startDate >= r.startDate && p.startDate <= r.endDate).length,
          policiesWithoutPeriod: 0,
          vidaEmission: r.vidaEmission,
          goal: r.vidaEmissionGoal,
        })),
    [periodRows, policies],
  )

  return (
    <EmissionHistoryView
      view={view}
      onViewChange={setView}
      rows={view === 'mes' ? monthRows : periodHistoryRows}
      loading={loading}
    />
  )
}

interface EmissionHistoryViewProps {
  view: EmissionView
  onViewChange: (view: EmissionView) => void
  rows: HistoryRow[]
  loading: boolean
}

/** Parte visual del reporte (sin acceso a datos), separada para poder probarla con datos simulados. */
export function EmissionHistoryView({ view, onViewChange, rows, loading }: EmissionHistoryViewProps) {
  const goalNote =
    view === 'mes'
      ? `Meta fija de ${formatCurrency(MES_PONDERADO_GOAL)} por mes calendario (la misma del Dashboard).`
      : 'Meta de Emisión Vida configurada en cada período.'

  function exportCsv() {
    downloadCsv(
      `historial_emision_${view}_${today()}`,
      rows.map((r) => {
        const progress = calculateGoalProgress(r.goal, r.vidaEmission)
        return {
          [view === 'mes' ? 'Mes' : 'Período']: r.label,
          'Fecha inicio': r.startDate,
          'Fecha fin': r.endDate,
          Pólizas: r.policiesCount,
          'Emisión Vida': r.vidaEmission,
          Meta: r.goal,
          '% Cumplimiento': Number((progress.compliancePct * 100).toFixed(2)),
        }
      }),
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs tabs={VIEWS} value={view} onChange={onViewChange} />
        <Button variant="secondary" onClick={exportCsv} disabled={rows.length === 0}>
          <Download className="h-4 w-4" />
          Exportar CSV
        </Button>
      </div>
      <p className="text-xs text-slate-500">
        Emisión Vida de las pólizas según su Fecha de Emisión (no según el día en que se registraron). {goalNote}
      </p>

      {loading ? (
        <p className="text-sm text-slate-500">Cargando…</p>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">{view === 'mes' ? 'Mes' : 'Período'}</th>
                  <th className="px-4 py-2 font-medium">Fechas</th>
                  <th className="px-4 py-2 font-medium">Pólizas</th>
                  <th className="px-4 py-2 font-medium">Emisión Vida</th>
                  <th className="px-4 py-2 font-medium">Meta</th>
                  <th className="px-4 py-2 font-medium">Cumplimiento</th>
                  <th className="px-4 py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const progress = calculateGoalProgress(r.goal, r.vidaEmission)
                  const closed = r.endDate < today()
                  const met = progress.compliancePct >= 1
                  return (
                    <tr key={r.key}>
                      <td className="px-4 py-2 font-medium text-slate-900">{r.label}</td>
                      <td className="px-4 py-2 text-slate-600">
                        {formatDate(r.startDate)} — {formatDate(r.endDate)}
                      </td>
                      <td className="px-4 py-2 text-slate-600">
                        {r.policiesCount}
                        {r.policiesWithoutPeriod > 0 && (
                          <span
                            className="ml-1 text-amber-600"
                            title={`${r.policiesWithoutPeriod} póliza(s) con Fecha de Emisión fuera de todo período configurado: no suman Emisión Vida porque no hay multiplicador.`}
                          >
                            ({r.policiesWithoutPeriod} sin período)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2 font-medium text-slate-900">{formatCurrency(r.vidaEmission)}</td>
                      <td className="px-4 py-2 text-slate-600">{formatCurrency(r.goal)}</td>
                      <td className="px-4 py-2 text-slate-600">{formatPoints(progress.compliancePct * 100)}</td>
                      <td className="px-4 py-2">
                        {!closed ? (
                          <Badge tone="info" dot>
                            En curso
                          </Badge>
                        ) : met ? (
                          <Badge tone="success" dot>
                            Cumplió
                          </Badge>
                        ) : (
                          <Badge tone="danger" dot>
                            No cumplió
                          </Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Aún no hay pólizas registradas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
