import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import AracSayfasi, { generateMetadata as aracUstVeri, generateStaticParams as aracStatik } from '@/app/[lang]/(vitrin)/hesapla/[arac]/page'
import { sozluk } from '@/i18n'
import type { KatalogAile, KatalogMarka, KatalogModel } from '@/lib/services/katalog/tipler'
import { JET_SAYFASI_OT_ANAHTARLARI } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/hesapla-ortak'
import { FAN_FIKSTUR } from './fan-secim.fikstur'
import { HESAP_VERISI } from './veri'

/**
 * URN-206, TSR-311: `/tr/hesapla` ve `/en/calculate` (iç yazımda aynı segment) gerçek sayfa olarak çağrılır. Gövdenin kendi davranışı
 * `hesapla-govdesi.test.tsx`'te; burada bağlama ölçülür: statik üretim, üst veri, sunucu HTML'i (ilk fan önerisi dahil), ürün okuması (45 SKU), derleme kapısı.
 * Beklenen adresler ve sayılar düz yazıdır (rota tablosu `adres.json`, üretici verisi `hesap-kaynak-2026-12-11.json`: 8 perde + 37 jet fan).
 */
const sahte = vi.hoisted(() => ({
  katalogHazirMi: vi.fn(),
  push: vi.fn(),
  model: vi.fn(),
  modelGorselleri: vi.fn(),
  yayindakiSeriler: vi.fn(),
  markaListesi: vi.fn(),
  seriModelleri: vi.fn(),
}))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('@/lib/katalog/sayfa/hesapla-yukleyiciler', () => ({
  HESAPLA_YUKLEYICILERI: {
    model: sahte.model,
    modelGorselleri: sahte.modelGorselleri,
    yayindakiSeriler: sahte.yayindakiSeriler,
    markaListesi: sahte.markaListesi,
  },
}))
vi.mock('@/lib/services/katalog/yukleyici', async (asil) => ({ ...(await asil<object>()), yayindakiSerilerYukle: sahte.yayindakiSeriler, seriModelleriTopluYukle: sahte.seriModelleri }))
/* Öneri satırlarının ürün bilgisi ayrı okuyucudan gelir (perde ve jet okuma sayımları bozulmasın diye `sahte.model` kullanılmaz). */
vi.mock('@/lib/hesaplayici/fan-veri-yukle', () => ({
  fanVeriSetiYukle: async () => FAN_FIKSTUR,
  fanUrunBilgisiYukle: async (_dil: string, skular: string[]) =>
    Object.fromEntries(skular.map((sku) => [sku, { marka: 'Vortice', seri: 'Kanal fanları', gorsel: 'https://medya.test/' + sku + '.webp', href: '/tr/urunler/' + sku }])),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: sahte.push }),
  useSearchParams: () => new URLSearchParams(),
}))

const AILE = {
  id: 'a-1', marka_id: 'mk-1', kategori_id: 'k', ust_aile_id: null, kod: 'vortice-hava-perdesi', seri_kodu: null, ad_tr: 'Hava Perdesi', ad_en: 'Air Curtain',
  kisa_ad_tr: null, kisa_ad_en: null, slug_tr: '', slug_en: '', aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0,
} as KatalogAile
const MARKA = {
  id: 'mk-1', kod: 'vortice', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
  yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1,
} as KatalogMarka
const modelOlustur = (sku: string): KatalogModel =>
  ({
    id: `m-${sku}`, aile_id: 'a-1', sku, model_kodu: null, ad_tr: `Ad ${sku}`, ad_en: `Name ${sku}`, kisa_aciklama_tr: null, kisa_aciklama_en: null,
    slug_tr: '', slug_en: '', teknik: {}, teklif_modu: true, ekstra: null, kontrol: null, hiz_profili: null, isi_egrisi: null,
  }) as KatalogModel

