// @vitest-environment node
import { randomUUID } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { etiket, etiketCoz } from './etiket'
import { ESLEME_TABLOLARI, tazelemeKarari, type TazelemeKarari, type WebhookOlayi } from './esleme'
import { VITRIN_KIRACI_ID } from './kiraci'

/**
 * INV-YENI-SITE-TAZELEME-2 (ALT-261 parça H) · tablo değişimi -> etiket kuralları. Eski uçtaki `route.tags.test` U12-a..s
 * (eski değer tazelemesi) ve PS-042 (stok/fiyat keşfi thrash etmez) karşılıkları yeni eşlemeyle yeniden yazıldı; beklenen
 * etiketler `etiket.*` kurucularından bağımsız olarak elle kurulan adreslerle karşılaştırılır.
 */
const KIRACI = randomUUID()
const BASKA_KIRACI = randomUUID()

type Kayit = Record<string, unknown>

function olay(table: string, type: WebhookOlayi['type'], record: Kayit | null, old_record: Kayit | null = null): WebhookOlayi {
  return { type, table, record, old_record }
}

function tazele(o: WebhookOlayi): Extract<TazelemeKarari, { sonuc: 'tazele' }> {
  const karar = tazelemeKarari(o)
  if (karar.sonuc !== 'tazele') throw new Error(`beklenen tazele, gelen ${karar.sonuc}`)
  return karar
}

function etiketler(o: WebhookOlayi): string[] {
  return tazele(o).etiketler.map((e) => e.etiket)
}

function profil(o: WebhookOlayi, metin: string): string | undefined {
  return tazele(o).etiketler.find((e) => e.etiket === metin)?.profil
}

const model = (ek: Kayit = {}): Kayit => ({
  id: randomUUID(),
  tenant_id: KIRACI,
  sku: 'VRT-17160',
  slug_tr: 'lineo-100-quiet',
  slug_en: 'lineo-100-quiet-en',
  durum: 'yayinda',
  teklif_modu: false,
  kdv_orani: 20,
  aile_id: randomUUID(),
  ...ek,
})

const TR = (slug: string): string => etiket.sayfa(KIRACI, 'tr', `/tr/urunler/${slug}`)
const EN = (slug: string): string => etiket.sayfa(KIRACI, 'en', `/en/products/${slug}`)

