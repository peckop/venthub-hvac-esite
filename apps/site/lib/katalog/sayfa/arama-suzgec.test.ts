// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogMarka, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { aramaSuzgecDegeri, aramaYap, type AramaYukleyicileri } from './arama'

/**
 * URN-203 AR-7, AR-10..13, AR-20, AR-24, AR-27: sayaç, süzgeç (tür + marka çapraz sayım), model satırı verisi ve Hesapla sayfası.
 * Sahte olan yalnız yükleyiciler (DB); eşleme, sıralama ve rota tablosu GERÇEKTİR. Beklenen sayılar fikstürden elle sayılmıştır.
 */

function kategori(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [],
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}
function aile(o: Partial<KatalogAile>): KatalogAile {
  return {
    id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  } as KatalogAile
}
function model(o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id: 'm', aile_id: 'a', sku: 'SKU-1', model_kodu: null, ad_tr: 'Model', ad_en: 'Model EN', kisa_aciklama_tr: null, kisa_aciklama_en: null,
    slug_tr: '', slug_en: '', teknik: {}, teklif_modu: true, ...o,
  } as KatalogModelOzet
}

const AGAC = [
  kategori({ id: 'k-banyo', kod: 'banyo', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans' }),
  kategori({ id: 'k-kanal', kod: 'kanal', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans' }),
]
const VORTICE = { id: 'mk-vrt', slug: 'vortice', ad: 'Vortice' } as KatalogMarka
const CASALS = { id: 'mk-csl', slug: 'casals', ad: 'Casals' } as KatalogMarka

const LINEO = aile({
  id: 'a-lineo', marka_id: 'mk-vrt', kategori_id: 'k-kanal', kod: 'lineo', ad_tr: 'Lineo Quiet Sessiz Kanal Fanları', ad_en: 'Lineo Quiet Inline Duct Fans',
  kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: 'Lineo Quiet', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans',
  kapak_gorsel_yol: 'https://medya.venthub.com.tr/lineo.webp',
})
const PUNTO = aile({ id: 'a-punto', marka_id: 'mk-csl', kategori_id: 'k-banyo', kod: 'punto', ad_tr: 'Punto Banyo Fanı', ad_en: 'Punto Bathroom Fan' })
const ISIK = aile({ id: 'a-isik', marka_id: 'mk-vrt', kategori_id: 'k-banyo', kod: 'isik', ad_tr: 'Işık Panel Fanı', ad_en: 'Light Panel Fan' })

const ILK = model({
  id: 'm-17160', aile_id: 'a-lineo', sku: 'VRT-17160', ad_tr: 'Lineo 100 Quiet Kanal Tipi Fan', ad_en: 'Lineo 100 Quiet Inline Duct Fan',
  slug_tr: 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h', slug_en: 'vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h',
})
const DIGER = Array.from({ length: 29 }, (_, i) =>
  model({ id: `m-lq-${i}`, aile_id: 'a-lineo', sku: `LQ-${String(i + 1).padStart(3, '0')}`, ad_tr: `Lineo Quiet Model ${i + 1}`, ad_en: `Lineo Quiet Model ${i + 1}` }),
)
const MODELLER: Record<string, KatalogModelOzet[]> = {
  'a-lineo': [ILK, ...DIGER],
  'a-punto': [model({ id: 'm-p1', aile_id: 'a-punto', sku: 'PNT-1', ad_tr: 'Punto Flo', ad_en: 'Punto Flo EN' })],
  'a-isik': [model({ id: 'm-i1', aile_id: 'a-isik', sku: 'ISK-1', ad_tr: 'Işık 100', ad_en: 'Light 100' })],
}
const SERILER = [LINEO, PUNTO, ISIK]

function yukleyiciler(o: Partial<AramaYukleyicileri> = {}) {
  return {
    kategoriAgaci: vi.fn(async () => AGAC),
    yayindakiSeriler: vi.fn(async () => SERILER),
    aileModelleri: vi.fn(async (id: string) => MODELLER[id] ?? []),
    markalar: vi.fn(async () => [VORTICE, CASALS]),
    ...o,
  } satisfies AramaYukleyicileri
}

describe('sayaç (AR-7): toplam = ekranda görünen', () => {
  it('doğrudan git kartı sayılmaz: seri + model + sayfa bağlantısı', async () => {
    const sonuc = await aramaYap({ q: 'kanal fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.dogrudan).not.toBeNull()
    expect(sonuc.seriler).toHaveLength(1)
    expect(sonuc.modelToplam).toBe(30)
    expect(sonuc.sayfalar).toHaveLength(0)
    expect(sonuc.toplam).toBe(32)
    // Sayfa bağlantısı da sayılır: "kanal" Hesapla çıkarır (1 seri + 30 model + 1 sayfa).
    const kanal = await aramaYap({ q: 'kanal', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(kanal.sayfalar).toHaveLength(1)
    expect(kanal.toplam).toBe((kanal.dogrudan === null ? 0 : 1) + kanal.seriler.length + kanal.modelToplam + 1)
  })
})

describe('Sayfalar grubu: prototipin sekiz sayfası (AR-27)', () => {
  const sayfalar = async (q: string, dil: 'tr' | 'en' = 'tr') => (await aramaYap({ q, sayfa: 1, dil }, yukleyiciler())).sayfalar.map((s) => `${s.anahtar}=${s.href}`)

  it.each([
    ['fiyat', 't.teklif-iste=/tr/teklif-iste'],
    ['proforma', 't.teklif-iste=/tr/teklif-iste'],
    ['adimlar', 't.nasil-teklif-alinir=/tr/destek'],
    ['telefon', 't.iletisim=/tr/iletisim'],
    ['rehber', 't.bilgi-merkezi=/tr/bilgi-merkezi'],
    ['hesaplama', 't.hesapla=/tr/hesapla'],
    ['sik sorulan', 't.sss=/tr/destek#sss'],
    ['yardim', 't.destek=/tr/destek'],
    ['markalar', 't.markalar=/tr/markalar'],
  ])('TR "%s" → %s', async (q, beklenen) => {
    expect(await sayfalar(q)).toContain(beklenen)
  })

  it.each([
    ['rfq', 't.teklif-iste=/en/request-quote'],
    ['steps', 't.nasil-teklif-alinir=/en/support'],
    ['contact', 't.iletisim=/en/contact'],
    ['guide', 't.bilgi-merkezi=/en/knowledge-hub'],
    ['airflow calculation', 'ha.arac-fan-sade=/en/calculate/room-fan'],
    ['jet fan calculation', 'jf.baslik=/en/calculate/jet-fan'],
    ['air curtain calculation', 'hp.baslik=/en/calculate/air-curtain'],
    ['faq', 't.sss=/en/support#faq'],
    ['help', 't.destek=/en/support'],
    ['brands', 't.markalar=/en/brands'],
  ])('EN "%s" → %s', async (q, beklenen) => {
    expect(await sayfalar(q, 'en')).toContain(beklenen)
  })

  it('sadeleşme: "kaç para" ve "KAÇ PARA" Teklif iste; "sık sorulan" SSS', async () => {
    expect(await sayfalar('kaç para')).toEqual(['t.teklif-iste=/tr/teklif-iste'])
    expect(await sayfalar('KAÇ PARA')).toEqual(['t.teklif-iste=/tr/teklif-iste'])
    expect(await sayfalar('sık sorulan')).toContain('t.sss=/tr/destek#sss')
  })

  it('Hesapla tetikleri (TSR-331, HS3-25): hesap ve hesaplama girişe; debi/kanal hesabı Oda için fan aracına, jet fan ve hava perdesi hesabı kendi araçlarına; "basınç kaybı", "seçim" Hesapla çıkarmaz', async () => {
    for (const q of ['hesap', 'hesaplama']) expect(await sayfalar(q), q).toContain('t.hesapla=/tr/hesapla')
    for (const q of ['debi hesabi', 'kanal hesabi', 'debi', 'kanal']) expect(await sayfalar(q), q).toContain('ha.arac-fan-sade=/tr/hesapla/oda-icin-fan')
    expect(await sayfalar('jet fan hesabi')).toContain('jf.baslik=/tr/hesapla/jet-fan')
    expect(await sayfalar('hava perdesi hesabi')).toContain('hp.baslik=/tr/hesapla/hava-perdesi')
    for (const q of ['otopark havalandırması', 'otopark jet fan', 'otopark hesabı']) expect(await sayfalar(q), q).toContain('ha.arac-otopark=/tr/hesapla/otopark')
    expect(await sayfalar('car park ventilation', 'en')).toContain('ha.arac-otopark=/en/calculate/car-park')
    for (const q of ['basinc kaybi', 'basınç kaybı', 'secim', 'seçim']) expect(await sayfalar(q), q).not.toContain('t.hesapla=/tr/hesapla')
    expect(await sayfalar('pressure drop', 'en')).toEqual([])
    // "calculator" TR sorgusunda boş (TR listesinde yok).
    expect(await sayfalar('calculator')).toEqual([])
    expect(await sayfalar('calculator', 'en')).toEqual(['t.hesapla=/en/calculate'])
  })
})

describe('sayfa tetik dosyası', () => {
  it('on iki sayfa; her anahtar iki dilde dolu çözülür; her hedef iki dilde adres verir', async () => {
    const dosya = (await import('./arama-sayfa-tetikleri.json')).default
    expect(dosya.sayfalar.map((s) => s.kimlik)).toEqual(['teklif-iste', 'nasil-teklif-alinir', 'iletisim', 'bilgi-merkezi', 'hesapla', 'hesapla-fan', 'hesapla-jet', 'hesapla-perde', 'hesapla-otopark', 'sss', 'destek', 'markalar'])
    const { sozluk } = await import('@/i18n')
    for (const k of dosya.sayfalar) {
      for (const dil of ['tr', 'en'] as const) {
        const ad = (sozluk(dil) as Record<string, string>)[k.anahtar]
        expect(ad?.trim(), `${k.anahtar} ${dil}`).toBeTruthy()
        expect(k[dil].length, `${k.kimlik} ${dil}`).toBeGreaterThan(0)
      }
    }
  })
})

describe('süzgeç: tür ve marka (AR-10..13)', () => {
  const ara = (o: { tur?: string | null; marka?: string | null; sayfa?: number; q?: string; dil?: 'tr' | 'en' } = {}) =>
    aramaYap({ q: o.q ?? 'fan', sayfa: o.sayfa ?? 1, dil: o.dil ?? 'tr', tur: o.tur ?? null, marka: o.marka ?? null }, yukleyiciler())
  const ozet = (c: { ad: string; sayi: number; secili: boolean }[]) => c.map((x) => `${x.ad}:${x.sayi}${x.secili ? '*' : ''}`)

  // "fan": iki kategori adında geçer (doğrudan git yok), bu yüzden iki kategorinin BÜTÜN modelleri listeye girer (AR-18):
  // Banyo Fanları = 2 seri (Punto, Işık) + 2 model; Kanal Fanları = 1 seri (Lineo) + 30 model. Toplam 3 seri + 32 model = 35.
  it('süzgeçsiz: 3 seri + 32 model (tür modelleri dahil); çipler sayıya göre azalan', async () => {
    const sonuc = await ara()
    expect(sonuc.toplam).toBe(35)
    expect(ozet(sonuc.suzgec.turler)).toEqual(['Kanal Fanları:31', 'Banyo Fanları:4'])
    expect(sonuc.suzgec.turler.map((c) => c.deger)).toEqual(['kanal', 'banyo'])
    expect(ozet(sonuc.suzgec.markalar)).toEqual(['Vortice:33', 'Casals:2'])
    expect(sonuc.tur).toBeNull()
    expect(sonuc.marka).toBeNull()
  })

  it('çip sırası eşit sayıda ilk görülme sırasıyla (prototip Arama.dc.html:75-76: modeller, sonra seriler; alfabetik değil)', async () => {
    const sonuc = await ara({ tur: 'banyo' })
    expect(ozet(sonuc.suzgec.markalar)).toEqual(['Casals:2', 'Vortice:2'])
  })

  it('tür seçilince liste ve sayaç süzülür, marka sayıları çapraz değişir, tür çipleri yerinde kalır', async () => {
    const sonuc = await ara({ tur: 'banyo' })
    expect(sonuc.toplam).toBe(4)
    expect(sonuc.seriler.map((s) => s.ad).sort()).toEqual(['Işık Panel Fanı', 'Punto Banyo Fanı'])
    expect(sonuc.modeller.map((m) => m.sku).sort()).toEqual(['ISK-1', 'PNT-1'])
    expect(ozet(sonuc.suzgec.turler)).toEqual(['Kanal Fanları:31', 'Banyo Fanları:4*'])
  })

  it('marka seçilince tür sayıları o markaya göre; 0 olan çip listede kalır (arayüz disabled yapar)', async () => {
    const sonuc = await ara({ marka: 'casals' })
    expect(sonuc.toplam).toBe(2)
    expect(ozet(sonuc.suzgec.turler)).toEqual(['Banyo Fanları:2', 'Kanal Fanları:0'])
  })

  it('adresten gelen boş kombinasyon sonuçsuz ekranı değil, 0 sonuçlu listedir', async () => {
    const sonuc = await ara({ tur: 'kanal', marka: 'casals' })
    expect(sonuc.durum).toBe('sonuc')
    expect(sonuc.toplam).toBe(0)
    expect(ozet(sonuc.suzgec.markalar)).toEqual(['Vortice:31', 'Casals:0*'])
  })

  it('sonuçta olmayan değer yok sayılır', async () => {
    const sonuc = await ara({ tur: 'yok-boyle-tur', marka: 'yok' })
    expect(sonuc.tur).toBeNull()
    expect(sonuc.marka).toBeNull()
    expect(sonuc.toplam).toBe(35)
  })

  it('süzgeç sayfalamayı etkiler: model sayısı süzülmüş listeden, sayfa aralığa iner', async () => {
    const kanal = await ara({ q: 'lineo', sayfa: 2, tur: 'kanal' })
    expect(kanal.modelToplam).toBe(30)
    expect(kanal.sayfa).toBe(2)
    expect(kanal.modeller).toHaveLength(6)
    // Sonuçta olmayan tür (lineo sorgusunda banyo yok) yok sayılır: liste süzülmez.
    const olmayan = await ara({ q: 'lineo', sayfa: 2, tur: 'banyo' })
    expect(olmayan.tur).toBeNull()
    expect(olmayan.modelToplam).toBe(30)
  })

  it('marka okuyucusu yoksa marka çipi çıkmaz, arama çalışır (öneri ucu bu okumayı vermez)', async () => {
    const sonuc = await aramaYap(
      { q: 'fan', sayfa: 1, dil: 'tr' },
      { kategoriAgaci: async () => AGAC, yayindakiSeriler: async () => SERILER, aileModelleri: async (id) => MODELLER[id] ?? [] },
    )
    expect(sonuc.suzgec.markalar).toEqual([])
    expect(sonuc.toplam).toBe(35)
  })

  it('EN: çipler EN adıyla', async () => {
    const en = await ara({ dil: 'en', q: 'fan' })
    expect(en.suzgec.turler.map((c) => c.ad)).toEqual(['Duct Fans', 'Bathroom Fans'])
  })

  it('yükleyiciden gelen satırlar değişmez', async () => {
    const once = JSON.stringify([SERILER, MODELLER, AGAC])
    await ara({ tur: 'banyo' })
    expect(JSON.stringify([SERILER, MODELLER, AGAC])).toBe(once)
  })
})

describe('model satırı verisi (AR-20, AR-24)', () => {
  it('seri kapağı satırın görseli; iki dilin adı ve adresi teklif listesi için taşınır', async () => {
    const sonuc = await aramaYap({ q: 'VRT-17160', sayfa: 1, dil: 'tr' }, yukleyiciler())
    const m = sonuc.modeller[0]
    expect(m?.foto).toBe('https://medya.venthub.com.tr/lineo.webp')
    expect(m?.adlar).toEqual({ tr: 'Vortice Lineo 100 Quiet Kanal Tipi Fan', en: 'Vortice Lineo 100 Quiet Inline Duct Fan' })
    expect(m?.adresler).toEqual({
      tr: '/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160',
      en: '/en/products/vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h-p-vrt-17160',
    })
  })
})

describe('aramaSuzgecDegeri', () => {
  it('ilk değer, küçük harf, yalnız güvenli karakter; bozuk ya da boş değer null', () => {
    expect(aramaSuzgecDegeri('Banyo')).toBe('banyo')
    expect(aramaSuzgecDegeri(['kanal', 'x'])).toBe('kanal')
    for (const kotu of ['', ' ', 'a b', '<x>', 'a'.repeat(65), undefined, '../x']) expect(aramaSuzgecDegeri(kotu)).toBeNull()
  })
})
