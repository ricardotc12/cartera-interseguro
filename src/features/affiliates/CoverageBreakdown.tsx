import { useState } from 'react'
import { Info } from 'lucide-react'
import { fieldClass } from '@/components/ui/FormField'
import { formatCurrency } from '@/lib/format'
import { COVERAGES, DEFAULT_USD_EXCHANGE_RATE, calculateCollectionAmount, calculateEmissionAmount, penToUsd, usdToPen } from '@/domain'
import type { CoverageCode, Modalidad, PolicyCoverage } from '@/types/domain'

export interface CoverageRowState {
  code: CoverageCode
  checked: boolean
  /** String para enlazar directo al input; '' = aún no se ingresa monto. */
  amount: string
  /** Mismo monto expresado en dólares (solo ayuda de captura; lo que se guarda siempre es el monto en soles). */
  usd: string
  /** Cuál de los dos campos tipeó el agente por última vez: si cambia el tipo de cambio, el otro se recalcula desde éste. */
  source: 'pen' | 'usd'
}

const MODALIDAD_OPTIONS: { value: Modalidad; label: string }[] = [
  { value: 'mensual', label: 'Mensual' },
  { value: 'trimestral', label: 'Trimestral' },
  { value: 'semestral', label: 'Semestral' },
  { value: 'anual', label: 'Anual' },
]

/** Arranca el checklist sin nada premarcado (ni siquiera las obligatorias*, el agente decide); en edición, precarga montos/marcas existentes. */
export function createInitialCoverageRows(existing?: PolicyCoverage[]): CoverageRowState[] {
  return COVERAGES.map(({ code }) => {
    const current = existing?.find((c) => c.coverageCode === code)
    return {
      code,
      checked: !!current,
      amount: current ? String(current.amount) : '',
      usd: current ? String(penToUsd(current.amount, DEFAULT_USD_EXCHANGE_RATE)) : '',
      source: 'pen' as const,
    }
  })
}

/** Solo las coberturas marcadas con un monto numérico válido pasan a guardarse. */
export function coverageRowsToInputs(rows: CoverageRowState[]): { coverageCode: CoverageCode; amount: number }[] {
  return rows
    .filter((r) => r.checked && r.amount !== '' && Number.isFinite(Number(r.amount)))
    .map((r) => ({ coverageCode: r.code, amount: Number(r.amount) }))
}

/** Toda cobertura marcada necesita un monto válido (>= 0) ingresado para poder guardar la póliza. */
export function validateCoverageRows(rows: CoverageRowState[]): string | null {
  const missing = rows.some((r) => r.checked && (r.amount === '' || !Number.isFinite(Number(r.amount)) || Number(r.amount) < 0))
  return missing ? 'Ingresa un monto válido para cada cobertura marcada.' : null
}

interface CoverageBreakdownProps {
  rows: CoverageRowState[]
  onChange: (rows: CoverageRowState[]) => void
  modalidad: Modalidad
  onModalidadChange: (modalidad: Modalidad) => void
  error?: string | null
}

