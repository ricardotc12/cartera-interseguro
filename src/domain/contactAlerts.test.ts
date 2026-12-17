import { describe, expect, it } from 'vitest'
import { isContactFollowUpClosed } from './contactAlerts'

describe('isContactFollowUpClosed', () => {
  it('Convertido a afiliado y No quiso la póliza cierran el seguimiento', () => {
    expect(isContactFollowUpClosed('Convertido a afiliado')).toBe(true)
    expect(isContactFollowUpClosed('No quiso la póliza')).toBe(true)
  })
  it('ignora mayúsculas y espacios sobrantes', () => {
    expect(isContactFollowUpClosed('  convertido A afiliado ')).toBe(true)
  })
  it('los demás estados siguen generando alertas', () => {
    expect(isContactFollowUpClosed('Cotización enviada')).toBe(false)
    expect(isContactFollowUpClosed('No contesta')).toBe(false)
    expect(isContactFollowUpClosed('Pendiente de seguimiento')).toBe(false)
    expect(isContactFollowUpClosed(null)).toBe(false)
  })
})
