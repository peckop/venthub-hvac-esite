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

  it('(URN-286) model ekstra.sira değişti: seri sayfasının model ve sıra okuması (liste:urun) tazelenir', () => {
    const eski = model({ ekstra: { sira: 3 } })
    const yeni = { ...eski, ekstra: { sira: 1 } }
    expect(etiketler(olay('katalog_model', 'UPDATE', yeni, eski))).toContain(etiket.liste(KIRACI, 'tr', 'urun'))
    expect(etiketler(olay('katalog_model', 'UPDATE', yeni, eski))).toContain(etiket.liste(KIRACI, 'en', 'urun'))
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

/**
 * INV-YENI-SITE-TAZELEME-11 (ALT-313 P3) · ürünler mega menüsü (`liste(menu)`) eşlemesi. Menü verisi sayfa listelerinden AYRI etiket
 * taşır (`yukleyici.ts` `menuKategoriAgaciYukle`, `kategoriModelSayilariYukle`); hangi tablo olayının onu çektiği burada ölçülür.
 * Beklenen alan listeleri Ürün'ün menü okuması ölçümünden elle yazılmıştır (eşlemedeki sabitlerden okunmaz): eşleme listesine alan
 * eklenirse ya da çıkarılırsa aşağıdaki tablo kırmızı verir. Etiket metni `etiket.liste` kurucusundan bağımsız, ham dizeyle kurulur.
 */
describe('ürünler menüsü (liste(menu)): hangi olay menüyü çeker (ALT-313 P3)', () => {
  const menuEtiketi = (kiraci: string, dil: 'tr' | 'en'): string => `vh:${kiraci}:${dil}:liste:menu`

  /** Olayın menü etiketi sonucu: iki dilde de var, hiçbirinde yok ya da yalnız birinde (kırmızı: dil eksiği). */
  function menuDurumu(o: WebhookOlayi, kiraci: string = KIRACI): 'var' | 'yok' | 'eksik' {
    const e = etiketler(o)
    const tr = e.includes(menuEtiketi(kiraci, 'tr'))
    const en = e.includes(menuEtiketi(kiraci, 'en'))
    if (tr && en) return 'var'
    return !tr && !en ? 'yok' : 'eksik'
  }

  const BASKA_UUID = '11111111-1111-4111-8111-111111111111'

  const kategori = (ek: Kayit = {}): Kayit => ({
    id: randomUUID(), tenant_id: KIRACI, ust_id: randomUUID(), kod: 'konut', slug_tr: 'konut-fanlari', slug_en: 'residential-fans',
    ad_tr: 'Konut Fanları', ad_en: 'Residential Fans', gorsel_yol: 'https://medya.venthub.com.tr/a.jpg', kademe: 2, sira: 1, durum: 'yayinda',
    baslik: false, kisa_ad_tr: 'Konut', kisa_ad_en: 'Home', ikon: null, aciklama_tr: 'Açıklama', aciklama_en: 'Description', kart_kolonlari: ['debi'],
    updated_at: '2026-12-16T10:00:00Z', ...ek,
  })
  const aile = (ek: Kayit = {}): Kayit => ({
    id: randomUUID(), tenant_id: KIRACI, kod: 'vortice-lineo', slug_tr: 'vortice-lineo', slug_en: 'vortice-lineo-en', ad_tr: 'Lineo', ad_en: 'Lineo',
    kategori_id: randomUUID(), marka_id: randomUUID(), ust_aile_id: randomUUID(), seri_kodu: 'LN', kapak_gorsel_yol: 'https://medya.venthub.com.tr/k.jpg',
    kisa_ad_tr: 'Lineo kısa', kisa_ad_en: 'Lineo short',
    sira: 1, tur_sira: 0, durum: 'yayinda', aciklama_tr: 'Açıklama', updated_at: '2026-12-16T10:00:00Z', ...ek,
  })
  const modelSatiri = (ek: Kayit = {}): Kayit => model({
    ad_tr: 'Lineo 100', ad_en: 'Lineo 100', model_kodu: 'LN-100', kisa_aciklama_tr: 'Kısa', ekstra: {}, hiz_profili: 'a', isi_egrisi: 'b',
    kontrol: 'c', teknik: { debi_m3h: 180 }, updated_at: '2026-12-16T10:00:00Z', ...ek,
  })

  interface MenuTablosu {
    tablo: string
    taban: (ek?: Kayit) => Kayit
    /** Menünün OKUDUĞU alan -> o alanın değişmiş değeri (UPDATE'te menü etiketi VAR). */
    okunan: Readonly<Record<string, unknown>>
    /** Menüde OKUNMAYAN alan -> değişmiş değer (UPDATE'te menü etiketi YOK). */
    okunmayan: Readonly<Record<string, unknown>>
  }

  const TABLOLAR: readonly MenuTablosu[] = [
    {
      tablo: 'katalog_kategori',
      taban: kategori,
      okunan: {
        id: BASKA_UUID, tenant_id: BASKA_KIRACI, ust_id: BASKA_UUID, kod: 'degisti-kod', slug_tr: 'yeni-konut-fanlari', slug_en: 'new-residential-fans',
        ad_tr: 'Yeni Ad', ad_en: 'New Name', gorsel_yol: 'https://medya.venthub.com.tr/b.jpg', kademe: 3, sira: 9, durum: 'arsiv',
      },
      okunmayan: {
        kisa_ad_tr: 'Yeni kısa', kisa_ad_en: 'New short', ikon: 'fan', aciklama_tr: 'Yeni açıklama', aciklama_en: 'New description',
        kart_kolonlari: ['guc'], updated_at: '2026-12-17T10:00:00Z',
      },
    },
    {
      tablo: 'katalog_aile',
      taban: aile,
      okunan: {
        tenant_id: BASKA_KIRACI, kategori_id: BASKA_UUID, kapak_gorsel_yol: 'https://medya.venthub.com.tr/yeni.jpg', sira: 9, tur_sira: 4, kod: 'degisti-kod', durum: 'arsiv',
        slug_tr: 'yeni-slug', slug_en: 'new-slug', ad_tr: 'Yeni ad', ad_en: 'New name', kisa_ad_tr: 'Yeni kısa', kisa_ad_en: 'New short',
      },
      okunmayan: {
        marka_id: BASKA_UUID, ust_aile_id: BASKA_UUID,
        seri_kodu: 'XX', aciklama_tr: 'Yeni açıklama', updated_at: '2026-12-17T10:00:00Z',
      },
    },
    {
      tablo: 'katalog_model',
      taban: modelSatiri,
      okunan: { tenant_id: BASKA_KIRACI, aile_id: BASKA_UUID, durum: 'arsiv' },
      okunmayan: {
        teknik: { debi_m3h: 999 }, ad_tr: 'Yeni ad', ad_en: 'New name', sku: 'VRT-99999', slug_tr: 'yeni-slug', slug_en: 'new-slug', model_kodu: 'XX-1',
        kdv_orani: 10, teklif_modu: true, kisa_aciklama_tr: 'Yeni kısa', ekstra: { a: 1 }, hiz_profili: 'x', isi_egrisi: 'y', kontrol: 'z',
        updated_at: '2026-12-17T10:00:00Z',
      },
    },
  ]

  const OKUNAN_SATIRLARI = TABLOLAR.flatMap((t) => Object.keys(t.okunan).map((alan): [string, string] => [t.tablo, alan]))
  const OKUNMAYAN_SATIRLARI = TABLOLAR.flatMap((t) => Object.keys(t.okunmayan).map((alan): [string, string] => [t.tablo, alan]))
  const tabloBul = (tablo: string): MenuTablosu => {
    const bulunan = TABLOLAR.find((t) => t.tablo === tablo)
    if (bulunan === undefined) throw new Error(`menü tablosu yok: ${tablo}`)
    return bulunan
  }

  it('beklenen alan listeleri tam: kategori 11 (+kiracı), seri 12 (+kiracı; tur_sira KTL-225, URN-337; ad, kısa ad, slug URN-244), model 2 (+kiracı) alan; tablo × alan satırları boş değil', () => {
    expect(Object.keys(tabloBul('katalog_kategori').okunan).sort()).toEqual(
      ['ad_en', 'ad_tr', 'durum', 'gorsel_yol', 'id', 'kademe', 'kod', 'sira', 'slug_en', 'slug_tr', 'tenant_id', 'ust_id'],
    )
    expect(Object.keys(tabloBul('katalog_aile').okunan).sort()).toEqual(['ad_en', 'ad_tr', 'durum', 'kapak_gorsel_yol', 'kategori_id', 'kisa_ad_en', 'kisa_ad_tr', 'kod', 'sira', 'slug_en', 'slug_tr', 'tenant_id', 'tur_sira'])
    expect(Object.keys(tabloBul('katalog_model').okunan).sort()).toEqual(['aile_id', 'durum', 'tenant_id'])
    expect(OKUNAN_SATIRLARI.length).toBe(28)
    expect(OKUNMAYAN_SATIRLARI.length).toBeGreaterThan(18)
  })

  it('menü etiketi ham biçimde `vh:<kiracı>:<dil>:liste:menu`dur ve etiket kurucusu ile çözümü aynıdır (okuyan taraf aynı etiketi taşır)', () => {
    for (const dil of ['tr', 'en'] as const) {
      expect(etiket.liste(KIRACI, dil, 'menu')).toBe(menuEtiketi(KIRACI, dil))
      expect(etiketCoz(menuEtiketi(KIRACI, dil))).toEqual({ kiraciId: KIRACI, dil, alan: 'liste', kimlik: 'menu' })
    }
  })

  it.each(OKUNAN_SATIRLARI)('%s: menünün okuduğu alan (%s) değişince liste(menu) tr+en VAR', (tablo, alan) => {
    const t = tabloBul(tablo)
    const eski = t.taban()
    const yeni = { ...eski, [alan]: t.okunan[alan] }
    expect(eski[alan], `${tablo}.${alan}: taban ve değişmiş değer farklı olmalı`).not.toEqual(yeni[alan])
    expect(menuDurumu(olay(tablo, 'UPDATE', yeni, eski))).toBe('var')
  })

  it.each(OKUNMAYAN_SATIRLARI)('%s: menüde okunmayan alan (%s) değişince liste(menu) YOK (olay yine kendi sayfa/liste etiketlerini çeker)', (tablo, alan) => {
    const t = tabloBul(tablo)
    const eski = t.taban()
    const yeni = { ...eski, [alan]: t.okunmayan[alan] }
    expect(eski[alan], `${tablo}.${alan}: taban ve değişmiş değer farklı olmalı`).not.toEqual(yeni[alan])
    const o = olay(tablo, 'UPDATE', yeni, eski)
    expect(menuDurumu(o)).toBe('yok')
    // Negatif kolun ayırt edici olduğunun kanıtı: olay tazele sonucu verir ve başka etiketler üretir (boş küme "yok"u sahte yeşil yapmaz).
    expect(etiketler(o).length).toBeGreaterThan(0)
  })

  it.each(TABLOLAR.map((t) => [t.tablo] as [string]))('%s: hiçbir alanı değişmeyen UPDATE menüyü çekmez', (tablo) => {
    const eski = tabloBul(tablo).taban()
    expect(menuDurumu(olay(tablo, 'UPDATE', { ...eski }, eski))).toBe('yok')
  })

  it.each(TABLOLAR.map((t) => [t.tablo] as [string]))('%s: INSERT ve DELETE liste(menu) tr+en çeker (satır menüye girer ya da menüden çıkar)', (tablo) => {
    const satir = tabloBul(tablo).taban()
    expect(menuDurumu(olay(tablo, 'INSERT', satir))).toBe('var')
    expect(menuDurumu(olay(tablo, 'DELETE', null, satir))).toBe('var')
  })

  it.each(TABLOLAR.map((t) => [t.tablo] as [string]))('%s: UPDATE\'te old_record yoksa karşılaştırılamaz, güvenli taraf: liste(menu) VAR', (tablo) => {
    expect(menuDurumu(olay(tablo, 'UPDATE', tabloBul(tablo).taban(), null))).toBe('var')
  })

  it('katalog_kategori_aile_baglanti menüde okunmaz: hiçbir olay (INSERT, UPDATE, DELETE, durum değişimi) menü üretmez; kendi liste etiketlerini çekmeye devam eder', () => {
    const baglanti = { id: randomUUID(), tenant_id: KIRACI, aile_id: randomUUID(), kategori_id: randomUUID(), sira: 1, durum: 'yayinda' }
    const degisen = { ...baglanti, kategori_id: BASKA_UUID, durum: 'arsiv' }
    for (const o of [
      olay('katalog_kategori_aile_baglanti', 'INSERT', baglanti),
      olay('katalog_kategori_aile_baglanti', 'UPDATE', degisen, baglanti),
      olay('katalog_kategori_aile_baglanti', 'DELETE', null, baglanti),
      olay('katalog_kategori_aile_baglanti', 'UPDATE', baglanti, null),
    ]) {
      expect(menuDurumu(o)).toBe('yok')
      expect(etiketler(o)).toEqual(expect.arrayContaining([etiket.liste(KIRACI, 'tr', 'kategori'), etiket.liste(KIRACI, 'tr', 'aile')]))
    }
  })

  it('menüyü YALNIZ katalog_kategori, katalog_aile ve katalog_model çeker: eşlemedeki başka hiçbir tablonun INSERT olayı liste(menu) üretmez', () => {
    const baz: Kayit = {
      id: randomUUID(), tenant_id: KIRACI, durum: 'yayinda', sku: 'VRT-1', kod: 'k', slug_tr: 'a', slug_en: 'a', slug: 'a',
      adres_tr: '/tr/uygulama-alanlari/a', adres_en: '/en/applications/a', model_id: randomUUID(), kategori_id: randomUUID(), key: 'satis_kipi',
    }
    const menuyuCekenler = ESLEME_TABLOLARI.filter((tablo) => menuDurumu(olay(tablo, 'INSERT', baz)) !== 'yok')
    expect(menuyuCekenler.sort()).toEqual(['katalog_aile', 'katalog_kategori', 'katalog_model'])
  })

  it('menü etiketi sayfa ve liste etiketlerinin YERİNE geçmez, onlara EK gelir; her dilde tek (tekrar yok)', () => {
    const eski = modelSatiri()
    const tasindi = { ...eski, aile_id: BASKA_UUID }
    const e = etiketler(olay('katalog_model', 'UPDATE', tasindi, eski))
    expect(e).toContain(etiket.liste(KIRACI, 'tr', 'urun'))
    expect(e).toContain(etiket.sayfa(KIRACI, 'tr', '/tr/urunler/lineo-100-quiet-p-vrt-17160'))
    for (const dil of ['tr', 'en'] as const) expect(e.filter((x) => x === menuEtiketi(KIRACI, dil))).toHaveLength(1)
  })

  describe('profil: olayın profilidir (yayın durumu anlik, ad/kapak/taşıma max)', () => {
    const profilOlay = (tablo: string, alan: string): string | undefined => {
      const t = tabloBul(tablo)
      const eski = t.taban()
      return profil(olay(tablo, 'UPDATE', { ...eski, [alan]: t.okunan[alan] }, eski), menuEtiketi(KIRACI, 'tr'))
    }

    it('yayın durumu değişimi (üç tablo) ve INSERT/DELETE menü etiketini anlik çeker', () => {
      for (const tablo of ['katalog_kategori', 'katalog_aile', 'katalog_model']) {
        expect(profilOlay(tablo, 'durum'), tablo).toBe('anlik')
        const satir = tabloBul(tablo).taban()
        expect(profil(olay(tablo, 'INSERT', satir), menuEtiketi(KIRACI, 'tr')), `${tablo} INSERT`).toBe('anlik')
        expect(profil(olay(tablo, 'DELETE', null, satir), menuEtiketi(KIRACI, 'tr')), `${tablo} DELETE`).toBe('anlik')
      }
    })

    it('ad, kapak ve taşıma değişimi menü etiketini max çeker (bayat sunup arkada tazeler)', () => {
      expect(profilOlay('katalog_kategori', 'ad_tr')).toBe('max')
      expect(profilOlay('katalog_aile', 'kapak_gorsel_yol')).toBe('max')
      expect(profilOlay('katalog_aile', 'kategori_id')).toBe('max')
      expect(profilOlay('katalog_aile', 'tur_sira')).toBe('max')
      expect(profilOlay('katalog_model', 'aile_id')).toBe('max')
    })
  })

  describe('kiracı (kural 12)', () => {
    it('menü etiketi olayın kiracısına aittir; iki kiracının INSERT\'i ayrık menü etiketi üretir', () => {
      const a = etiketler(olay('katalog_model', 'INSERT', modelSatiri({ tenant_id: KIRACI })))
      const b = etiketler(olay('katalog_model', 'INSERT', modelSatiri({ tenant_id: BASKA_KIRACI })))
      expect(a).toContain(menuEtiketi(KIRACI, 'tr'))
      expect(a).not.toContain(menuEtiketi(BASKA_KIRACI, 'tr'))
      expect(b).toContain(menuEtiketi(BASKA_KIRACI, 'en'))
      expect(b).not.toContain(menuEtiketi(KIRACI, 'en'))
    })

    it.each(TABLOLAR.map((t) => [t.tablo] as [string]))('%s: satır kiracı değiştirirse iki kiracının menüsü de tazelenir', (tablo) => {
      const eski = tabloBul(tablo).taban({ tenant_id: BASKA_KIRACI })
      const o = olay(tablo, 'UPDATE', { ...eski, tenant_id: KIRACI }, eski)
      expect(menuDurumu(o, KIRACI)).toBe('var')
      expect(menuDurumu(o, BASKA_KIRACI)).toBe('var')
    })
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
      // Bir alan birden çok etiket taşıyabilir (`liste`: urun ve menu): her ayrı kimlik iki dilde bulunur.
      const kimlikDilleri = new Map<string, Array<string | undefined>>()
      for (const e of karar.etiketler.filter((x) => x.alan === alan)) {
        const parca = etiketCoz(e.etiket)
        const kimlik = parca?.kimlik ?? ''
        kimlikDilleri.set(kimlik, [...(kimlikDilleri.get(kimlik) ?? []), parca?.dil])
      }
      expect(kimlikDilleri.size, alan).toBeGreaterThan(0)
      for (const [kimlik, diller] of kimlikDilleri) expect(diller.sort(), `${alan}:${kimlik}`).toEqual(['en', 'tr'])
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
