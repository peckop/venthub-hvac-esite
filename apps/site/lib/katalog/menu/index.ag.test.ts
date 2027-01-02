// @vitest-environment node
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// test-destek, `next/cache`i içe alan yükleyiciden ÖNCE gelir (AsyncLocalStorage kurulumu, test-destek.ts başı).
import { sahteNextOnbellegi } from '@/lib/services/katalog/test-destek'
import { menuGruplariYukle } from './index'

/**
 * URN-213: menünün UÇTAN UCA davranışı. Hiçbir katalog yükleyicisi ve ortam denetimi sahtelenmez: gerçek `menuGruplariYukle`, gerçek
 * önbellekli yükleyiciler (`unstable_cache` gerçek, depo bellek içi taklit), gerçek ortam denetimi (`katalog/sayfa/yukleyiciler.ts`, sayfalarla
 * aynı yol) ve gerçek supabase-js istemcisi çalışır. Yalnız ağ katmanı (`fetch`) sahteliyor.
 *
 *  - CI ortamı: `NEXT_PUBLIC_SUPABASE_URL` sahte bir 127.0.0.1 adresidir ve oraya kimse dinlemez. Ortam "kurulu" sayılır (adres geçerli), okuma
 *    ağa gider ve "TypeError: fetch failed" ile biter. URN-254: menü FIRLATIR (sayfa menüsüz önbelleğe girmesin) ve uyarı da yazar.
 *  - Kontrol: aynı bağlama, ağ yanıt verince menüyü kurar (yukarıdaki boş listenin başka bir kısa devreden gelmediğini gösterir).
 */
const depo = sahteNextOnbellegi()
afterAll(() => depo.sok())

const KATEGORILER = [
  {
    id: 'k-konut', ust_id: null, kademe: 1, kod: 'konut', baslik: false, slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
    ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null,
    aciklama_tr: null, aciklama_en: null, kart_kolonlari: null, sira: 0,
  },
  {
    id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'bathroom-toilet-fans', baslik: false, slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans',
    ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null,
    aciklama_tr: null, aciklama_en: null, kart_kolonlari: null, sira: 0,
  },
]
const KAPAK = 'https://medya.venthub.com.tr/seri/banyo.webp'
const SERILER = [{ id: 'a-1', kategori_id: 'k-banyo', kapak_gorsel_yol: KAPAK, katalog_model: [{ id: 'm-1' }, { id: 'm-2' }] }]

let uyari: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  depo.temizle()
  // CI'daki sahte ortam: geçerli bir adres (ortam "kurulu"), dinleyen yok.
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_publishable_ci_sahte')
  uyari = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  uyari.mockRestore()
})

