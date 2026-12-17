/**
 * Estados de contacto que ya cerraron el seguimiento: el prospecto compró o dijo que no.
 * Un contacto en uno de estos estados NO genera avisos de recontacto ni de cotización por
 * vencer, aunque conserve su fecha (confirmado 2026-12-17). Copia en api/send-daily-alerts.ts
 * (la función serverless no importa nada de src/).
 */
export const CLOSED_CONTACT_STATUSES = ['Convertido a afiliado', 'No quiso la póliza']

const normalize = (s: string) => s.trim().toLowerCase()

/** true si el estado del contacto indica que ya no hay nada que seguir (no debe generar alertas). */
export function isContactFollowUpClosed(status: string | null | undefined): boolean {
  if (!status) return false
  const n = normalize(status)
  return CLOSED_CONTACT_STATUSES.some((s) => normalize(s) === n)
}
