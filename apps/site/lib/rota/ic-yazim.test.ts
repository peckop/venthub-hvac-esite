// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { proxy } from '@/proxy'
import { icEslemeleri, icYazimKarari } from './ic-yazim'
import { hamTohum } from './ham-tohum'
import { ROTA_TABLOSU } from './tablo'

/**
 * INV-YENI-SITE-ICYAZIM-1 (ALT-320, ALT-291): dile göre adı farklı sabit sayfa dışarıda kendi adresinde, içeride tek
 * klasörde; iç yol dışarıdan 404. Beklenen değerler tohum dosyasından HAM okunur (tablo yükleyicisi kanıt sayılmaz).
 */
const ham = hamTohum()
const somut = (adres: string) => adres.replace(/\{[^}]+\}/g, 'X-1')
const sabit = Object.values(ham.sabit).map((u) => ({ tr: somut(u.tr), en: somut(u.en as string) }))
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

describe('INV-YENI-SITE-ICYAZIM-1 · proxy yanıtı', () => {
  const istek = (yol: string) => proxy(new NextRequest(`https://ornek.test${yol}`))
  const icHedef = (yol: string) => istek(yol).headers.get('x-middleware-rewrite')

  it('dış adres yazılır, sorgu korunur, yönlendirme yok', () => {
    expect(icHedef('/en/search?q=125%20fan')).toBe('https://ornek.test/en/arama?q=125%20fan')
    expect(icHedef('/en/account')).toBe('https://ornek.test/en/hesap')
    expect(istek('/en/account').headers.get('location')).toBeNull()
  })

  it('iç yol eşleşmeyen üç parçaya yazılır; TR adresi dokunulmaz', () => {
    expect(icHedef('/en/hesap')).toBe('https://ornek.test/tr/_kapali/_kapali/_kapali')
    expect(icHedef('/tr/hesap')).toBeNull()
    expect(icHedef('/tr/arama')).toBeNull()
  })

  it('sondaki eğik çizgi önce tek 308 ile kırpılır', () => {
    const yanit = istek('/en/account/')
    expect(yanit.status).toBe(308)
    expect(yanit.headers.get('location')).toBe('https://ornek.test/en/account')
  })
})
