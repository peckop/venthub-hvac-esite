// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogModelOzet } from '@/lib/services/katalog/tipler'

/**
 * URN-203 D3: arama öneri ucu. Sahte olan yalnız yükleyiciler (DB); arama mantığı, oran sınırı ve rota tablosu GERÇEKTİR.
 * Sınanan sözler: sınır (4 ürün, 4 model), kısa/geçersiz girdi, dil doğrulaması, oran sınırı (429 + Retry-After; istemci başlığı
 * değiştirilince ayrı kova, X-Forwarded-For yok sayılır), hata gövdesinde ayrıntı yok, önbellek başlıkları.
 */

const kategori = { id: 'k', ust_id: null, kademe: 1, kod: 'kanal', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar: [] } as KategoriDugumu

function aileSatiri(o: Partial<KatalogAile>): KatalogAile {
  return {
    id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  } as KatalogAile
}

const seri = (n: number) =>
  aileSatiri({
    id: `a${n}`, kod: `lineo-${n}`, ad_tr: `Lineo Seri ${n}`, ad_en: `Lineo Series ${n}`, slug_tr: `lineo-seri-${n}`, slug_en: `lineo-series-${n}`,
    kapak_gorsel_yol: n === 1 ? 'https://medya.venthub.com.tr/l1.webp' : null, sira: n,
  })

const model = (n: number, aile: number) =>
  ({
    id: `m${aile}-${n}`, aile_id: `a${aile}`, sku: `LNO-${aile}${n}`, model_kodu: null, ad_tr: `Lineo Model ${aile}-${n}`, ad_en: `Lineo Model ${aile}-${n}`,
    kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: `lineo-model-${aile}-${n}`, slug_en: `lineo-model-${aile}-${n}`, teknik: {}, teklif_modu: true,
  }) as KatalogModelOzet

const durum = { dus: false }
const SERILER = Array.from({ length: 7 }, (_, i) => seri(i + 1))

vi.mock('@/lib/katalog/sayfa/arama-yukleyiciler', () => ({
  ARAMA_YUKLEYICILERI: {
    kategoriAgaci: async () => {
      if (durum.dus) throw new Error('veritabani-baglanti-parolasi-sizdi')
      return [kategori]
    },
    yayindakiSeriler: async () => SERILER,
    aileModelleri: async (id: string) => {
      const a = Number(id.slice(1))
      return Array.from({ length: 3 }, (_, n) => model(n + 1, a))
    },
  },
}))

const { GET, dynamic } = await import('./route')

let sayac = 0
/** Her istek kendi IP'sinden gelir; oran sınırı testleri kendi adresini seçer. */
function istek(sorgu: string, ip = `203.0.113.${(sayac += 1)}`, ek: Record<string, string> = {}) {
  return new Request(`http://yerel.test/api/arama/oneri?${sorgu}`, { headers: { 'x-real-ip': ip, ...ek } })
}

describe('GET /api/arama/oneri', () => {
  it('dinamik uç; kısa sorguda boş liste ve okuma yok', async () => {
    expect(dynamic).toBe('force-dynamic')
    const yanit = await GET(istek('q=l&lang=tr'))
    expect(yanit.status).toBe(200)
    expect(await yanit.json()).toEqual({ durum: 'ok', q: 'l', tur: null, urunler: [], modeller: [], belgeler: [], markalar: [], gruplar: [], turler: [], sayfalar: [], sss: [], bunuMu: null, gevsek: null })
  })

  it('sonuç: en çok 4 ürün ve 4 model; adresler rota tablosundan, foto yoksa null', async () => {
    const yanit = await GET(istek('q=lineo&lang=tr'))
    expect(yanit.status).toBe(200)
    const govde = await yanit.json()
    expect(govde.durum).toBe('ok')
    expect(govde.urunler).toHaveLength(4)
    expect(govde.modeller).toHaveLength(4)
    expect(govde.urunler[0]).toEqual(expect.objectContaining({ ad: expect.stringContaining('Lineo'), modelSayisi: 3 }))
    for (const u of govde.urunler) expect(u.adres === null || u.adres.startsWith('/tr/')).toBe(true)
    expect(govde.modeller[0]).toEqual({ ad: expect.any(String), kod: expect.stringMatching(/^LNO-/), seriAd: expect.any(String), adres: null, seriKodu: expect.any(String) })
    // Adres, model slug'ının ürün kodu biçiminde olmasını ister (`modelAdresi`); sahte kayıtta yok, ucun uydurma adres üretmediği burada kilitli.
  })

  it('İngilizce: adresler /en/ ile başlar', async () => {
    const govde = await (await GET(istek('q=lineo&lang=en'))).json()
    expect(govde.urunler.length).toBeGreaterThan(0)
    for (const u of govde.urunler) expect(u.adres === null || u.adres.startsWith('/en/')).toBe(true)
  })

  it('geçersiz ya da eksik dil: 400, gövdede ayrıntı yok', async () => {
    for (const s of ['q=lineo', 'q=lineo&lang=de', 'q=lineo&lang=../etc']) {
      const yanit = await GET(istek(s))
      expect(yanit.status).toBe(400)
      expect(await yanit.json()).toEqual({ durum: 'gecersiz' })
    }
  })

  it('önbellek: başarılı yanıt public 60 sn, hata ve geçersiz no-store; çerez yazmaz', async () => {
    const iyi = await GET(istek('q=lineo&lang=tr'))
    expect(iyi.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(iyi.headers.get('Set-Cookie')).toBeNull()
    expect((await GET(istek('q=lineo&lang=xx'))).headers.get('Cache-Control')).toBe('no-store')
  })

  it('okuma düşerse 500 ve yalnız { durum: hata }: iç ileti sızmaz', async () => {
    durum.dus = true
    try {
      const yanit = await GET(istek('q=lineo&lang=tr'))
      expect(yanit.status).toBe(500)
      const metin = await yanit.text()
      expect(JSON.parse(metin)).toEqual({ durum: 'hata' })
      expect(metin).not.toContain('parola')
      expect(yanit.headers.get('Cache-Control')).toBe('no-store')
    } finally {
      durum.dus = false
    }
  })

  it('oran sınırı: aynı x-real-ip için 31. istek 429 + Retry-After; başka adres etkilenmez', async () => {
    const ip = '198.51.100.7'
    for (let i = 0; i < 30; i += 1) expect((await GET(istek('q=l&lang=tr', ip))).status).toBe(200)
    const asan = await GET(istek('q=l&lang=tr', ip))
    expect(asan.status).toBe(429)
    expect(Number(asan.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
    expect((await GET(istek('q=l&lang=tr', '198.51.100.8'))).status).toBe(200)
  })

  it('x-forwarded-for yok sayılır: başlığı değiştirerek sınır aşılamaz', async () => {
    const ip = '198.51.100.20'
    for (let i = 0; i < 30; i += 1) await GET(istek('q=l&lang=tr', ip, { 'x-forwarded-for': `10.0.0.${i}` }))
    expect((await GET(istek('q=l&lang=tr', ip, { 'x-forwarded-for': '10.9.9.9' }))).status).toBe(429)
  })

  it('kiracı ya da uç adı sorgudan alınmaz: fazladan parametreler sonucu değiştirmez', async () => {
    const temel = await (await GET(istek('q=lineo&lang=tr'))).json()
    const oyun = await (await GET(istek('q=lineo&lang=tr&tenant=baska&kiraci=baska&uc=baska'))).json()
    expect(oyun).toEqual(temel)
  })
})