export function CoverageBreakdown({ rows, onChange, modalidad, onModalidadChange, error }: CoverageBreakdownProps) {
  const [rateText, setRateText] = useState(String(DEFAULT_USD_EXCHANGE_RATE))
  const rate = Number(rateText)
  const rateValid = Number.isFinite(rate) && rate > 0
  const inputs = coverageRowsToInputs(rows)
  const emissionAmount = calculateEmissionAmount(inputs)
  const collectionAmount = calculateCollectionAmount(inputs)

  /** Al cambiar el tipo de cambio se conserva lo último tipeado (soles o dólares) y se recalcula el otro campo. */
  function changeRate(text: string) {
    setRateText(text)
    const r = Number(text)
    if (!Number.isFinite(r) || r <= 0) return
    onChange(
      rows.map((row) => {
        if (row.amount === '' && row.usd === '') return row
        return row.source === 'usd' ? { ...row, amount: String(usdToPen(Number(row.usd), r)) } : { ...row, usd: String(penToUsd(Number(row.amount), r)) }
      }),
    )
  }

  function updateRow(code: CoverageCode, patch: Partial<CoverageRowState>) {
    onChange(rows.map((r) => (r.code === code ? { ...r, ...patch } : r)))
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="modalidad" className="mb-1 block text-sm font-medium text-slate-700">
          Modalidad
        </label>
        <select
          id="modalidad"
          value={modalidad}
          onChange={(e) => onModalidadChange(e.target.value as Modalidad)}
          className={fieldClass()}
        >
          {MODALIDAD_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-400">Cada cuántos meses le toca pagar al cliente.</p>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">Desglose de coberturas</p>
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <label htmlFor="tipo-cambio" className="font-medium">
            Tipo de cambio (S/ por US$ 1)
          </label>
          <input
            id="tipo-cambio"
            type="number"
            min="0"
            step="0.001"
            value={rateText}
            onChange={(e) => changeRate(e.target.value)}
            className="h-8 w-24 rounded-lg border border-slate-300 bg-white px-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <span className="text-slate-400">Escribe cada monto en soles o en dólares; el otro campo se calcula solo. Se guarda en soles.</span>
          {!rateValid && <span className="w-full text-red-600">Ingresa un tipo de cambio mayor a 0 para usar dólares.</span>}
        </div>
        <div className="space-y-2 rounded-lg border border-slate-200 p-3">
          {rows.map((row) => {
            const def = COVERAGES.find((c) => c.code === row.code)!
            return (
              <div key={row.code} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <input
                  type="checkbox"
                  checked={row.checked}
                  onChange={(e) =>
                    updateRow(row.code, { checked: e.target.checked, amount: e.target.checked ? row.amount : '', usd: e.target.checked ? row.usd : '' })
                  }
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-brand-600"
                />
                <span className="min-w-[9rem] flex-1 text-sm text-slate-700">
                  {def.label}
                  {def.mandatory && (
                    <span className="ml-0.5 text-red-500" title="Cobertura obligatoria">
                      *
                    </span>
                  )}
                </span>
                <div className="flex shrink-0 gap-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="S/"
                    aria-label={`${def.label} en soles`}
                    value={row.amount}
                    disabled={!row.checked}
                    onChange={(e) => {
                      const v = e.target.value
                      updateRow(row.code, {
                        amount: v,
                        source: 'pen',
                        usd: v !== '' && Number.isFinite(Number(v)) && rateValid ? String(penToUsd(Number(v), rate)) : '',
                      })
                    }}
                    className="h-9 w-24 rounded-lg border border-slate-300 px-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-400"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="US$"
                    aria-label={`${def.label} en dólares`}
                    value={row.usd}
                    disabled={!row.checked || !rateValid}
                    onChange={(e) => {
                      const v = e.target.value
                      updateRow(row.code, {
                        usd: v,
                        source: 'usd',
                        amount: v !== '' && Number.isFinite(Number(v)) && rateValid ? String(usdToPen(Number(v), rate)) : '',
                      })
                    }}
                    className="h-9 w-24 rounded-lg border border-slate-300 px-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
              </div>
            )
          })}
        </div>
        <p className="mt-1 text-xs text-slate-400">* Coberturas obligatorias del producto.</p>
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-primary-50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-primary-700">Monto de Emisión (Comisionable)</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{formatCurrency(emissionAmount)}</p>
        </div>
        <div className="rounded-lg bg-emerald-50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">Monto de Cobranza (Recaudo Cliente)</p>
          <p className="mt-1 text-lg font-bold text-slate-900">{formatCurrency(collectionAmount)}</p>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>El Monto de Emisión impacta en el cálculo de sueldo/meta; el Monto de Cobranza impacta en la efectividad de recaudo.</p>
      </div>
    </div>
  )
}
