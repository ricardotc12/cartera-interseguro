import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useCollectionAlerts, type CollectionAlert } from '@/hooks/useCollectionAlerts'
import { useContactReminders } from '@/hooks/useContactReminders'
import { useQuoteExpiryReminders } from '@/hooks/useQuoteExpiryReminders'
import type { Contact } from '@/types/domain'
import { calculateDaysOverdue } from '@/domain'
import { formatCurrency, formatDate, formatMonthYear } from '@/lib/format'
import { today } from '@/lib/date'

function AlertRow({ payment, tone, text }: { payment: CollectionAlert['payment']; tone: 'danger' | 'warning'; text: string }) {
  return (
    <li>
      <Link to="/cobranza" className="block rounded-lg px-3 py-2 hover:bg-slate-50">
        <p className="text-sm font-medium text-slate-900">
          {payment.affiliate.firstName} {payment.affiliate.lastName}
        </p>
        <p className={`text-xs ${tone === 'danger' ? 'text-red-600' : 'text-amber-600'}`}>
          {formatMonthYear(payment.yearMonth)} · {text} · {formatCurrency(payment.expectedAmount)}
        </p>
      </Link>
    </li>
  )
}

/** Fila de un contacto (recontacto o cotización por vencer): lleva a la pantalla de Contactos. */
function ContactAlertRow({ contact, tone, text }: { contact: Contact; tone: 'danger' | 'warning'; text: string }) {
  return (
    <li>
      <Link to="/contactos" className="block rounded-lg px-3 py-2 hover:bg-slate-50">
        <p className="text-sm font-medium text-slate-900">{contact.fullName}</p>
        <p className={`text-xs ${tone === 'danger' ? 'text-red-600' : 'text-amber-600'}`}>{text}</p>
      </Link>
    </li>
  )
}

function daysText(days: number, dateStr: string, what: 'contactar' | 'vence'): string {
  if (days < 0) return `${Math.abs(days)} día${Math.abs(days) === 1 ? '' : 's'} de atraso`
  if (days === 0) return what === 'contactar' ? `contactar hoy (${formatDate(dateStr)})` : `vence hoy (${formatDate(dateStr)})`
  return what === 'contactar' ? `contactar en ${days} día${days === 1 ? '' : 's'} (${formatDate(dateStr)})` : `vence en ${days} día${days === 1 ? '' : 's'} (${formatDate(dateStr)})`
}

export function NotificationsBell() {
  const { overdue, upcoming, total: collectionTotal, loading, daysUntilDue } = useCollectionAlerts()
  const contactAlerts = useContactReminders()
  const quoteAlerts = useQuoteExpiryReminders()
  const contactRows = [...contactAlerts.overdue, ...contactAlerts.upcoming]
  const quoteRows = [...quoteAlerts.overdue, ...quoteAlerts.upcoming]
  const total = collectionTotal + contactAlerts.total + quoteAlerts.total
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [open])

  if (loading) return null

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-lg p-2 text-white/90 hover:bg-white/10"
        title="Alertas"
        aria-label="Alertas"
      >
        <Bell className="h-5 w-5" />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold leading-none text-white">
            {total > 9 ? '9+' : total}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 px-3 py-2">
            <p className="text-sm font-semibold text-slate-900">Alertas</p>
          </div>
          <div className="max-h-96 overflow-y-auto p-2">
            {total === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-slate-400">No tienes alertas pendientes.</p>
            ) : (
              <>
                {overdue.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-red-600">Pagos vencidos</p>
                    <ul className="space-y-0.5">
                      {overdue.map(({ payment, dueDate }) => (
                        <AlertRow
                          key={payment.id}
                          payment={payment}
                          tone="danger"
                          text={`${calculateDaysOverdue(dueDate, today())} días de atraso`}
                        />
                      ))}
                    </ul>
                  </div>
                )}
                {upcoming.length > 0 && (
                  <div>
                    <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-amber-600">Por vencer</p>
                    <ul className="space-y-0.5">
                      {upcoming.map(({ payment, dueDate }) => {
                        const days = daysUntilDue(dueDate, today())
                        return (
                          <AlertRow
                            key={payment.id}
                            payment={payment}
                            tone="warning"
                            text={days === 0 ? `vence hoy (${formatDate(dueDate)})` : `vence en ${days} día${days === 1 ? '' : 's'}`}
                          />
                        )
                      })}
                    </ul>
                  </div>
                )}
                {contactRows.length > 0 && (
                  <div className="mt-2">
                    <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Volver a contactar</p>
                    <ul className="space-y-0.5">
                      {contactRows.map((r) => (
                        <ContactAlertRow
                          key={r.contact.id}
                          contact={r.contact}
                          tone={r.daysUntil < 0 ? 'danger' : 'warning'}
                          text={daysText(r.daysUntil, r.contact.nextContactDate as string, 'contactar')}
                        />
                      ))}
                    </ul>
                  </div>
                )}
                {quoteRows.length > 0 && (
                  <div className="mt-2">
                    <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Cotizaciones por vencer</p>
                    <ul className="space-y-0.5">
                      {quoteRows.map((r) => (
                        <ContactAlertRow
                          key={r.contact.id}
                          contact={r.contact}
                          tone={r.daysUntil < 0 ? 'danger' : 'warning'}
                          text={daysText(r.daysUntil, r.contact.quoteExpiryDate as string, 'vence')}
                        />
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
