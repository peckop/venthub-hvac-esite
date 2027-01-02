// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { panelOlcumAcikMi, yerelHostMu } from './ortam'

/**
 * Panel ölçüm yolu kilitleri (TSR-257 ek): üç kilit birlikte; biri eksikse kapalı. Kaynak taraması (üretim yetki
 * kapısından bağımsızlık, dinamik içe alma) `rota.test.ts`'dedir.
 */
const ACIK = { NODE_ENV: 'development', VENTHUB_OLCUM_PANEL: '1' } as const

describe('panelOlcumAcikMi: üç kilit birlikte', () => {
  it('üretimde (NODE_ENV=production) değişken ve host doğru olsa bile KAPALI', () => {
    expect(panelOlcumAcikMi({ NODE_ENV: 'production', VENTHUB_OLCUM_PANEL: '1' }, 'localhost:3000')).toBe(false)
    expect(panelOlcumAcikMi({ NODE_ENV: 'production', VENTHUB_OLCUM_PANEL: '1' }, '127.0.0.1')).toBe(false)
  })

  it('değişken yok, boş ya da yanlış değerse KAPALI (yalnız "1" açar; varsayılan kapalı)', () => {
    for (const deger of [undefined, '', '0', 'true', 'evet', ' 1', '1 ', '11', 'dolu']) {
      expect(panelOlcumAcikMi({ NODE_ENV: 'development', VENTHUB_OLCUM_PANEL: deger }, 'localhost:3000'), String(deger)).toBe(false)
    }
  })

  it('host yerel değilse KAPALI (ağdan gelen istek ölçüm yolunu görmez)', () => {
    for (const host of [undefined, null, '', 'yeni.venthub.com.tr', 'venthub.com.tr', '192.168.1.5:3000', 'localhost.evil.com', '127.0.0.1.evil.com', 'evil.com:80@localhost', 'localhost:abc', '[::1]evil', '[::1', '0.0.0.0:3000']) {
      expect(panelOlcumAcikMi(ACIK, host), String(host)).toBe(false)
    }
  })

  it('vekil başlığı (x-forwarded-host) yerel değilse KAPALI; yerel ya da yoksa açık', () => {
    expect(panelOlcumAcikMi(ACIK, 'localhost:3000', 'yeni.venthub.com.tr')).toBe(false)
    expect(panelOlcumAcikMi(ACIK, 'localhost:3000', 'localhost:3000')).toBe(true)
    expect(panelOlcumAcikMi(ACIK, 'localhost:3000', null)).toBe(true)
    expect(panelOlcumAcikMi(ACIK, 'localhost:3000', undefined)).toBe(true)
  })

  it('geliştirmede ve testte, "1" ile ve yerel hostta açılır (portlu, portsuz, büyük harf, IPv6)', () => {
    for (const host of ['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:3000', '[::1]', '[::1]:3000', 'LOCALHOST:3000']) {
      expect(panelOlcumAcikMi(ACIK, host), host).toBe(true)
    }
    expect(panelOlcumAcikMi({ NODE_ENV: 'test', VENTHUB_OLCUM_PANEL: '1' }, 'localhost')).toBe(true)
  })

  it('NODE_ENV tanımsızsa (üretim olmadığı kanıtlanamaz) yalnız açık değişkenle ve yerel hostla açılır; üretim sözcüğü her durumda kapatır', () => {
    expect(panelOlcumAcikMi({ VENTHUB_OLCUM_PANEL: '1' }, 'localhost')).toBe(true)
    expect(panelOlcumAcikMi({ NODE_ENV: 'production', VENTHUB_OLCUM_PANEL: '1' }, 'localhost')).toBe(false)
  })
})

describe('yerelHostMu: yalnız tam eşleşme', () => {
  it('yerel adlar', () => {
    for (const host of ['localhost', 'localhost:3000', '127.0.0.1:80', '[::1]:3000']) expect(yerelHostMu(host), host).toBe(true)
  })
  it('benzer ama yerel olmayan adlar', () => {
    for (const host of ['mylocalhost', 'localhostx:3000', 'a.localhost', '127.0.0.10', undefined, null, '']) expect(yerelHostMu(host), String(host)).toBe(false)
  })
})
