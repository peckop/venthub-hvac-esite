import { describe, expect, it } from 'vitest'

import { istemciIp } from '../istemci_ip'

/**
 * `_shared/istemci_ip.ts` DAVRANIŞ KİLİDİ (STS-59). Beklenen değerler elle yazılmış örneklerdir.
 * Sıra: cf-connecting-ip -> x-forwarded-for SON öğe; x-real-ip OKUNMAZ; yoksa 'bilinmeyen'.
 */

function basliklar(b: Record<string, string>): Headers {
  return new Headers(b)
}

describe('istemciIp', () => {
  it('cf-connecting-ip varsa onu alır ve x-forwarded-for yok sayılır', () => {
    expect(istemciIp(basliklar({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1, 192.0.2.9' }))).toBe('203.0.113.7')
  })

  it('cf yoksa x-forwarded-for SON öğeyi alır', () => {
    expect(istemciIp(basliklar({ 'x-forwarded-for': '198.51.100.1, 192.0.2.50, 192.0.2.9' }))).toBe('192.0.2.9')
  })

  it('istemcinin yazdığı sahte ilk öğe sonucu değiştirmez', () => {
    const a = istemciIp(basliklar({ 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))
    const b = istemciIp(basliklar({ 'x-forwarded-for': '2.2.2.2, 192.0.2.9' }))
    expect(a).toBe('192.0.2.9')
    expect(b).toBe('192.0.2.9')
  })

  it('x-real-ip yok sayılır (tek başına varsa bilinmeyen)', () => {
    expect(istemciIp(basliklar({ 'x-real-ip': '203.0.113.99' }))).toBe('bilinmeyen')
  })

  it('x-real-ip, cf ve x-forwarded-for varken sonucu etkilemez', () => {
    expect(istemciIp(basliklar({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))).toBe('192.0.2.9')
  })

  it('boş öğeler ve boşluklar ayıklanır', () => {
    expect(istemciIp(basliklar({ 'x-forwarded-for': ' 1.1.1.1 , , 192.0.2.9 , ' }))).toBe('192.0.2.9')
  })

  it('başlık yoksa ya da yalnız boşsa bilinmeyen', () => {
    expect(istemciIp(basliklar({}))).toBe('bilinmeyen')
    expect(istemciIp(basliklar({ 'cf-connecting-ip': '   ', 'x-forwarded-for': ' , ' }))).toBe('bilinmeyen')
  })

  it('boş cf-connecting-ip x-forwarded-for sonuna düşer', () => {
    expect(istemciIp(basliklar({ 'cf-connecting-ip': '  ', 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))).toBe('192.0.2.9')
  })

  it('uzun başlık 64 karaktere kırpılır', () => {
    const uzun = 'a'.repeat(200)
    expect(istemciIp(basliklar({ 'cf-connecting-ip': uzun }))).toBe('a'.repeat(64))
    expect(istemciIp(basliklar({ 'x-forwarded-for': `1.1.1.1, ${uzun}` }))).toBe('a'.repeat(64))
  })

  it('get() taşıyan düz nesneyi de kabul eder', () => {
    const duz = { get: (ad: string) => (ad === 'cf-connecting-ip' ? '203.0.113.7' : null) }
    expect(istemciIp(duz)).toBe('203.0.113.7')
  })
})
