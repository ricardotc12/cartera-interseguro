import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { FormField, fieldClass } from '@/components/ui/FormField'
import { TierEditor, newTierRow, type TierRowState } from './TierEditor'
import { IncentiveTierEditor, newIncentiveTierRow, type IncentiveTierRowState } from './IncentiveTierEditor'
import type { IncentiveTierInput, PeriodInput, PeriodRulesPayload, PeriodWithRules } from '@/hooks/usePeriodsAdmin'
import type { CollectionFactorRule, IcvFactorRule, IncentiveRule } from '@/types/domain'

type RuleSource = 'keep' | 'copy' | 'new'

interface PeriodFormPageProps {
  mode: 'create' | 'edit' | 'view'
  /** Período anterior disponible para copiar/mantener reglas (solo en modo 'create'). */
  sourcePeriod?: PeriodWithRules
  /** Período que se está editando o viendo. */
  editingPeriod?: PeriodWithRules
  onSubmit: (period: PeriodInput, rules: PeriodRulesPayload, options?: { editRulesOnClosed?: boolean }) => Promise<{ error: string | null }>
  onCancel: () => void
}

function incentiveRulesToRows(rules: IncentiveRule[]): IncentiveTierRowState[] {
  return rules.map((r) => ({
    id: r.id,
    min: String(r.min),
    max: r.max == null ? '' : String(r.max),
    valueType: r.valueType,
    value: r.valueType === 'fixed' ? String(r.fixedAmount) : String(r.percentage * 100),
  }))
}

function factorRulesToRows(rules: (CollectionFactorRule | IcvFactorRule)[]): TierRowState[] {
  return rules.map((r) => ({ id: r.id, min: String(r.min), max: r.max == null ? '' : String(r.max), value: String(r.factor) }))
}

function rowsToIncentivePayload(rows: IncentiveTierRowState[]): IncentiveTierInput[] {
  return rows
    .filter((r) => r.min !== '' && r.value !== '')
    .map((r) =>
      r.valueType === 'fixed'
        ? { min: Number(r.min), max: r.max === '' ? null : Number(r.max), valueType: 'fixed' as const, fixedAmount: Number(r.value) }
        : { min: Number(r.min), max: r.max === '' ? null : Number(r.max), valueType: 'percentage' as const, percentage: Number(r.value) / 100 },
    )
}

function rowsToFactorPayload(rows: TierRowState[]) {
  return rows
    .filter((r) => r.min !== '' && r.value !== '')
    .map((r) => ({ min: Number(r.min), max: r.max === '' ? null : Number(r.max), factor: Number(r.value) }))
}

