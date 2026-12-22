import { describe, expect, it } from 'vitest'
import { capaKimligi } from './capa-kimligi'

describe('capaKimligi (TSR-181)', () => {
  it('# işaretini atar ve yüzde kodlamasını çözer', () => {
    expect(capaKimligi('#sss')).toBe('sss')
    expect(capaKimligi('#il-konu')).toBe('il-konu')
    expect(capaKimligi('#%C3%BCr%C3%BCn')).toBe('ürün')
    expect(capaKimligi('')).toBe('')
  })

  it('bozuk yüzde kodlaması hata fırlatmaz, ham değere döner (sayfa hata ekranına düşmez)', () => {
    expect(() => capaKimligi('#%')).not.toThrow()
    expect(capaKimligi('#%')).toBe('%')
    expect(capaKimligi('#%E0%A4%A')).toBe('%E0%A4%A')
  })
})