const TUM_SKULAR = [...(HESAP_VERISI.perde?.model ?? []), ...(HESAP_VERISI.jet?.model ?? [])].map((m) => m.sku)
const ozellik = (lang: string, bolum = 'hesapla') => ({ params: Promise.resolve({ lang, bolum }) })
/* TSR-331: her araç kendi adresindedir; yol parçası (TR) iki dilde de aynı klasöre yazılır (`/en/calculate/room-fan` → `hesapla/oda-icin-fan`). */
const aracOzellik = (lang: string, arac = 'oda-icin-fan') => ({ params: Promise.resolve({ lang, arac }) })

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(true)
  sahte.model.mockImplementation(async (sku: string) => modelOlustur(sku))
  sahte.modelGorselleri.mockResolvedValue([])
  sahte.yayindakiSeriler.mockResolvedValue([AILE])
  sahte.markaListesi.mockResolvedValue([MARKA])
  sahte.seriModelleri.mockResolvedValue(new Map())
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('hesapla sayfası: statik üretim ve üst veri', () => {
  it('iki dilde de statik parametre var (katalog hazır olsun olmasın); sayfa 404 verilenlerden çıktı', async () => {
    for (const lang of ['tr', 'en']) expect(await generateStaticParams({ params: { lang } })).toContainEqual({ bolum: 'hesapla' })
    sahte.katalogHazirMi.mockResolvedValue(false)
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toContainEqual({ bolum: 'hesapla' })
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toContainEqual({ bolum: 'teklif-listesi' })
  })

  it('üst veri: başlık ve açıklama sözlükten, canonical sorgusuz ve karşılıklı hreflang, noindex değil', async () => {
    const tr = await generateMetadata(ozellik('tr'))
    expect(tr.title).toBe('Hesapla')
    expect(tr.description).toBe(sozluk('tr')['ha.giris-ust-veri'])
    expect(tr.alternates?.canonical).toBe('/tr/hesapla')
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/hesapla', en: '/en/calculate', 'x-default': '/tr/hesapla' })
    expect(tr.robots).toBeUndefined()
    const en = await generateMetadata(ozellik('en'))
    expect(en.title).toBe('Calculate')
    expect(en.alternates?.canonical).toBe('/en/calculate')
    expect(en.alternates?.languages).toEqual({ tr: '/tr/hesapla', en: '/en/calculate', 'x-default': '/tr/hesapla' })
  })

  it('hâlâ sayfası olmayan sabit adres 404 verir (teklif listesi)', async () => {
    await expect(Sayfa(ozellik('tr', 'teklif-listesi'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(Sayfa(ozellik('de'))).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('hesapla araç sayfası: adres, üst veri, 404 (TSR-331, HS3-4, 13, 14)', () => {
  it('statik parametreler açık araçlardır (otopark dahil, TSR-332)', () => {
    expect(aracStatik()).toEqual([{ arac: 'oda-icin-fan' }, { arac: 'hava-perdesi' }, { arac: 'jet-fan' }, { arac: 'otopark' }])
  })

  it('her araç kendi canonical ve karşılıklı hreflang adresini taşır, sorgusuz', async () => {
    const tr = await aracUstVeri(aracOzellik('tr', 'hava-perdesi'))
    expect(tr.title).toBe('Hava perdesi hesabı')
    expect(tr.alternates?.canonical).toBe('/tr/hesapla/hava-perdesi')
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/hesapla/hava-perdesi', en: '/en/calculate/air-curtain', 'x-default': '/tr/hesapla/hava-perdesi' })
    const en = await aracUstVeri(aracOzellik('en', 'jet-fan'))
    expect(en.alternates?.canonical).toBe('/en/calculate/jet-fan')
    expect(en.alternates?.languages).toEqual({ tr: '/tr/hesapla/jet-fan', en: '/en/calculate/jet-fan', 'x-default': '/tr/hesapla/jet-fan' })
  })

  it('tanınmayan araç ya da yanlış dil 404 verir; üst veri boş', async () => {
    for (const parca of ['car-park', 'hrv', 'xyz']) await expect(AracSayfasi(aracOzellik('tr', parca))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(AracSayfasi(aracOzellik('de'))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(await aracUstVeri(aracOzellik('tr', 'hrv'))).toEqual({})
  })
})

describe('otopark kat planı sayfası (TSR-332, HS3-101…HS3-104, HS3-190…HS3-197)', () => {
  const TEK_YONLU = (HESAP_VERISI.jet?.model ?? []).filter((m) => m.ters !== true).map((m) => m.sku)

  it('üst veri: kendi başlığı ve açıklaması, sorgusuz canonical, karşılıklı hreflang', async () => {
    const tr = await aracUstVeri(aracOzellik('tr', 'otopark')), en = await aracUstVeri(aracOzellik('en', 'otopark'))
    expect(tr.title).toBe('Otopark havalandırması')
    expect(tr.description).toBe(sozluk('tr')['ha.ot-ust-veri'])
    expect(tr.alternates?.canonical).toBe('/tr/hesapla/otopark')
    expect(en.alternates?.canonical).toBe('/en/calculate/car-park')
    expect(en.alternates?.languages).toEqual({ tr: '/tr/hesapla/otopark', en: '/en/calculate/car-park', 'x-default': '/tr/hesapla/otopark' })
  })

  it('ilk HTML katı ve sonucu taşır; yalnız tek yönlü jet fanlar okunur; ana egzoz listesi katalogdan gelir', async () => {
    sahte.seriModelleri.mockResolvedValue(new Map([['a-1', { modeller: [{ sku: 'EGZ-1', teknik: { max_delivery_m3h: 200000, max_static_pressure_pa: 1200 } }] }]]))
    sahte.yayindakiSeriler.mockResolvedValue([{ ...AILE, kod: 'vortice-mpc-ed-f400' }])
    const html = renderToStaticMarkup(await AracSayfasi(aracOzellik('tr', 'otopark')))
    expect(html).toContain('51.840')
    expect(html).toContain('EGZ-1')
    expect(html).not.toMatch(/⟦|NaN/)
    expect(new Set(sahte.model.mock.calls.map((c) => c[0] as string))).toEqual(new Set([...TEK_YONLU, 'EGZ-1']))
  })

  it('yayında olmayan jet fan önerilmez (HS3-191)', async () => {
    sahte.model.mockImplementation(async (sku: string) => (sku === 'VRT-45653' ? null : modelOlustur(sku)))
    expect(renderToStaticMarkup(await AracSayfasi(aracOzellik('tr', 'otopark')))).not.toContain('VRT-45653')
  })

  it('derleme anında katalog yoksa okuma yapılmaz, sayfa yine sonuçla üretilir; ana egzoz "teklifte belirlenir"', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    sahte.katalogHazirMi.mockResolvedValue(false)
    const html = renderToStaticMarkup(await AracSayfasi(aracOzellik('tr', 'otopark')))
    expect(sahte.model).not.toHaveBeenCalled()
    expect(html).toContain('51.840')
    expect(html).toContain('Model teklifte belirlenir.')
  })

  it('kat planı metinleri öteki araç sayfalarına inmez; jet sayfası yalnız kendi çizdiği ha.ot-* anahtarlarını alır (TSR-340, ham ⟦⟧ kusuru)', async () => {
    const otAnahtar = async (dil: 'tr' | 'en', arac: string) => {
      const govde = await AracSayfasi(aracOzellik(dil, arac))
      const m = (govde.props as { metin: Record<string, string> }).metin
      return Object.keys(m).filter((k) => k.startsWith('ha.ot-')).sort()
    }
    const jet = [...JET_SAYFASI_OT_ANAHTARLARI].sort()
    for (const dil of ['tr', 'en'] as const) {
      expect(await otAnahtar(dil, 'jet-fan')).toEqual(jet)
      expect(await otAnahtar(dil, 'oda-icin-fan')).toEqual([])
      expect(await otAnahtar(dil, 'hava-perdesi')).toEqual([])
    }
  })
})

describe('hesapla giriş sayfası (HS3-31…76 ana noktalar)', () => {
  it('giriş: ürün okuması yok, tek h1, açık 4 bağlantı', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(sahte.model).not.toHaveBeenCalled()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(document.body.textContent).not.toContain('⟦')
    const hedefler = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    for (const h of ['/tr/hesapla/oda-icin-fan', '/tr/hesapla/hava-perdesi', '/tr/hesapla/jet-fan', '/tr/hesapla/otopark']) expect(hedefler).toContain(h)
  })
})

describe('hesapla sayfası: sunucu HTML ve içerik', () => {
  it('sunucu çıktısı gövdeyi taşır: başlık, varsayılan sonuçlar ve ilk fan önerisi ağa çıkmadan HTML içinde (HS2-5)', async () => {
    const html = renderToStaticMarkup(await AracSayfasi(aracOzellik('tr')))
    expect(html).toContain('data-vh-hesapla')
    expect(html).toContain('325 m³/h')
    expect(html).toContain('85 Pa')
    expect(html).toContain('Lineo 200 Quiet')
    expect(html).not.toContain('⟦')
    expect(html).not.toContain('NaN')
  })

  it('Türkçe: başlık = araç adı, yol şeridi, "Bütün hesaplar" bağlantısı, başka araca bağlantı yok; İngilizce: sözlük İngilizce; HRV yok', async () => {
    render(await AracSayfasi(aracOzellik('tr')))
    expect(screen.getByRole('heading', { level: 1, name: 'Oda için fan' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Bütün hesaplar' }).getAttribute('href')).toBe('/tr/hesapla')
    expect(document.querySelectorAll('a[href^="/tr/hesapla/"]')).toHaveLength(0)
    expect(screen.getByRole('link', { name: 'Hesapla' }).getAttribute('href')).toBe('/tr/hesapla')
    expect(document.body.textContent).not.toMatch(/HRV/)
    expect(screen.getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
    cleanup()
    render(await AracSayfasi(aracOzellik('en')))
    expect(screen.getByRole('heading', { level: 1, name: 'Fan for a room' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'All calculators' }).getAttribute('href')).toBe('/en/calculate')
    expect(document.querySelectorAll('a[href^="/en/calculate/"]')).toHaveLength(0)
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/en')
    expect(document.body.textContent).not.toContain('⟦')
  })

  it('"Bu hatla teklif iste" bağlantısı rota tablosundan, ihtD ve ihtP taşır; perde sekmesinde ürün adları katalogdan gelir', async () => {
    render(await AracSayfasi(aracOzellik('tr')))
    expect(screen.getByRole('link', { name: 'Bu hatla teklif iste' }).getAttribute('href')).toBe('/tr/teklif-iste?ihtD=325&ihtP=85')
    cleanup()
    render(await AracSayfasi(aracOzellik('tr', 'hava-perdesi')))
    expect(document.body.textContent).toContain('Ad VRT-65198')
  })

  it('"Sırada ne var" bandı: Ürünler eylemi ürünler köküne gider, Başa dön var; teklif listesi eylemi yok (HS-101 istemci deposu)', async () => {
    render(await AracSayfasi(aracOzellik('tr')))
    expect(screen.getByText('Sırada ne var?')).toBeTruthy()
    expect(screen.getByText('Başa dön', { exact: false })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Ürünler/ }))
    expect(sahte.push).toHaveBeenCalledWith('/tr/urunler')
    expect(screen.queryByRole('button', { name: /Teklif listesine git/ })).toBeNull()
  })
})

describe('hesapla sayfası: ürün okuması (HS-145)', () => {
  it('45 SKU (8 perde + 37 jet fan) bir kez okunur; HRV yoktur; galeri bulunan model başınadır', async () => {
    await AracSayfasi(aracOzellik('tr', 'jet-fan'))
    expect(TUM_SKULAR).toHaveLength(45)
    expect(sahte.model).toHaveBeenCalledTimes(45)
    expect(sahte.model.mock.calls.map((c) => c[0] as string).sort()).toEqual([...TUM_SKULAR].sort())
    expect(sahte.modelGorselleri).toHaveBeenCalledTimes(45)
    expect(sahte.yayindakiSeriler).toHaveBeenCalledTimes(1)
    expect(sahte.markaListesi).toHaveBeenCalledTimes(1)
    expect(TUM_SKULAR.some((sku) => /HRV/i.test(sku))).toBe(false)
  })

  it('katalogda olmayan SKU: sayfa açılır ve perde sekmesinde SKU ad olarak yazılır', async () => {
    sahte.model.mockResolvedValue(null)
    render(await AracSayfasi(aracOzellik('tr', 'hava-perdesi')))
    expect(document.body.textContent).toContain('VRT-65198')
    expect(document.body.textContent).not.toContain('Ad VRT-65198')
  })

  it('derleme anında katalog okunamıyorsa sayfa katalogsuz üretilir (okuma yok, ilk öneri yok); çalışma zamanında hata yükselir', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    sahte.katalogHazirMi.mockResolvedValue(false)
    const html = renderToStaticMarkup(await AracSayfasi(aracOzellik('tr')))
    expect(sahte.model).not.toHaveBeenCalled()
    expect(html).not.toContain('Lineo 200 Quiet')
    expect(html).toContain('325 m³/h')
    vi.unstubAllEnvs()
    sahte.model.mockRejectedValue(new Error('fetch failed'))
    await expect(AracSayfasi(aracOzellik('tr', 'hava-perdesi'))).rejects.toThrow('fetch failed')
  })
})

describe('hesapla sayfası: kaynak sözleşmesi (kural 4, 5)', () => {
  const oku = (...parca: string[]): string => readFileSync(path.join(process.cwd(), ...parca), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const GOVDE = oku('app', '[lang]', '(vitrin)', '[bolum]', '_bilesen', 'hesapla.tsx')

  it('sunucu bileşeni: istemci işareti, dinamikleştiren API ve sayfa kökünde Suspense yok', () => {
    expect(GOVDE).not.toMatch(/^\s*['"]use client['"]/m)
    for (const desen of [/\bcookies\s*\(/, /\bheaders\s*\(/, /\bsearchParams\b/, /\buseSearchParams\b/, /force-dynamic/, /\bSuspense\b/]) expect(GOVDE, String(desen)).not.toMatch(desen)
  })

  it('elle adres ve bölüm adı yok: bağlantılar rota tablosundan', () => {
    expect(GOVDE).not.toMatch(/['"`]\/(?:tr|en)\//)
    expect(GOVDE).not.toMatch(/-p-/)
  })
})
