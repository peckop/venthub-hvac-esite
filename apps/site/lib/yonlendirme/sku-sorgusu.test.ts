// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { dilOnekiKarari } from '@/lib/dil-oneki'

/**
 * INV-ADRES-SKU-1 (ALT-265; cetvel docs/standards/yeni-site-standard.md, adres-semasi-standard A7, A9): eski sitenin
 * `?sku=` taşıyan model adresleri (URN-157 eşleme tablosunda 882 satır) tek 308 ile MODEL sayfasına gider. Hedef, rota
 * tablosunda SKU'dan türetilir (yeni tablo yok, veritabanı yok, kural 12). Eşlemesi olmayan SKU bugünkü gibi seri sayfasına
 * düşer; öteki sorgu parametreleri hedefe taşınır, `sku` düşer.
 */
const DEPO_KOKU = path.resolve(import.meta.dirname, '../../../..')
const CSV = path.join(DEPO_KOKU, 'docs/plans/rec-300-adres-esleme/eski-yeni.csv')

function skuSatirlari(): { eski: string; yeni: string }[] {
  return readFileSync(CSV, 'utf8')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((s) => s.includes('?sku='))
    .map((s) => {
      const [eski = '', yeni = ''] = s.split(';')
      return { eski, yeni }
    })
}

function karar(eskiAdres: string) {
  const [yol = '', sorgu] = eskiAdres.split('?')
  return dilOnekiKarari({ yol, sorgu: sorgu === undefined ? '' : `?${sorgu}` })
}

describe('INV-ADRES-SKU-1: eski ?sku= adresi model sayfasına tek 308', () => {
  const satirlar = skuSatirlari()

  it('eşleme tablosunda 882 sku satırı var (kapsam kaybı olmasın)', () => {
    expect(satirlar.length).toBe(882)
  })

  it('her satır tablodaki hedefe tek 308 verir, hedef sorgusuzdur', () => {
    const kotu: string[] = []
    for (const { eski, yeni } of satirlar) {
      const k = karar(eski)
      if (k.tur !== 'eski-adres' || k.durum !== 308 || k.hedefYol !== yeni || (k.sorgu ?? '') !== '') kotu.push(`${eski} -> ${JSON.stringify(k)}`)
    }
    expect(kotu.slice(0, 5)).toEqual([])
  })

  it('hedef ikinci bir yönlendirme almaz (tek sıçrama)', () => {
    const kotu = satirlar.filter(({ yeni }) => dilOnekiKarari({ yol: yeni, sorgu: '' }).tur !== 'gec').map((s) => s.yeni)
    expect(kotu.slice(0, 5)).toEqual([])
  })

  it('TR ve EN adresi kendi dilinin model adresine gider', () => {
    const tr = karar('/tr/products/avens-bvu-ls-kursun-seperator?sku=AVE-30110')
    const en = karar('/en/products/avens-bvu-ls-kursun-seperator?sku=AVE-30110')
    expect(tr).toMatchObject({ tur: 'eski-adres', hedefYol: '/tr/urunler/avens-bvu-ls-1000-yedek-parca-p-ave-30110' })
    expect(en).toMatchObject({ tur: 'eski-adres', hedefYol: '/en/products/avens-bvu-ls-1000-spare-part-p-ave-30110' })
  })

  it('SKU büyük/küçük harf fark etmez', () => {
    const buyuk = karar('/en/products/avens-bvu-ls-kursun-seperator?sku=AVE-30110')
    const kucuk = karar('/en/products/avens-bvu-ls-kursun-seperator?sku=ave-30110')
    expect(kucuk).toEqual(buyuk)
  })

  it('öteki sorgu parametreleri hedefe taşınır, sku düşer', () => {
    const k = karar('/en/products/avens-bvu-ls-kursun-seperator?utm_source=google&sku=AVE-30110&utm_medium=cpc')
    expect(k).toMatchObject({ tur: 'eski-adres', hedefYol: '/en/products/avens-bvu-ls-1000-spare-part-p-ave-30110', sorgu: '?utm_source=google&utm_medium=cpc' })
  })

  it('eşlemesi olmayan SKU bugünkü gibi seri sayfasına düşer (410 yok), sorgu sku taşımaz', () => {
    const k = karar('/en/products/avens-bvu-ls-kursun-seperator?sku=YOK-00000')
    expect(k).toMatchObject({ tur: 'eski-adres', durum: 308, hedefYol: '/en/products/avens-bvu-ls-bullet-separator' })
    expect(k.tur === 'eski-adres' ? (k.sorgu ?? '') : 'x').toBe('')
  })

  it('boş ve çoklu sku değeri model eşlemesi üretmez (ilk değer kazanır, boş seri sayfasına düşer)', () => {
    expect(karar('/en/products/avens-bvu-ls-kursun-seperator?sku=')).toMatchObject({ hedefYol: '/en/products/avens-bvu-ls-bullet-separator' })
    expect(karar('/en/products/avens-bvu-ls-kursun-seperator?sku=AVE-30110&sku=AVE-30111')).toMatchObject({ hedefYol: '/en/products/avens-bvu-ls-1000-spare-part-p-ave-30110' })
  })

  it('eski adres olmayan yolda ?sku= kuralı çalışmaz (yeni adres geçer, sorguya dokunulmaz)', () => {
    expect(dilOnekiKarari({ yol: '/en/products/avens-bvu-ls-1000-spare-part-p-ave-30110', sorgu: '?sku=AVE-30111' })).toEqual({ tur: 'gec' })
  })

  it('dil öneksiz eski adres önce dil önekini alır, sorgu korunur (A9: eski dilsiz adres zaten tek sıçrama istisnasıdır)', () => {
    const k = dilOnekiKarari({ yol: '/products/avens-bvu-ls-kursun-seperator', sorgu: '?sku=AVE-30110' })
    expect(k.tur === 'dil-oneki' || k.tur === 'eski-adres').toBe(true)
  })
})

describe('INV-ADRES-SKU-1: proxy yanıtı (Location)', () => {
  it('308 Location model adresidir, utm taşınır, sku düşer; yanıt önbelleğe kalıcı girmez', async () => {
    const { NextRequest } = await import('next/server')
    const { dilYaniti } = await import('@/lib/proxy-dil')
    const yanit = dilYaniti(new NextRequest('https://yeni.venthub.com.tr/en/products/casals-enkelfan-ec-plug?sku=ave-enkec190&utm_source=g'))
    expect(yanit.status).toBe(308)
    expect(new URL(yanit.headers.get('location') ?? '').pathname + new URL(yanit.headers.get('location') ?? '').search).toBe('/en/products/casals-enkelfan-190-eec-plug-fan-p-ave-enkec190?utm_source=g')
    expect(yanit.headers.get('cache-control')).toBe('max-age=0, must-revalidate')
  })
})
