import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { sozluk } from '@/i18n'
import type { KatalogAile, KatalogMarka, KatalogModel } from '@/lib/services/katalog/tipler'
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
const perdeAc = (): void => {
  fireEvent.click(screen.getByRole('tab', { name: /Hava perdesi|Air curtain/i }))
}

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(true)
  sahte.model.mockImplementation(async (sku: string) => modelOlustur(sku))
  sahte.modelGorselleri.mockResolvedValue([])
  sahte.yayindakiSeriler.mockResolvedValue([AILE])
  sahte.markaListesi.mockResolvedValue([MARKA])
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
    expect(tr.description).toBe(sozluk('tr')['ds.hesapla-alt'])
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

describe('hesapla sayfası: sunucu HTML ve içerik', () => {
  it('sunucu çıktısı gövdeyi taşır: başlık, varsayılan sonuçlar ve ilk fan önerisi ağa çıkmadan HTML içinde (HS2-5)', async () => {
    const html = renderToStaticMarkup(await Sayfa(ozellik('tr')))
    expect(html).toContain('data-vh-hesapla')
    expect(html).toContain('325 m³/h')
    expect(html).toContain('130 Pa')
    expect(html).toContain('Lineo 200 Quiet')
    expect(html).not.toContain('⟦')
    expect(html).not.toContain('NaN')
  })

  it('Türkçe: başlık, yol şeridi, üç sekme; İngilizce: sözlük İngilizce; HRV yok', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('heading', { level: 1, name: 'Hesapla' })).toBeTruthy()
    expect(within(screen.getByRole('tablist', { name: 'Hesaplayıcı' })).getAllByRole('tab')).toHaveLength(3)
    expect(document.body.textContent).not.toMatch(/HRV/)
    expect(screen.getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
    cleanup()
    render(await Sayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1, name: 'Calculate' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/en')
    expect(document.body.textContent).not.toContain('⟦')
  })

  it('"Bu hatla teklif iste" bağlantısı rota tablosundan, ihtD ve ihtP taşır; perde sekmesinde ürün adları katalogdan gelir', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('link', { name: 'Bu hatla teklif iste' }).getAttribute('href')).toBe('/tr/teklif-iste?ihtD=325&ihtP=130')
    perdeAc()
    expect(document.body.textContent).toContain('VRT-65158')
  })

  it('"Sırada ne var" bandı: Ürünler eylemi ürünler köküne gider, Başa dön var; teklif listesi eylemi yok (HS-101 istemci deposu)', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByText('Sırada ne var?')).toBeTruthy()
    expect(screen.getByText('Başa dön', { exact: false })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Ürünler/ }))
    expect(sahte.push).toHaveBeenCalledWith('/tr/urunler')
    expect(screen.queryByRole('button', { name: /Teklif listesine git/ })).toBeNull()
  })
})

describe('hesapla sayfası: ürün okuması (HS-145)', () => {
  it('45 SKU (8 perde + 37 jet fan) bir kez okunur; HRV yoktur; galeri bulunan model başınadır', async () => {
    await Sayfa(ozellik('tr'))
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
    render(await Sayfa(ozellik('tr')))
    perdeAc()
    expect(document.body.textContent).toContain('VRT-65158')
    expect(document.body.textContent).not.toContain('Ad VRT-65158')
  })

  it('derleme anında katalog okunamıyorsa sayfa katalogsuz üretilir (okuma yok, ilk öneri yok); çalışma zamanında hata yükselir', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    sahte.katalogHazirMi.mockResolvedValue(false)
    const html = renderToStaticMarkup(await Sayfa(ozellik('tr')))
    expect(sahte.model).not.toHaveBeenCalled()
    expect(html).not.toContain('Lineo 200 Quiet')
    expect(html).toContain('325 m³/h')
    vi.unstubAllEnvs()
    sahte.model.mockRejectedValue(new Error('fetch failed'))
    await expect(Sayfa(ozellik('tr'))).rejects.toThrow('fetch failed')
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
