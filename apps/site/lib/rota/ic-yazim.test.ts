// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { bilinmeyenAdresKurallari } from '@/lib/bilinmeyen-adres'
import { telefonVaryantKurallari } from '@/lib/mobil-istek'
import { dilYaniti as proxy } from '@/lib/proxy-dil'
import yapilandirma from '../../next.config'
import { icEslemeleri, icYazimKarari, icYazimKurallari } from './ic-yazim'
import { hamTohum } from './ham-tohum'
import { SITE_EKI_KAYITLARI } from './site-eki'
import { ROTA_TABLOSU } from './tablo'

/**
 * INV-YENI-SITE-ICYAZIM-1 (ALT-320, ALT-291): dile göre adı farklı sabit sayfa dışarıda kendi adresinde, içeride tek
 * klasörde; iç yol dışarıdan 404. Beklenen değerler tohum dosyasından HAM okunur (tablo yükleyicisi kanıt sayılmaz).
 */
const ham = hamTohum()
const somut = (adres: string) => adres.replace(/\{[^}]+\}/g, 'X-1')
// STS-78: site eki kayıtları da tablodadır (tohumda yok); iç yazım kuralları onlar için de üretilir.
const siteEki = SITE_EKI_KAYITLARI.map((k) => ({ tr: somut(k.adres.tr), en: somut(k.adres.en) }))
const sabit = [...Object.values(ham.sabit).map((u) => ({ tr: somut(u.tr), en: somut(u.en as string) })), ...siteEki]
const farkli = sabit.filter((u) => u.tr.slice(3) !== u.en.slice(3))

describe('INV-YENI-SITE-ICYAZIM-1 · karar', () => {
  it('enstrüman: tohumda adı farklı sabit sayfa var; arama ve hesap bunlardan', () => {
    expect(farkli.map((u) => u.en)).toEqual(expect.arrayContaining(['/en/search', '/en/account', '/en/checkout/result', '/en/quote/X-1']))
  })

  it.each(farkli)('$en içeride TR klasörüne, iç yol kapalı', ({ tr, en }) => {
    const ic = `/en${tr.slice(3)}`
    expect(icYazimKarari(en)).toEqual({ tur: 'ic', yol: ic })
    expect(icYazimKarari(ic)).toEqual({ tur: 'kapali' })
    expect(icYazimKarari(tr)).toEqual({ tur: 'gec' })
  })

  it('alt yol taşınır ve kapanır; benzer önekli başka adres dokunulmaz', () => {
    expect(icYazimKarari('/en/account/x')).toEqual({ tur: 'ic', yol: '/en/hesap/x' })
    expect(icYazimKarari('/en/hesap/x')).toEqual({ tur: 'kapali' })
    expect(icYazimKarari('/en/accounting')).toEqual({ tur: 'gec' })
    expect(icYazimKarari('/en/hesaplama')).toEqual({ tur: 'gec' })
    expect(icYazimKarari('/en')).toEqual({ tur: 'gec' })
  })

  it('yüzde kodlamalı yazım aynı karara varır; bozuk kodlama hata vermez', () => {
    expect(icYazimKarari('/en/h%65sap')).toEqual({ tur: 'kapali' })
    expect(icYazimKarari('/en/acc%6Funt')).toEqual({ tur: 'ic', yol: '/en/hesap' })
    expect(icYazimKarari('/en/%E0%A4')).toEqual({ tur: 'gec' })
  })

  it('tablodaki hiçbir adres dışarıya kapalı kalmaz', () => {
    const kapali = ROTA_TABLOSU.flatMap((k) => Object.values(k.adres))
      .filter((a) => a !== '')
      .filter((a) => icYazimKarari(somut(a)).tur === 'kapali')
    expect(kapali).toEqual([])
  })

  it('iki dış adres aynı iç klasöre düşmez', () => {
    const icler = icEslemeleri(ROTA_TABLOSU).map((e) => e.ic.join('/'))
    expect(new Set(icler).size).toBe(icler.length)
  })
})

describe('INV-YENI-SITE-ICYAZIM-1 · proxy ve next.config', () => {
  const istek = (yol: string) => proxy(new NextRequest(`https://ornek.test${yol}`))

  it('next.config rewrites: her dış adres için tek kural, iç klasöre; hiçbir hedef başka kuralın kaynağı değil', async () => {
    const yazimlar = await yapilandirma.rewrites?.()
    const kurallar = Array.isArray(yazimlar) ? yazimlar : (yazimlar?.beforeFiles ?? [])
    // ALT-375: önce telefon varyantı kuralları (işaret başlığı varsa `/tr` → `/trm`), sonra dış adres → iç klasör kuralları.
    expect(kurallar).toEqual([...bilinmeyenAdresKurallari(), ...telefonVaryantKurallari(), ...icYazimKurallari()])
    expect(kurallar).toContainEqual({ source: '/en/account/:alt*', destination: '/en/hesap/:alt*' })
    expect(kurallar).toContainEqual({ source: '/en/quote/:p0/:alt*', destination: '/en/teklif/:p0/:alt*' })
    // ALT-375: her dış adres için bir de telefon varyantı kuralı (`/enm/account` → `/enm/hesap`)
    expect(kurallar).toContainEqual({ source: '/enm/account/:alt*', destination: '/enm/hesap/:alt*' })
    expect(kurallar).toHaveLength(farkli.length * 2 + telefonVaryantKurallari().length + bilinmeyenAdresKurallari().length)
    const kaynaklar = new Set(kurallar.map((k) => k.source))
    expect(kurallar.filter((k) => kaynaklar.has(k.destination))).toEqual([])
  })

  it('proxy dış adrese dokunmaz, yazım ya da yönlendirme yapmaz', () => {
    for (const yol of ['/en/account', '/en/search?q=125%20fan', '/tr/hesap']) {
      const yanit = istek(yol)
      expect(yanit.headers.get('x-middleware-next'), yol).toBe('1')
      expect(yanit.headers.get('x-middleware-rewrite'), yol).toBeNull()
    }
  })

  it('iç yol 404 ve dizine kapalı', () => {
    const yanit = istek('/en/hesap')
    expect(yanit.status).toBe(404)
    expect(yanit.headers.get('x-robots-tag')).toBe('noindex')
    expect(yanit.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('sondaki eğik çizgi önce tek 308 ile kırpılır', () => {
    const yanit = istek('/en/account/')
    expect(yanit.status).toBe(308)
    expect(yanit.headers.get('location')).toBe('https://ornek.test/en/account')
  })
})