describe('menuGruplariYukle: gerçek yükleyiciler, ağ sahte', () => {
  it('CI ortamında (sahte 127.0.0.1) okuma "fetch failed" ile biter; menü FIRLATIR (URN-254) ve nedeni uyarıya yazar', async () => {
    vi.useFakeTimers() // supabase-js ağ hatasında 1 + 2 + 4 sn kendi bekler: sahte zamanlayıcıyla geçer
    const ag = vi.fn(() => Promise.reject(new TypeError('fetch failed', { cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:54321'), { code: 'ECONNREFUSED' }) })))
    vi.stubGlobal('fetch', ag)

    const [sonuc] = await Promise.all([menuGruplariYukle('tr').then(() => null, (e: unknown) => e), vi.advanceTimersByTimeAsync(15_000)])

    expect(sonuc).toBeInstanceOf(Error)
    expect((sonuc as Error).message).toContain('fetch failed')
    // Okuma gerçekten ağa gitti: ortam "kurulu değil" kısa devresi değil, bağlantı hatası.
    expect(ag).toHaveBeenCalled()
    expect(uyari).toHaveBeenCalledTimes(1)
    const mesaj = String(uyari.mock.calls[0]?.[0])
    expect(mesaj).toContain('fetch failed')
    expect(mesaj).not.toContain('ortamı kurulu değil')
    // Hata önbelleğe yazılmaz: bir sonraki istek yeniden okur.
    expect(depo.yazimlar).toEqual([])
  })

  it('ortam değişkenleri yoksa ya da gizli anahtar taşıyorsa ağa hiç gidilmez: boş liste ve "ortamı kurulu değil" uyarısı (sayfalarla aynı denetim)', async () => {
    const ag = vi.fn(() => Promise.reject(new TypeError('fetch failed')))
    vi.stubGlobal('fetch', ag)

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    await expect(menuGruplariYukle('en')).resolves.toEqual([])
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_secret_yanlis')
    await expect(menuGruplariYukle('tr')).resolves.toEqual([])

    expect(ag).not.toHaveBeenCalled()
    expect(uyari).toHaveBeenCalledTimes(2)
    for (const cagri of uyari.mock.calls) expect(String(cagri[0])).toContain('ortamı kurulu değil')
  })

  it('derlemede (NEXT_PHASE=phase-production-build) sahte loopback adresiyle ağa gidilmez: boş liste ve "ortamı kurulu değil" uyarısı (URN-254, CI derlemesi)', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    const ag = vi.fn(() => Promise.reject(new TypeError('fetch failed')))
    vi.stubGlobal('fetch', ag)

    for (const adres of ['http://127.0.0.1:54321', 'http://localhost:54321']) {
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', adres)
      await expect(menuGruplariYukle(adres.includes('local') ? 'en' : 'tr')).resolves.toEqual([])
    }

    expect(ag).not.toHaveBeenCalled()
    expect(uyari).toHaveBeenCalledTimes(2)
    for (const cagri of uyari.mock.calls) expect(String(cagri[0])).toContain('ortamı kurulu değil')
  })

  it('çalışma anında (derleme değil) E2E_SAHTE_SUPABASE=1 bayrağı varsa menü okumayı atlar: boş liste ve uyarı; bayrak yoksa aynı loopback adreste FIRLATIR (URN-254, tarayıcı işi)', async () => {
    vi.useFakeTimers()
    const ag = vi.fn(() => Promise.reject(new TypeError('fetch failed')))
    vi.stubGlobal('fetch', ag)

    vi.stubEnv('E2E_SAHTE_SUPABASE', '1')
    await expect(menuGruplariYukle('tr')).resolves.toEqual([])
    expect(ag).not.toHaveBeenCalled()
    expect(String(uyari.mock.calls[0]?.[0])).toContain('ortamı kurulu değil')

    vi.stubEnv('E2E_SAHTE_SUPABASE', '')
    const [sonuc] = await Promise.all([menuGruplariYukle('en').then(() => null, (e: unknown) => e), vi.advanceTimersByTimeAsync(15_000)])
    expect(sonuc).toBeInstanceOf(Error)
    expect(ag).toHaveBeenCalled()
  })

  it('bayrak canlıya sızsa bile gerçek adreste etkisizdir: okuma yapılır ve hata FIRLAR (sessiz boş menü olmaz)', async () => {
    vi.useFakeTimers()
    vi.stubEnv('E2E_SAHTE_SUPABASE', '1')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://proje.supabase.co')
    const ag = vi.fn(() => Promise.reject(new TypeError('fetch failed')))
    vi.stubGlobal('fetch', ag)

    const [sonuc] = await Promise.all([menuGruplariYukle('tr').then(() => null, (e: unknown) => e), vi.advanceTimersByTimeAsync(15_000)])

    expect(sonuc).toBeInstanceOf(Error)
    expect(ag).toHaveBeenCalled()
  })

  it('kontrol: ağ yanıt verince aynı bağlama menüyü kurar (iki tablo okunur, tür fotoğrafı serinin kapağına düşer, hata uyarısı yok)', async () => {
    const yanit = (govde: unknown): Response => new Response(JSON.stringify(govde), { status: 200, headers: { 'content-type': 'application/json' } })
    const ag = vi.fn((girdi: string | URL | Request) => {
      const adres = String(girdi instanceof Request ? girdi.url : girdi)
      if (adres.includes('/rest/v1/katalog_kategori')) return Promise.resolve(yanit(KATEGORILER))
      if (adres.includes('/rest/v1/katalog_aile')) return Promise.resolve(yanit(SERILER))
      return Promise.reject(new TypeError(`beklenmeyen istek: ${adres}`))
    })
    vi.stubGlobal('fetch', ag)

    expect(await menuGruplariYukle('tr')).toEqual([
      {
        id: 'konut',
        ad: 'Konut Havalandırma Ürünleri',
        model: 2,
        href: '/tr/urunler/konut-havalandirma-urunleri',
        turler: [{ id: 'bathroom-toilet-fans', ad: 'Banyo Fanları', model: 2, href: '/tr/urunler/banyo-fanlari', foto: KAPAK }],
      },
    ])
    expect(uyari).not.toHaveBeenCalled()
    const istenenler = ag.mock.calls.map(([girdi]) => String(girdi instanceof Request ? girdi.url : girdi))
    expect(istenenler.some((a) => a.includes('/rest/v1/katalog_kategori'))).toBe(true)
    expect(istenenler.some((a) => a.includes('/rest/v1/katalog_aile'))).toBe(true)
    // Yalnız menünün iki okuması: model tablosuna ayrı istek yok (sayım gömülü kimlikle aynı sorguda).
    expect(istenenler.some((a) => a.includes('/rest/v1/katalog_model'))).toBe(false)
  })
  // URN-254 şartı (OPS): derlemede TEK geçici kopma menü okumasını (dolayısıyla imajı) düşürmemeli; okuma istemcisinin derleme yeniden denemesi
  // (`lib/supabase/yeniden-dene.ts`: 522 ve benzeri ağ geçidi hataları, 57014/25P02) menü okumasını da kapsar. Üst üste kopma ise fırlatır.
  it('derlemede (NEXT_PHASE=phase-production-build) tek geçici 522 menü okumasını düşürmez: yeniden denenir ve menü kurulur', async () => {
    vi.useFakeTimers()
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://proje.supabase.co') // gerçek adres: loopback kısa devresi yok
    const yanit = (govde: unknown, durum = 200): Response => new Response(JSON.stringify(govde), { status: durum, headers: { 'content-type': 'application/json' } })
    let kopmaVerildi = false
    const ag = vi.fn((girdi: string | URL | Request) => {
      const adres = String(girdi instanceof Request ? girdi.url : girdi)
      if (adres.includes('/rest/v1/katalog_kategori')) {
        if (!kopmaVerildi) {
          kopmaVerildi = true
          return Promise.resolve(new Response('error code: 522', { status: 522 }))
        }
        return Promise.resolve(yanit(KATEGORILER))
      }
      if (adres.includes('/rest/v1/katalog_aile')) return Promise.resolve(yanit(SERILER))
      return Promise.reject(new TypeError(`beklenmeyen istek: ${adres}`))
    })
    vi.stubGlobal('fetch', ag)

    const [gruplar] = await Promise.all([menuGruplariYukle('tr'), vi.advanceTimersByTimeAsync(15_000)])

    expect(kopmaVerildi).toBe(true)
    expect(gruplar).toHaveLength(1)
    expect(uyari).not.toHaveBeenCalled()
  })

  it('derlemede 522 yeniden deneme sınırını aşarsa menü FIRLATIR (boş menüyle sayfa üretilmez)', async () => {
    vi.useFakeTimers()
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://proje.supabase.co') // gerçek adres: loopback kısa devresi yok
    const ag = vi.fn(() => Promise.resolve(new Response('error code: 522', { status: 522 })))
    vi.stubGlobal('fetch', ag)

    const [sonuc] = await Promise.all([menuGruplariYukle('en').then(() => null, (e: unknown) => e), vi.advanceTimersByTimeAsync(30_000)])

    expect(sonuc).toBeInstanceOf(Error)
    expect(ag.mock.calls.length).toBeGreaterThan(1)
  })
})
