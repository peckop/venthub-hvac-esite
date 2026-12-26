import { describe, expect, it } from 'vitest'

import { type KayitliIstek, KIRACI, sahteIstemci } from '@/lib/panel/urun-iliskileri/test-destek'

import { komsulariOku } from './kart-komsu'

/** URN-404 (UK-18): SKU sırasındaki önceki ve sonraki ürün. Gerçek istemci, sahte fetch (ağ yok). */
const satir = (sku: string, tr: string | null, en: string | null = null) => ({ sku, ad_tr: tr, ad_en: en })

describe('komsulariOku', () => {
  it('önceki = SKU küçük olanların en büyüğü, sonraki = SKU büyük olanların en küçüğü; ikisi de açık kiracı süzgeçli, yalnız GET', async () => {
    const istekler: KayitliIstek[] = []
    const istemci = sahteIstemci((i) => {
      const lt = i.adres.searchParams.get('sku')
      return { veri: lt?.startsWith('lt.') === true ? [satir('FAN-0', 'Fan sıfır', 'Fan zero')] : [satir('FAN-2', 'Fan iki')] }
    }, istekler)
    const sonuc = await komsulariOku(istemci, KIRACI, 'FAN-1', 'tr')
    expect(sonuc).toEqual({ onceki: { sku: 'FAN-0', ad: 'Fan sıfır' }, sonraki: { sku: 'FAN-2', ad: 'Fan iki' }, okunamadi: [] })
    expect(istekler).toHaveLength(2)
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
      expect(i.adres.searchParams.get('limit')).toBe('1')
    }
    const onceki = istekler.find((i) => i.adres.searchParams.get('sku')?.startsWith('lt.') === true)
    const sonraki = istekler.find((i) => i.adres.searchParams.get('sku')?.startsWith('gt.') === true)
    expect(onceki?.adres.searchParams.get('sku')).toBe('lt.FAN-1')
    expect(onceki?.adres.searchParams.get('order')).toBe('sku.desc')
    expect(sonraki?.adres.searchParams.get('sku')).toBe('gt.FAN-1')
    expect(sonraki?.adres.searchParams.get('order')).toBe('sku.asc')
  })

  it('sayaç: sıra = küçük SKU sayısı + 1, toplam = küçükler + 1 + büyükler (tek tür SKU sırası); iki sorgu da sayım ister, ek sorgu yok', async () => {
    const istekler: KayitliIstek[] = []
    const lt = (i: KayitliIstek): boolean => i.adres.searchParams.get('sku')?.startsWith('lt.') === true
    const sonuc = await komsulariOku(sahteIstemci((i) => (lt(i) ? { veri: [satir('A-4', 'a')], toplam: 4 } : { veri: [satir('A-6', 'b')], toplam: 1301 }), istekler), KIRACI, 'A-5', 'tr')
    expect(sonuc.sayac).toEqual({ sira: 5, toplam: 1306 })
    expect(istekler).toHaveLength(2)
    // İlk ürün: öncesinde kayıt yok (sayı 0): sıra 1; "0" sıra olarak yazılmaz.
    const ilk = await komsulariOku(sahteIstemci((i) => (lt(i) ? { veri: [], toplam: 0 } : { veri: [satir('A-2', 'b')], toplam: 1305 })), KIRACI, 'A-1', 'tr')
    expect(ilk.sayac).toEqual({ sira: 1, toplam: 1306 })
  })

  it('sayaç: sayım gelmediyse ya da bir yön okunamadıysa sayaç YOK (0 yazılmaz)', async () => {
    const sayimsiz = await komsulariOku(sahteIstemci(() => ({ veri: [satir('X', 'x')] })), KIRACI, 'M', 'tr')
    expect('sayac' in sayimsiz).toBe(false)
    const yarim = await komsulariOku(sahteIstemci((i) => (i.adres.searchParams.get('sku')?.startsWith('lt.') === true ? { kod: '42501' } : { veri: [satir('Z', 'z')], toplam: 3 })), KIRACI, 'A', 'tr')
    expect('sayac' in yarim).toBe(false)
  })

  it('EN dilinde EN ad, yoksa TR ad, o da yoksa kod; ilk ve son üründe ilgili yön yok', async () => {
    const istemci = sahteIstemci((i) => (i.adres.searchParams.get('sku')?.startsWith('lt.') === true ? { veri: [] } : { veri: [satir('B-2', null, null)] }))
    expect(await komsulariOku(istemci, KIRACI, 'A-1', 'en')).toEqual({ onceki: null, sonraki: { sku: 'B-2', ad: 'B-2' }, okunamadi: [] })
    const en = sahteIstemci(() => ({ veri: [satir('X', 'Türkçe ad', 'English name')] }))
    expect((await komsulariOku(en, KIRACI, 'M', 'en')).onceki?.ad).toBe('English name')
    expect((await komsulariOku(en, KIRACI, 'M', 'tr')).onceki?.ad).toBe('Türkçe ad')
  })

  it('kiracı yoksa sorgu atılmaz ve iki yön okunamadı sayılır; hata bir yönü düşürür ama "ürün yok" DENMEZ (okunamadi ≠ yok)', async () => {
    const istekler: KayitliIstek[] = []
    const bos = await komsulariOku(sahteIstemci(() => ({ veri: [] }), istekler), null, 'A', 'tr')
    expect(bos).toEqual({ onceki: null, sonraki: null, okunamadi: ['onceki', 'sonraki'] })
    expect(istekler).toHaveLength(0)
    const yarim = await komsulariOku(sahteIstemci((i) => (i.adres.searchParams.get('sku')?.startsWith('lt.') === true ? { kod: '42501' } : { veri: [satir('Z-9', 'Z')] })), KIRACI, 'A', 'tr')
    expect(yarim).toEqual({ onceki: null, sonraki: { sku: 'Z-9', ad: 'Z' }, okunamadi: ['onceki'] })
    const ag = await komsulariOku(sahteIstemci(() => ({ ag: true })), KIRACI, 'A', 'tr')
    expect(ag).toEqual({ onceki: null, sonraki: null, okunamadi: ['onceki', 'sonraki'] })
    // Gerçekten ürün yok (boş yanıt) okunamadı DEĞİLDİR: okunamadi boş.
    const yok = await komsulariOku(sahteIstemci(() => ({ veri: [] })), KIRACI, 'A', 'tr')
    expect(yok).toEqual({ onceki: null, sonraki: null, okunamadi: [] })
    // Bozuk satır (sku yok) okunamadı sayılır, yok sayılmaz.
    const bozuk = await komsulariOku(sahteIstemci(() => ({ veri: [{ ad_tr: 'x' }] })), KIRACI, 'A', 'tr')
    expect(bozuk.okunamadi).toEqual(['onceki', 'sonraki'])
  })
})