describe('sayfa sahibi satır: yeni ve eski adres (U12 karşılığı)', () => {
  it('(U12-e) INSERT yalnız yeni adresi, DELETE eski satırın adresini tazeler', () => {
    const kayit = model()
    const ekle = etiketler(olay('katalog_model', 'INSERT', kayit))
    expect(ekle).toContain(TR('lineo-100-quiet-p-vrt-17160'))
    expect(ekle).toContain(EN('lineo-100-quiet-en-p-vrt-17160'))
    const sil = etiketler(olay('katalog_model', 'DELETE', null, kayit))
    expect(sil).toContain(TR('lineo-100-quiet-p-vrt-17160'))
    expect(sil).toContain(EN('lineo-100-quiet-en-p-vrt-17160'))
  })

  it('(U12-a) slug A->B: ESKİ adresin de sayfa etiketi tazelenir; değişmeyen dil tek etiket', () => {
    const eski = model({ slug_tr: 'eski-ad' })
    const yeni = { ...eski, slug_tr: 'yeni-ad' }
    const e = etiketler(olay('katalog_model', 'UPDATE', yeni, eski))
    expect(e).toContain(TR('yeni-ad-p-vrt-17160'))
    expect(e).toContain(TR('eski-ad-p-vrt-17160'))
    expect(e.filter((x) => etiketCoz(x)?.dil === 'en' && etiketCoz(x)?.alan === 'sayfa')).toEqual([EN('lineo-100-quiet-en-p-vrt-17160')])
  })

  it('(U12-b) A->B->A: iki olayın ikisinde de önceki adres tazelenir', () => {
    const a = model({ slug_tr: 'a-ad' })
    const b = { ...a, slug_tr: 'b-ad' }
    const ilk = etiketler(olay('katalog_model', 'UPDATE', b, a))
    const ikinci = etiketler(olay('katalog_model', 'UPDATE', a, b))
    for (const e of [ilk, ikinci]) {
      expect(e).toContain(TR('a-ad-p-vrt-17160'))
      expect(e).toContain(TR('b-ad-p-vrt-17160'))
    }
  })

  it('(U12-c) slug değişmedi: eski adres için ek etiket yok, tekrar yok', () => {
    const kayit = model()
    const karar = tazele(olay('katalog_model', 'UPDATE', { ...kayit, ad_tr: 'x' }, kayit))
    const sayfalar = karar.etiketler.filter((e) => e.alan === 'sayfa')
    expect(sayfalar).toHaveLength(2)
    expect(new Set(karar.etiketler.map((e) => e.etiket)).size).toBe(karar.etiketler.length)
  })

  it('(U12-d) UPDATE\'te old_record yok: yalnız yeni adres, hata yok, eskiDegerYok görünür', () => {
    const karar = tazele(olay('katalog_model', 'UPDATE', model(), null))
    expect(karar.etiketler.filter((e) => e.alan === 'sayfa')).toHaveLength(2)
    expect(karar.eskiDegerYok).toBe(true)
    expect(tazele(olay('katalog_model', 'UPDATE', model(), model())).eskiDegerYok).toBe(false)
    expect(tazele(olay('katalog_model', 'INSERT', model())).eskiDegerYok).toBe(false)
  })

  it('(U12-o) yalnız TR slug\'ı değişti: TR eski+yeni, EN değişmez (kategori, EN slug boş olabilir)', () => {
    const eski = { id: randomUUID(), tenant_id: KIRACI, kod: 'konut', slug_tr: 'eski-konut', slug_en: null, durum: 'yayinda' }
    const e = etiketler(olay('katalog_kategori', 'UPDATE', { ...eski, slug_tr: 'yeni-konut' }, eski))
    expect(e).toContain(TR('yeni-konut'))
    expect(e).toContain(TR('eski-konut'))
    expect(e.some((x) => etiketCoz(x)?.dil === 'en' && etiketCoz(x)?.alan === 'sayfa')).toBe(false)
  })

  it('model başka seriye taşındı: ebeveyn (seri) sayfaları liste:urun üzerinden tazelenir', () => {
    const eski = model()
    const yeni = { ...eski, aile_id: randomUUID() }
    expect(etiketler(olay('katalog_model', 'UPDATE', yeni, eski))).toContain(etiket.liste(KIRACI, 'tr', 'urun'))
  })

  it('model adresi SKU\'yu küçük harfle sona ekler (M1 katalog_model_adres_*_uq biçimi)', () => {
    expect(etiketler(olay('katalog_model', 'INSERT', model({ sku: 'ABC-1', slug_tr: 'x' })))).toContain(TR('x-p-abc-1'))
  })

  it('aile (seri), aile sayfası, marka, rehber, uygulama kendi rota türünün adresini tazeler', () => {
    const id = randomUUID()
    const t = { id, tenant_id: KIRACI, durum: 'yayinda' }
    expect(etiketler(olay('katalog_aile', 'INSERT', { ...t, kod: 'vortice-lineo', slug_tr: 'vortice-lineo', slug_en: 'vortice-lineo' }))).toContain(TR('vortice-lineo'))
    expect(etiketler(olay('katalog_ust_aile', 'INSERT', { ...t, kod: 'lineo', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-range' }))).toContain(EN('vortice-lineo-range'))
    const marka = etiketler(olay('katalog_marka', 'INSERT', { ...t, kod: 'vortice', slug: 'vortice' }))
    expect(marka).toContain(etiket.sayfa(KIRACI, 'tr', '/tr/markalar/vortice'))
    expect(marka).toContain(etiket.sayfa(KIRACI, 'en', '/en/brands/vortice'))
    const rehber = etiketler(olay('icerik_yazi', 'INSERT', { ...t, kod: 'k', slug_tr: 'fan-nedir', slug_en: null }))
    expect(rehber).toContain(etiket.sayfa(KIRACI, 'tr', '/tr/bilgi-merkezi/fan-nedir'))
    expect(rehber.some((x) => etiketCoz(x)?.dil === 'en' && etiketCoz(x)?.alan === 'sayfa')).toBe(false)
    const uygulama = etiketler(olay('uygulama_alani', 'INSERT', { ...t, kod: 'mutfak', adres_tr: '/tr/uygulama-alanlari/mutfak-havalandirmasi', adres_en: '/en/applications/kitchen-ventilation' }))
    expect(uygulama).toContain(etiket.sayfa(KIRACI, 'en', '/en/applications/kitchen-ventilation'))
  })
})

describe('kural dışı slug sessizce atlanmaz', () => {
  it('adres üretilemezse uyarı yazılır ve liste etiketi yine tazelenir', () => {
    const karar = tazele(olay('katalog_marka', 'INSERT', { id: randomUUID(), tenant_id: KIRACI, kod: 'x', slug: 'BÜYÜK Harf', durum: 'yayinda' }))
    expect(karar.uyarilar).toContain('adres-uretilemedi:marka:tr')
    expect(karar.etiketler.map((e) => e.etiket)).toContain(etiket.liste(KIRACI, 'tr', 'marka'))
    expect(karar.etiketler.some((e) => e.alan === 'sayfa')).toBe(false)
  })

  it('uygulama adresi bölüm önekiyle başlamıyorsa uyarı olur', () => {
    const karar = tazele(olay('uygulama_alani', 'INSERT', { id: randomUUID(), tenant_id: KIRACI, kod: 'x', adres_tr: '/tr/urunler/x', adres_en: null, durum: 'yayinda' }))
    expect(karar.uyarilar).toContain('adres-uretilemedi:uygulama:tr')
  })
})

describe('profil: fiyat, satış kipi ve yayın durumu anlik, içerik max (plan §2.11, karar 412)', () => {
  const sayfaTr = TR('lineo-100-quiet-p-vrt-17160')
  const listeTr = etiket.liste(KIRACI, 'tr', 'urun')

  it('yalnız içerik (ad) değişti: sayfa ve liste max, fiyat etiketi yok', () => {
    const eski = model()
    const o = olay('katalog_model', 'UPDATE', { ...eski, ad_tr: 'yeni ad' }, eski)
    expect(profil(o, sayfaTr)).toBe('max')
    expect(profil(o, listeTr)).toBe('max')
    expect(tazele(o).etiketler.some((e) => e.alan === 'fiyat')).toBe(false)
  })

  it('yayın durumu değişti: sayfa, liste, site haritası ve fiyat anlik', () => {
    const eski = model()
    const o = olay('katalog_model', 'UPDATE', { ...eski, durum: 'arsiv' }, eski)
    const karar = tazele(o)
    for (const e of karar.etiketler) expect(e.profil).toBe('anlik')
    expect(karar.etiketler.map((e) => e.alan)).toEqual(expect.arrayContaining(['sayfa', 'liste', 'sitemap', 'fiyat']))
    expect(karar.etiketler.map((e) => e.etiket)).toContain(etiket.fiyat(KIRACI, 'tr', eski.id as string))
  })

  it('teklif modu ve KDV oranı değişimi fiyat görünürlüğünü etkiler: anlik', () => {
    const eski = model()
    for (const ek of [{ teklif_modu: true }, { kdv_orani: 10 }]) {
      expect(profil(olay('katalog_model', 'UPDATE', { ...eski, ...ek }, eski), sayfaTr)).toBe('anlik')
    }
  })

  it('INSERT ve DELETE ve eksik old_record yayın durumunu değiştirir sayılır (güvenli taraf anlik)', () => {
    const k = model()
    expect(profil(olay('katalog_model', 'INSERT', k), sayfaTr)).toBe('anlik')
    expect(profil(olay('katalog_model', 'DELETE', null, k), sayfaTr)).toBe('anlik')
    expect(profil(olay('katalog_model', 'UPDATE', k, null), sayfaTr)).toBe('anlik')
  })

  it('fiyat tabloları her zaman anlik ve yalnız FK ile etiketli (liste, keşif, sayfa thrash etmez, PS-042)', () => {
    const modelId = randomUUID()
    const karar = tazele(olay('katalog_model_fiyat', 'UPDATE', { id: randomUUID(), tenant_id: KIRACI, model_id: modelId, net: 100 }, { id: randomUUID(), tenant_id: KIRACI, model_id: modelId, net: 90 }))
    expect(karar.etiketler.map((e) => e.etiket).sort()).toEqual(
      [etiket.fiyat(KIRACI, 'tr', modelId), etiket.fiyat(KIRACI, 'en', modelId)].sort(),
    )
    for (const e of karar.etiketler) expect(e.profil).toBe('anlik')
  })

  it('fiyat listesi değişimi geniş fiyat etiketini anlik çeker', () => {
    const karar = tazele(olay('katalog_fiyat_listesi', 'UPDATE', { id: randomUUID(), tenant_id: KIRACI, aktif: false }, { id: randomUUID(), tenant_id: KIRACI, aktif: true }))
    expect(karar.etiketler.map((e) => e.etiket).sort()).toEqual([etiket.fiyat(KIRACI, 'tr'), etiket.fiyat(KIRACI, 'en')].sort())
    for (const e of karar.etiketler) expect(e.profil).toBe('anlik')
  })

  it('stok değişimi yalnız kendi FK etiketini max ile tazeler (keşif/liste/fiyat dokunulmaz)', () => {
    const modelId = randomUUID()
    const karar = tazele(olay('katalog_model_stok', 'UPDATE', { tenant_id: KIRACI, model_id: modelId, stok_adedi: 0 }, { tenant_id: KIRACI, model_id: modelId, stok_adedi: 5 }))
    expect(karar.etiketler.map((e) => e.alan)).toEqual(['stok', 'stok'])
    for (const e of karar.etiketler) expect(e.profil).toBe('max')
  })

  it('FK geçerli UUID değilse daraltılamaz: geniş etiket + uyarı (sessiz atlama yok)', () => {
    const karar = tazele(olay('katalog_model_fiyat', 'UPDATE', { id: randomUUID(), tenant_id: KIRACI, model_id: 'bozuk' }, null))
    expect(karar.uyarilar).toContain('kimlik-kural-disi:fiyat')
    expect(karar.etiketler.map((e) => e.etiket)).toContain(etiket.fiyat(KIRACI, 'tr'))
  })

  it('çocuk satır ebeveyn değiştirdiyse eski ve yeni ebeveyn FK\'si tazelenir', () => {
    const eskiId = randomUUID()
    const yeniId = randomUUID()
    const e = etiketler(olay('katalog_model_gorsel', 'UPDATE', { id: randomUUID(), tenant_id: KIRACI, model_id: yeniId, durum: 'yayinda' }, { id: randomUUID(), tenant_id: KIRACI, model_id: eskiId, durum: 'yayinda' }))
    expect(e).toContain(etiket.gorsel(KIRACI, 'tr', eskiId))
    expect(e).toContain(etiket.gorsel(KIRACI, 'tr', yeniId))
  })
})

describe('satış kipi (karar 412): site_settings', () => {
  const ayar = (key: string, deger: string): Kayit => ({ key, value: deger })

  it('satis_kipi anahtarı vitrinin tek kiracısı için satış kipi, fiyat ve site haritasını anlik tazeler', () => {
    const karar = tazele(olay('site_settings', 'UPDATE', ayar('satis_kipi', 'acik'), ayar('satis_kipi', 'kapali')))
    expect(karar.kiraciIds).toEqual([VITRIN_KIRACI_ID])
    expect(karar.etiketler.map((e) => e.etiket).sort()).toEqual(
      (['tr', 'en'] as const).flatMap((d) => [etiket.satisKipi(VITRIN_KIRACI_ID, d), etiket.fiyat(VITRIN_KIRACI_ID, d), etiket.sitemap(VITRIN_KIRACI_ID, d)]).sort(),
    )
    for (const e of karar.etiketler) expect(e.profil).toBe('anlik')
  })

  it('başka anahtar ilgisiz; anahtar yeniden adlandırıldıysa eski ad sayılır; DELETE eski satırı tazeler', () => {
    expect(tazelemeKarari(olay('site_settings', 'UPDATE', ayar('general', 'x'), ayar('general', 'y')))).toEqual({ sonuc: 'ilgisiz' })
    expect(tazelemeKarari(olay('site_settings', 'UPDATE', ayar('baska_ad', 'x'), ayar('satis_kipi', 'x'))).sonuc).toBe('tazele')
    expect(tazelemeKarari(olay('site_settings', 'DELETE', null, ayar('satis_kipi', 'x'))).sonuc).toBe('tazele')
  })
})

describe('kiracı izolasyonu (kural 12)', () => {
  it('iki kiracının aynı olayı ayrık etiket kümesi üretir', () => {
    const a = etiketler(olay('katalog_model', 'INSERT', model({ tenant_id: KIRACI })))
    const b = etiketler(olay('katalog_model', 'INSERT', model({ tenant_id: BASKA_KIRACI })))
    expect(a.length).toBeGreaterThan(0)
    expect(a.filter((e) => b.includes(e))).toEqual([])
    for (const e of a) expect(etiketCoz(e)?.kiraciId).toBe(KIRACI)
    for (const e of b) expect(etiketCoz(e)?.kiraciId).toBe(BASKA_KIRACI)
  })

  it('her etiket iki dilde de üretilir ve dili taşır', () => {
    const karar = tazele(olay('katalog_model', 'INSERT', model()))
    for (const alan of ['liste', 'sitemap', 'fiyat'] as const) {
      const diller = karar.etiketler.filter((e) => e.alan === alan).map((e) => etiketCoz(e.etiket)?.dil).sort()
      expect(diller).toEqual(['en', 'tr'])
    }
  })

  it('kiracı satırda yoksa ya da UUID değilse karar kiraci-yok (kiracısız etiket üretilmez)', () => {
    expect(tazelemeKarari(olay('katalog_model', 'INSERT', model({ tenant_id: undefined })))).toEqual({ sonuc: 'kiraci-yok' })
    expect(tazelemeKarari(olay('katalog_model', 'INSERT', model({ tenant_id: 'varsayilan' })))).toEqual({ sonuc: 'kiraci-yok' })
  })

  it('kiracı değiştiren UPDATE iki kiracının etiketini de tazeler', () => {
    const eski = model({ tenant_id: BASKA_KIRACI })
    const yeni = { ...eski, tenant_id: KIRACI }
    const kiracilar = new Set(etiketler(olay('katalog_model', 'UPDATE', yeni, eski)).map((e) => etiketCoz(e)?.kiraciId))
    expect(kiracilar).toEqual(new Set([KIRACI, BASKA_KIRACI]))
  })
})

describe('eşleşmeyen olay görünür kalır', () => {
  it('eski vitrin tabloları ve bilinmeyen tablo eslesme-yok döner', () => {
    for (const tablo of ['products', 'categories', 'product_families', 'inventory_movements', 'orders', 'yok_boyle_tablo']) {
      expect(tazelemeKarari(olay(tablo, 'UPDATE', { tenant_id: KIRACI }, null))).toEqual({ sonuc: 'eslesme-yok' })
    }
  })

  it('Object.prototype adları tablo sayılmaz', () => {
    for (const tablo of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(tazelemeKarari(olay(tablo, 'INSERT', { tenant_id: KIRACI }))).toEqual({ sonuc: 'eslesme-yok' })
    }
  })

  it('iki görüntü de boşsa kayit-yok', () => {
    expect(tazelemeKarari(olay('katalog_model', 'UPDATE', null, null))).toEqual({ sonuc: 'kayit-yok' })
  })

  it('tablo listesi katalog ve vitrin tablolarını kapsar, eski vitrin tablolarını kapsamaz', () => {
    expect(ESLEME_TABLOLARI).toEqual(expect.arrayContaining(['katalog_model', 'katalog_model_fiyat', 'site_settings', 'icerik_yazi', 'vitrin_ayari']))
    for (const eski of ['products', 'categories', 'product_families', 'price_lists', 'brands']) expect(ESLEME_TABLOLARI).not.toContain(eski)
  })
})

describe('üretilen her etiket kurala uyar', () => {
  it('her tablo için üretilen etiket etiketCoz ile geri çözülür ve 256 karakteri aşmaz', () => {
    const baz: Kayit = {
      id: randomUUID(), tenant_id: KIRACI, durum: 'yayinda', sku: 'VRT-1', kod: 'k', slug_tr: 'a', slug_en: 'a', slug: 'a',
      adres_tr: '/tr/uygulama-alanlari/a', adres_en: '/en/applications/a', model_id: randomUUID(), kategori_id: randomUUID(), key: 'satis_kipi',
    }
    for (const tablo of ESLEME_TABLOLARI) {
      const karar = tazelemeKarari(olay(tablo, 'INSERT', baz))
      expect(karar.sonuc, tablo).toBe('tazele')
      if (karar.sonuc !== 'tazele') continue
      expect(karar.etiketler.length, tablo).toBeGreaterThan(0)
      expect(karar.uyarilar, tablo).toEqual([])
      for (const e of karar.etiketler) {
        expect(e.etiket.length).toBeLessThanOrEqual(256)
        expect(etiketCoz(e.etiket)?.alan, `${tablo}: ${e.etiket}`).toBe(e.alan)
      }
    }
  })
})