export function PeriodFormPage({ mode, sourcePeriod, editingPeriod, onSubmit, onCancel }: PeriodFormPageProps) {
  const base = editingPeriod ?? sourcePeriod
  const [ruleSource, setRuleSource] = useState<RuleSource>(mode === 'create' && sourcePeriod ? 'keep' : 'new')

  const [name, setName] = useState(editingPeriod?.name ?? '')
  const [startDate, setStartDate] = useState(editingPeriod?.startDate ?? '')
  const [endDate, setEndDate] = useState(editingPeriod?.endDate ?? '')
  const [vidaEmissionGoal, setVidaEmissionGoal] = useState(String(base?.vidaEmissionGoal ?? ''))
  const [vidaEmissionMultiplier, setVidaEmissionMultiplier] = useState(String(base?.vidaEmissionMultiplier ?? '10'))
  const [icvGoal, setIcvGoal] = useState(base?.icvGoal != null ? String(base.icvGoal) : '')
  const [collectionGoal, setCollectionGoal] = useState(base?.collectionGoal != null ? String(base.collectionGoal) : '')
  const [notes, setNotes] = useState(base?.notes ?? '')

  const [incentiveRows, setIncentiveRows] = useState<IncentiveTierRowState[]>(
    base ? incentiveRulesToRows(base.incentiveRules) : [newIncentiveTierRow()],
  )
  const [collectionRows, setCollectionRows] = useState<TierRowState[]>(
    base ? factorRulesToRows(base.collectionFactorRules) : [newTierRow()],
  )
  const [icvRows, setIcvRows] = useState<TierRowState[]>(base ? factorRulesToRows(base.icvFactorRules) : [newTierRow()])

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // En un período cerrado las reglas arrancan protegidas; la asesora puede desbloquearlas a propósito para corregirlas.
  const [rulesUnlocked, setRulesUnlocked] = useState(false)
  const [confirmingUnlock, setConfirmingUnlock] = useState(false)

  const readOnly = mode === 'view'
  // Un período cerrado se puede seguir editando para corregir nombre/fechas/notas (ej. el
  // cierre real cayó un día después por caer domingo) — pero sus reglas de cálculo ya
  // aplicadas (meta, multiplicador, tramos) quedan protegidas, igual que ya hace el hook.
  const closedPeriod = mode === 'edit' && editingPeriod?.status === 'closed'
  const locked = closedPeriod && !rulesUnlocked
  const rulesReadOnly = readOnly || locked || (mode === 'create' && ruleSource === 'keep')

  function applyRuleSource(next: RuleSource) {
    setRuleSource(next)
    if (!sourcePeriod) return
    if (next === 'new') {
      setIncentiveRows([newIncentiveTierRow()])
      setCollectionRows([newTierRow()])
      setIcvRows([newTierRow()])
    } else {
      setIncentiveRows(incentiveRulesToRows(sourcePeriod.incentiveRules))
      setCollectionRows(factorRulesToRows(sourcePeriod.collectionFactorRules))
      setIcvRows(factorRulesToRows(sourcePeriod.icvFactorRules))
    }
  }

  function validate(): boolean {
    const errors: Record<string, string> = {}
    if (!name.trim()) errors.name = 'Ingresa un nombre para el período.'
    if (!startDate) errors.startDate = 'Ingresa la fecha de inicio.'
    if (!endDate) errors.endDate = 'Ingresa la fecha de fin.'
    if (startDate && endDate && endDate < startDate) errors.endDate = 'La fecha de fin debe ser posterior a la de inicio.'
    const goal = Number(vidaEmissionGoal)
    if (!vidaEmissionGoal || !Number.isFinite(goal) || goal < 0) errors.vidaEmissionGoal = 'Ingresa una meta válida.'
    const multiplier = Number(vidaEmissionMultiplier)
    if (!vidaEmissionMultiplier || !Number.isFinite(multiplier) || multiplier <= 0) errors.vidaEmissionMultiplier = 'Ingresa un multiplicador válido.'
    if (rowsToIncentivePayload(incentiveRows).length === 0) errors.incentiveRows = 'Agrega al menos un tramo de incentivo.'
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitError(null)
    if (readOnly) return
    if (!validate()) return

    setSubmitting(true)
    const result = await onSubmit(
      {
        name: name.trim(),
        startDate,
        endDate,
        vidaEmissionGoal: Number(vidaEmissionGoal),
        vidaEmissionMultiplier: Number(vidaEmissionMultiplier),
        icvGoal: icvGoal ? Number(icvGoal) : null,
        collectionGoal: collectionGoal ? Number(collectionGoal) : null,
        notes: notes.trim() || null,
      },
      {
        incentiveRules: rowsToIncentivePayload(incentiveRows),
        collectionFactorRules: rowsToFactorPayload(collectionRows),
        icvFactorRules: rowsToFactorPayload(icvRows),
      },
      { editRulesOnClosed: closedPeriod && rulesUnlocked },
    )
    setSubmitting(false)

    if (result.error) {
      setSubmitError(result.error)
      return
    }
    onCancel()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {mode === 'create' && sourcePeriod && (
        <Card>
          <CardBody>
            <p className="mb-3 text-sm font-medium text-slate-700">
              ¿Deseas utilizar las reglas del período anterior ({sourcePeriod.name})?
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                [
                  { value: 'keep', label: 'Mantener reglas anteriores', desc: 'Copia exacta, sin editar tramos.' },
                  { value: 'copy', label: 'Copiar y modificar', desc: 'Parte de las reglas anteriores y ajústalas.' },
                  { value: 'new', label: 'Crear reglas nuevas', desc: 'Empieza desde cero.' },
                ] as const
              ).map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => applyRuleSource(opt.value)}
                  className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                    ruleSource === opt.value ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="font-medium text-slate-900">{opt.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{opt.desc}</p>
                </button>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-700">Datos del período</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Nombre" htmlFor="name" error={fieldErrors.name}>
              <input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={readOnly}
                placeholder="Ej. Setiembre 2026"
                className={fieldClass(!!fieldErrors.name)}
              />
            </FormField>
            <div />
            <FormField label="Fecha de inicio" htmlFor="startDate" error={fieldErrors.startDate}>
              <input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={readOnly}
                className={fieldClass(!!fieldErrors.startDate)}
              />
            </FormField>
            <FormField label="Fecha de fin" htmlFor="endDate" error={fieldErrors.endDate}>
              <input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={readOnly}
                className={fieldClass(!!fieldErrors.endDate)}
              />
            </FormField>
            <FormField label="Meta Emisión Vida (S/)" htmlFor="vidaEmissionGoal" error={fieldErrors.vidaEmissionGoal}>
              <input
                id="vidaEmissionGoal"
                type="number"
                min="0"
                step="0.01"
                value={vidaEmissionGoal}
                onChange={(e) => setVidaEmissionGoal(e.target.value)}
                disabled={readOnly || locked}
                className={fieldClass(!!fieldErrors.vidaEmissionGoal)}
              />
            </FormField>
            <FormField
              label="Multiplicador Emisión Vida"
              htmlFor="vidaEmissionMultiplier"
              error={fieldErrors.vidaEmissionMultiplier}
              hint="Emisión Vida = Monto Afiliación × este multiplicador"
            >
              <input
                id="vidaEmissionMultiplier"
                type="number"
                min="0"
                step="0.1"
                value={vidaEmissionMultiplier}
                onChange={(e) => setVidaEmissionMultiplier(e.target.value)}
                disabled={readOnly || locked}
                className={fieldClass(!!fieldErrors.vidaEmissionMultiplier)}
              />
            </FormField>
            <FormField label="Meta ICV (%)" htmlFor="icvGoal" hint="Opcional">
              <input
                id="icvGoal"
                type="number"
                min="0"
                step="0.01"
                value={icvGoal}
                onChange={(e) => setIcvGoal(e.target.value)}
                disabled={readOnly || locked}
                className={fieldClass()}
              />
            </FormField>
            <FormField label="Objetivo de Cobranza (%)" htmlFor="collectionGoal" hint="Opcional">
              <input
                id="collectionGoal"
                type="number"
                min="0"
                step="0.01"
                value={collectionGoal}
                onChange={(e) => setCollectionGoal(e.target.value)}
                disabled={readOnly || locked}
                className={fieldClass()}
              />
            </FormField>
          </div>
          <FormField label="Notas" htmlFor="notes">
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={readOnly}
              rows={2}
              className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-400"
            />
          </FormField>
        </CardBody>
      </Card>

      {locked && (
        <div className="space-y-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          <p>
            Este período está cerrado: puedes corregir el nombre, las fechas y las notas (ej. si el cierre real cayó un
            día después). La meta, el multiplicador y los tramos quedan protegidos para no mover el historial de
            incentivos ya calculado.
          </p>
          {!confirmingUnlock ? (
            <Button type="button" variant="secondary" onClick={() => setConfirmingUnlock(true)}>
              Corregir meta y tramos
            </Button>
          ) : (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-white p-3">
              <p>
                Si cambias la meta, el multiplicador o los tramos de un período cerrado, los incentivos y porcentajes de
                ese período se recalcularán con los valores nuevos. Úsalo solo para corregir un dato que quedó mal.
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={() => setConfirmingUnlock(false)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setRulesUnlocked(true)
                    setConfirmingUnlock(false)
                  }}
                >
                  Sí, quiero corregirlos
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      {closedPeriod && rulesUnlocked && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          Estás corrigiendo las reglas de un período cerrado: al guardar, sus incentivos se recalcularán con estos valores.
        </p>
      )}

      <Card>
        <CardBody className="space-y-6">
          <div>
            <IncentiveTierEditor rows={incentiveRows} onChange={setIncentiveRows} readOnly={rulesReadOnly} />
            {fieldErrors.incentiveRows && <p className="mt-1 text-xs text-red-600">{fieldErrors.incentiveRows}</p>}
          </div>
          <TierEditor
            title="Tramos de Factor Cobranza (según Ratio de Cobranza en %)"
            rows={collectionRows}
            onChange={setCollectionRows}
            minLabel="Ratio Cobranza"
            valueLabel="Factor"
            minUnit="%"
            readOnly={rulesReadOnly}
          />
          <TierEditor
            title="Tramos de Factor ICV (según % ICV)"
            rows={icvRows}
            onChange={setIcvRows}
            minLabel="% ICV"
            valueLabel="Factor"
            minUnit="%"
            readOnly={rulesReadOnly}
          />
        </CardBody>
      </Card>

      {submitError && <p className="text-sm text-red-600">{submitError}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          {readOnly ? 'Cerrar' : 'Cancelar'}
        </Button>
        {!readOnly && (
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Guardando…' : mode === 'edit' ? 'Guardar cambios' : 'Crear período'}
          </Button>
        )}
      </div>
    </form>
  )
}
