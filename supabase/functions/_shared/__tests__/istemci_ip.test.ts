import { describe, expect, it } from 'vitest'

import { ipKabaKovasi56, ipKovasi, istemciIpHam, istemciIpKova, istemciIpKovaKaba } from '../istemci_ip'

/**
 * `_shared/istemci_ip.ts` DAVRANIŞ KİLİDİ (STS-59). Beklenen değerler elle yazılmış örneklerdir (RFC 5737/3849 belge adresleri).
 * Sıra: cf-connecting-ip -> x-forwarded-for SON öğe; x-real-ip OKUNMAZ; yoksa/geçersizse 'bilinmeyen' (kova) ya da '' (ham).
 */

const b = (h: Record<string, string>): Headers => new Headers(h)

describe('istemciIpKova · başlık sırası', () => {
  it('cf-connecting-ip varsa onu alır ve x-forwarded-for yok sayılır', () => {
    expect(istemciIpKova(b({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1, 192.0.2.9' }))).toBe('203.0.113.7')
  })

  it('cf yoksa x-forwarded-for SON öğeyi alır; sahte ilk öğe etkisiz', () => {
    expect(istemciIpKova(b({ 'x-forwarded-for': '198.51.100.1, 192.0.2.50, 192.0.2.9' }))).toBe('192.0.2.9')
    expect(istemciIpKova(b({ 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))).toBe(istemciIpKova(b({ 'x-forwarded-for': '2.2.2.2, 192.0.2.9' })))
  })

  it('x-real-ip yok sayılır', () => {
    expect(istemciIpKova(b({ 'x-real-ip': '203.0.113.99' }))).toBe('bilinmeyen')
    expect(istemciIpKova(b({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))).toBe('192.0.2.9')
  })

  it('boş öğeler ve boşluklar ayıklanır; boş cf XFF sonuna düşer', () => {
    expect(istemciIpKova(b({ 'x-forwarded-for': ' 1.1.1.1 , , 192.0.2.9 , ' }))).toBe('192.0.2.9')
    expect(istemciIpKova(b({ 'cf-connecting-ip': '  ', 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))).toBe('192.0.2.9')
  })

  it('başlık yoksa ya da yalnız boşsa bilinmeyen', () => {
    expect(istemciIpKova(b({}))).toBe('bilinmeyen')
    expect(istemciIpKova(b({ 'cf-connecting-ip': '   ', 'x-forwarded-for': ' , ' }))).toBe('bilinmeyen')
  })

  it('get() taşıyan düz nesneyi de kabul eder', () => {
    expect(istemciIpKova({ get: (ad: string) => (ad === 'cf-connecting-ip' ? '203.0.113.7' : null) })).toBe('203.0.113.7')
  })
})

describe('istemciIpKova · kova indirgeme', () => {
  const k = (ip: string) => istemciIpKova(b({ 'cf-connecting-ip': ip }))

  it('aynı IPv6 /64 içindeki iki adres AYNI kova, başka /64 ayrı', () => {
    expect(k('2001:db8:1:2::1')).toBe('2001:db8:1:2::/64')
    expect(k('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe(k('2001:db8:1:2::1'))
    expect(k('2001:db8:1:3::1')).not.toBe(k('2001:db8:1:2::1'))
  })

  it('IPv4-eşlenmiş IPv6 ile IPv4 aynı kova', () => {
    expect(k('::ffff:1.2.3.4')).toBe('1.2.3.4')
    expect(k('::ffff:102:304')).toBe('1.2.3.4')
    expect(k('1.2.3.4')).toBe(k('::ffff:1.2.3.4'))
  })

  it('portlu adres portu atar (IPv4 ve köşeli parantezli IPv6)', () => {
    expect(k('1.2.3.4:51234')).toBe('1.2.3.4')
    expect(k('[2001:db8:1:2::1]:443')).toBe('2001:db8:1:2::/64')
  })

  it('IPv4 baştaki sıfırlar normalleşir (ondalık; sekizlik YOK): aynı adres aynı kova', () => {
    expect(k('01.2.3.4')).toBe('1.2.3.4')
    expect(k('001.002.003.004')).toBe('1.2.3.4')
    expect(k('010.0.0.1')).toBe('10.0.0.1')
    expect(k('::ffff:001.2.3.4')).toBe('1.2.3.4')
    expect(k('01.2.3.4:80')).toBe('1.2.3.4')
    expect(k('256.1.1.1')).toBe('bilinmeyen')
    expect(k('001.2.3.256')).toBe('bilinmeyen')
  })

  it('geçersiz değerler ORTAK bilinmeyen kovaya düşer (anahtar şişmez)', () => {
    for (const v of ['gecersiz', '1.2.3.999', '::ffff:1.2.3.999', 'a'.repeat(200), '1.2.3', '1:2:3']) expect(k(v), v).toBe('bilinmeyen')
  })

  it('ipKovasi doğrudan: geçersiz bilinmeyen', () => {
    expect(ipKovasi('zzz')).toBe('bilinmeyen')
    expect(ipKovasi('203.0.113.7')).toBe('203.0.113.7')
  })
})

describe('istemciIpKovaKaba · IPv6 /56', () => {
  it('bir /56 bloğu aynı kaba kova; IPv4 ve geçersiz null', () => {
    const a = istemciIpKovaKaba(b({ 'cf-connecting-ip': '2001:db8:cafe:1::1' }))
    expect(a).toBe('2001:db8:cafe:0::/56')
    expect(istemciIpKovaKaba(b({ 'cf-connecting-ip': '2001:db8:cafe:ff:ffff:ffff:ffff:ffff' }))).toBe(a)
    expect(istemciIpKovaKaba(b({ 'cf-connecting-ip': '2001:db8:cafe:100::1' }))).not.toBe(a)
    expect(istemciIpKovaKaba(b({ 'cf-connecting-ip': '203.0.113.7' }))).toBeNull()
    expect(istemciIpKovaKaba(b({ 'cf-connecting-ip': 'gecersiz' }))).toBeNull()
    expect(istemciIpKovaKaba(b({}))).toBeNull()
    expect(ipKabaKovasi56('::ffff:1.2.3.4')).toBeNull()
  })
})

describe('istemciIpHam · ödeme kaydı adresi', () => {
  const h = (ip: string) => istemciIpHam(b({ 'cf-connecting-ip': ip }))

  it('geçerli IPv4 aynen; port atılır', () => {
    expect(h('203.0.113.7')).toBe('203.0.113.7')
    expect(h('203.0.113.7:51234')).toBe('203.0.113.7')
  })

  it('IPv6 /64e ÇEVRİLMEZ: tam adres döner (küçük harf, köşeli parantez ve port atılmış)', () => {
    expect(h('2001:DB8:1:2::1')).toBe('2001:db8:1:2::1')
    expect(h('[2001:db8:1:2::1]:443')).toBe('2001:db8:1:2::1')
    expect(h('2001:db8:1:2::1')).not.toContain('/64')
  })

  it('IPv4-eşlenmiş IPv6 IPv4 olarak döner', () => {
    expect(h('::ffff:1.2.3.4')).toBe('1.2.3.4')
  })

  it('IPv4 baştaki sıfırlar normalleşir, kova ile tutarlı (ham = kova)', () => {
    expect(h('01.2.3.4')).toBe('1.2.3.4')
    expect(h('001.2.3.4')).toBe('1.2.3.4')
    expect(h('010.0.0.1')).toBe('10.0.0.1')
    expect(h('::ffff:001.2.3.4')).toBe('1.2.3.4')
    expect(h('01.2.3.4')).toBe(istemciIpKova(b({ 'cf-connecting-ip': '01.2.3.4' })))
    expect(h('2001:db8::001.2.3.4')).toBe('2001:db8::1.2.3.4')
  })

  it('geçersiz ya da başlıksız istekte boş dize', () => {
    for (const v of ['gecersiz', '1.2.3.999', 'a'.repeat(200)]) expect(h(v), v).toBe('')
    expect(istemciIpHam(b({}))).toBe('')
    expect(istemciIpHam(b({ 'x-real-ip': '203.0.113.7' }))).toBe('')
  })

  it('başlık sırası kova ile aynı (cf önce, XFF son öğe)', () => {
    expect(istemciIpHam(b({ 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))).toBe('192.0.2.9')
    expect(istemciIpHam(b({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1, 192.0.2.9' }))).toBe('203.0.113.7')
  })
})
