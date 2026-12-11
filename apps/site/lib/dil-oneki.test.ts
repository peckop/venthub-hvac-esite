// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dilOnekiKarari, dilSec, tercihEdilenDil, yoluNormallestir } from './dil-oneki'

/**
 * INV-YENI-SITE-DIL-1 (ALT-261 Dalga 0 parça C): dil öneki kararı ve proxy yanıtı.
 * Kurallar docs/standards/adres-semasi-standard.md: A9 (tek sıçrama), A10 (dil tespiti), A11 (308 önbelleği).
 * 1. A10: çerez, sonra Accept-Language (q sırası), sonra tr; `en` harflerini içeren başka dil İngilizce sayılmaz.
 * 2. A9: önce eski adres haritası (308), sonra dil öneki (307); hiçbir yol iki sıçrama harcamaz.
 * 3. Matcher: `/api/*` (sağlık ucu), `/_next/*`, statik dosya, robots, sitemap proxy'ye girmez.
 * 4. Güvenlik: harita hedefi açık yönlendirme ya da döngü üretemez.
 *
 * Node ortamı: `NextRequest` gerçek Web `Request` ister; jsdom'un `URL`'ü onu bozabilir.
 */

// Gerçek eski sitedeki desen: aynı eski ad hem dilsiz (`/about`) hem dilli (`/tr/about`) kayıtlıdır. Dil öneki
// önce davransaydı `/about` → 307 `/tr/about` → 308 `/tr/hakkimizda` = iki sıçrama (ops52 spike, ölçüldü).
const harita = new Map([
  ['/about', '/tr/hakkimizda'],
  ['/tr/about', '/tr/hakkimizda'],
  ['/en/about', '/en/about-us'],
  ['/tr/products/eski-aile', '/tr/urunler/yeni-aile'],
  ['/en/products/eski-aile', '/en/products/yeni-aile'],
])

describe('INV-YENI-SITE-DIL-1 · A10 dil tespiti', () => {
  const tablo: Array<[string, string | null, string | null, 'tr' | 'en']> = [
    ['çerez yok, başlık yok → varsayılan tr', null, null, 'tr'],
    ['Türkçe Chrome varsayılanı (en yedek dil) → tr', null, 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7', 'tr'],
    ['İngilizce tarayıcı → en', null, 'en-US,en;q=0.9', 'en'],
    ['q ağırlığı sıradan önce gelir', null, 'en;q=0.5,tr;q=0.8', 'tr'],
    ['eşitlikte listede önce gelen (en)', null, 'en,tr', 'en'],
    ['eşitlikte listede önce gelen (tr)', null, 'tr,en', 'tr'],
    ['desteklenmeyen dil atlanır, ilk desteklenen seçilir', null, 'de-DE,de;q=0.9,en;q=0.5', 'en'],
    ['hiçbiri desteklenmiyor → tr', null, 'fr-FR,fr;q=0.9', 'tr'],
    ['q=0 seçilmez', null, 'en;q=0,tr;q=0.1', 'tr'],
    ['tek dil q=0 → tr', null, 'en;q=0', 'tr'],
    ['bozuk q 0 sayılır', null, 'en;q=abc,tr;q=0.2', 'tr'],
    ['q 1 üstü 1\'e kırpılır', null, 'tr;q=0.9,en;q=7', 'en'],
    ['boş başlık → tr', null, '', 'tr'],
    ['bozuk başlık → tr', null, ';;,,', 'tr'],
    ["'en' harflerini içeren başka dil İngilizce değil", null, 'fr-CH, fr;q=0.9, de;q=0.7, *;q=0.5', 'tr'],
    ['gen, ro, sl alt dizeleri İngilizce değil', null, 'tr-TR,tr;q=0.9,ro-RO;q=0.8,sl-SI;q=0.7,gen;q=0.1', 'tr'],
    ['büyük harf etiket ve boşluk', null, '  EN-gb ; Q=0.9 , tr;q=0.1', 'en'],
    ['çerez en, başlık tr → çerez kazanır', 'en', 'tr-TR,tr;q=0.9', 'en'],
    ['çerez tr, başlık en → çerez kazanır', 'tr', 'en-US,en;q=0.9', 'tr'],
    ['geçersiz çerez (de) yok sayılır, başlık kazanır', 'de', 'en-US', 'en'],
    ['büyük harf çerez (EN) geçersiz', 'EN', 'tr', 'tr'],
    ['boş çerez yok sayılır', '', 'en', 'en'],
  ]
  it.each(tablo)('%s', (_ad, cerez, acceptLanguage, beklenen) => {
    expect(dilSec({ cerez, acceptLanguage })).toBe(beklenen)
  })

  it('tercihEdilenDil desteklenen dil bulamazsa null döner (varsayılanı çağıran koyar)', () => {
    expect(tercihEdilenDil('fr,de')).toBeNull()
    expect(tercihEdilenDil(undefined)).toBeNull()
  })
})

describe('INV-YENI-SITE-DIL-1 · yol normalizasyonu', () => {
  it('sondaki eğik çizgiler kırpılır, kök kalır', () => {
    expect(yoluNormallestir('/')).toBe('/')
    expect(yoluNormallestir('')).toBe('/')
    expect(yoluNormallestir('///')).toBe('/')
    expect(yoluNormallestir('/tr/')).toBe('/tr')
    expect(yoluNormallestir('/a/b//')).toBe('/a/b')
    expect(yoluNormallestir('/a/b')).toBe('/a/b')
  })

  it('uzun eğik çizgi dizisi doğrusal sürede kırpılır (düzenli ifade yok)', () => {
    expect(yoluNormallestir(`/a${'/'.repeat(500_000)}`)).toBe('/a')
  })
})

describe('INV-YENI-SITE-DIL-1 · A9 karar tablosu', () => {
  const dilsiz = { cerez: null, acceptLanguage: null }
  type Beklenen =
    | 'gec'
    | { tur: 'eski-adres' | 'dil-oneki' | 'egik-cizgi'; durum: 307 | 308; hedefYol: string }
  const tablo: Array<[string, string, { cerez?: string | null; acceptLanguage?: string | null }, Beklenen]> = [
    // dil önekli yollar dokunulmadan geçer
    ['önekli kök /tr', '/tr', dilsiz, 'gec'],
    ['önekli kök /en', '/en', dilsiz, 'gec'],
    ['önekli derin yol', '/en/urunler/x/y', dilsiz, 'gec'],
    // sondaki "/" (skipTrailingSlashRedirect açık): dil önekli yol tek 308 ile kırpılır, kopya 200 kalmaz
    ['önekli kök sondaki / ile → tek 308 /tr', '/tr/', dilsiz, { tur: 'egik-cizgi', durum: 308, hedefYol: '/tr' }],
    ['önekli kök /en/ → 308 /en', '/en/', dilsiz, { tur: 'egik-cizgi', durum: 308, hedefYol: '/en' }],
    ['önekli derin yol sondaki / ile → 308', '/tr/x/', dilsiz, { tur: 'egik-cizgi', durum: 308, hedefYol: '/tr/x' }],
    ['birden çok sondaki / tek adımda kırpılır', '/tr/x//', dilsiz, { tur: 'egik-cizgi', durum: 308, hedefYol: '/tr/x' }],
    ['sondaki / 308\'i dil tespitine bağlı DEĞİL', '/en/x/', { acceptLanguage: 'tr' }, { tur: 'egik-cizgi', durum: 308, hedefYol: '/en/x' }],
    ['/api/health/ muaf: kırpılmaz', '/api/health/', dilsiz, 'gec'],
    ['/_next/static/x/ muaf: kırpılmaz', '/_next/static/x/', dilsiz, 'gec'],
    ['önekli yol, başlık başka dil: dil DEĞİŞTİRİLMEZ', '/tr/x', { acceptLanguage: 'en' }, 'gec'],
    // dil öneksiz: A10 + 307
    ['kök, başlık yok → /tr', '/', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr' }],
    ['kök, başlık en → /en', '/', { acceptLanguage: 'en-US,en;q=0.9' }, { tur: 'dil-oneki', durum: 307, hedefYol: '/en' }],
    ['derin yol, çerez en → /en/...', '/urunler/x', { cerez: 'en' }, { tur: 'dil-oneki', durum: 307, hedefYol: '/en/urunler/x' }],
    ['sondaki / normalize edilir', '/urunler/x/', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/urunler/x' }],
    ['/contact/ tek 307 /tr/contact (ikinci sıçrama yok)', '/contact/', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/contact' }],
    ['kök yol /: cetvel harfi 307 (REC-127 farkı OPS\'ta)', '/', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr' }],
    ['yalnız eğik çizgiler kök sayılır', '///', { cerez: 'en' }, { tur: 'dil-oneki', durum: 307, hedefYol: '/en' }],
    ['kodlu Türkçe karakter aynen taşınır', '/urunler/fan-%C3%A7ift', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/urunler/fan-%C3%A7ift' }],
    // önek benzeri ama önek DEĞİL: tam parça eşitliği
    ['/entry en öneki değildir', '/entry', { cerez: 'en' }, { tur: 'dil-oneki', durum: 307, hedefYol: '/en/entry' }],
    ['/trx tr öneki değildir', '/trx', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/trx' }],
    // bilinmeyen / bozuk önek: dil öneksiz sayılır, rota düzeyi 404 verir
    ['bilinmeyen önek /de/x dil öneksizdir', '/de/x', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/de/x' }],
    ['büyük harf /TR/x önek değildir', '/TR/x', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/TR/x' }],
    ['/tr-TR/x önek değildir', '/tr-TR/x', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/tr-TR/x' }],
    ['çift eğik çizgi başlangıcı site içinde kalır', '//evil.com/x', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr//evil.com/x' }],
    // dilden bağımsız yollar (matcher dışı; ikinci kat savunma)
    ['/api/health geçer', '/api/health', dilsiz, 'gec'],
    ['/api geçer', '/api', dilsiz, 'gec'],
    ['/_next/static/x.js geçer', '/_next/static/x.js', dilsiz, 'gec'],
    ['/apiary api değildir', '/apiary', dilsiz, { tur: 'dil-oneki', durum: 307, hedefYol: '/tr/apiary' }],
  ]
  it.each(tablo)('%s', (_ad, yol, girdi, beklenen) => {
    const karar = dilOnekiKarari({ yol, ...girdi, harita })
    if (beklenen === 'gec') expect(karar).toEqual({ tur: 'gec' })
    else expect(karar).toMatchObject(beklenen)
  })

  it('TEK SIÇRAMA: dilsiz eski adres önce haritaya bakar, dil öneki araya girmez', () => {
    // Ters sıra (önce dil): /about → 307 /en/about → ikinci sıçrama. Doğrusu: tek 308, hedef haritanın kendisi.
    for (const girdi of [{}, { cerez: 'en' }, { acceptLanguage: 'en-US,en;q=0.9' }]) {
      expect(dilOnekiKarari({ yol: '/about', ...girdi, harita })).toEqual({
        tur: 'eski-adres',
        durum: 308,
        hedefYol: '/tr/hakkimizda',
      })
    }
  })

  it('TEK SIÇRAMA: dilli eski adres de haritadan tek 308 alır (önek var diye geçmez)', () => {
    expect(dilOnekiKarari({ yol: '/tr/products/eski-aile', harita })).toEqual({
      tur: 'eski-adres',
      durum: 308,
      hedefYol: '/tr/urunler/yeni-aile',
    })
    expect(dilOnekiKarari({ yol: '/en/products/eski-aile', harita })).toMatchObject({ tur: 'eski-adres', hedefYol: '/en/products/yeni-aile' })
  })

  it('sondaki / eski adres aramasından ÖNCE normalize edilir', () => {
    expect(dilOnekiKarari({ yol: '/about/', harita })).toMatchObject({ tur: 'eski-adres', hedefYol: '/tr/hakkimizda' })
    expect(dilOnekiKarari({ yol: '/tr/products/eski-aile//', harita })).toMatchObject({ tur: 'eski-adres' })
  })

  it('haritada olmayan yol eski adres sayılmaz', () => {
    expect(dilOnekiKarari({ yol: '/about-us', harita })).toMatchObject({ tur: 'dil-oneki', hedefYol: '/tr/about-us' })
  })

  it('harita verilmezse iskeletteki boş harita kullanılır: eski adres kolu hiç çalışmaz', () => {
    expect(dilOnekiKarari({ yol: '/about' })).toMatchObject({ tur: 'dil-oneki', durum: 307 })
  })

  it('GÜVENLİK: bozuk harita hedefi yönlendirme üretmez (açık yönlendirme, döngü, sorgu)', () => {
    const bozuk = new Map([
      ['/a', '//evil.com/x'],
      ['/b', 'https://evil.com/x'],
      ['/c', 'evil'],
      ['/d', '/tr/x?y=1'],
      ['/e', '/tr/x#y'],
      ['/f', '/tr\\evil'],
      ['/g', '/g'],
      ['/h', ''],
      ['/i', '/tr/ x'],
    ])
    for (const yol of bozuk.keys()) {
      const karar = dilOnekiKarari({ yol, harita: bozuk })
      expect(karar.tur, yol).toBe('dil-oneki')
    }
  })

  it('ÖZELLİK: hiçbir yol iki sıçrama harcamaz (hedef yeniden işlenince geçer)', () => {
    const yollar = ['/', '/about', '/about/', '/tr/about', '/tr/about/', '/en/about', '/urunler/x', '/urunler/x/', '/contact/', '/tr/', '/en/x/', '/tr/x//', '/de/x', '/TR/x', '/tr/products/eski-aile', '/tr/products/eski-aile/', '/en/products/eski-aile', '/entry', '//a']
    const girdiler = [{}, { cerez: 'en' }, { acceptLanguage: 'en' }, { acceptLanguage: 'tr-TR,tr;q=0.9' }]
    for (const yol of yollar) {
      for (const girdi of girdiler) {
        const karar = dilOnekiKarari({ yol, ...girdi, harita })
        if (karar.tur === 'gec') continue
        expect(dilOnekiKarari({ yol: karar.hedefYol, ...girdi, harita }), `${yol} → ${karar.hedefYol}`).toEqual({ tur: 'gec' })
      }
    }
  })
})

function istek(yol: string, basliklar: Record<string, string> = {}): NextRequest {
  return new NextRequest(`http://localhost${yol}`, { headers: basliklar })
}

async function proxyYukle(eskiHarita: ReadonlyMap<string, string>) {
  vi.resetModules()
  vi.doMock('./yonlendirme', async (orijinal) => ({
    ...(await orijinal<typeof import('./yonlendirme')>()),
    ESKI_ADRES_HARITASI: eskiHarita,
  }))
  return (await import('../proxy')).proxy
}

describe('INV-YENI-SITE-DIL-1 · proxy yanıtı', () => {
  afterEach(() => {
    vi.doUnmock('./yonlendirme')
    vi.resetModules()
  })

  it('dil önekli yol dokunulmadan geçer (yönlendirme yok)', async () => {
    const proxy = await proxyYukle(harita)
    for (const yol of ['/tr', '/en/x', '/tr/urunler/x?a=1']) {
      const yanit = proxy(istek(yol))
      expect(yanit.status, yol).toBe(200)
      expect(yanit.headers.get('location'), yol).toBeNull()
      expect(yanit.headers.get('x-middleware-next'), yol).toBe('1')
    }
  })

  it('dil öneksiz: 307, tespit edilen dil, A11 başlığı ve Vary', async () => {
    const proxy = await proxyYukle(new Map())
    const yanit = proxy(istek('/', { 'accept-language': 'en-US,en;q=0.9' }))
    expect(yanit.status).toBe(307)
    expect(yanit.headers.get('location')).toBe('http://localhost/en')
    expect(yanit.headers.get('cache-control')).toBe('max-age=0, must-revalidate')
    expect(yanit.headers.get('vary')).toBe('Accept-Language, Cookie')
  })

  it('çerez Accept-Language\'i yener; varsayılan tr', async () => {
    const proxy = await proxyYukle(new Map())
    expect(proxy(istek('/x', { cookie: 'NEXT_LOCALE=en', 'accept-language': 'tr-TR,tr;q=0.9' })).headers.get('location')).toBe('http://localhost/en/x')
    expect(proxy(istek('/x')).headers.get('location')).toBe('http://localhost/tr/x')
    expect(proxy(istek('/x', { cookie: 'NEXT_LOCALE=de', 'accept-language': 'en' })).headers.get('location')).toBe('http://localhost/en/x')
  })

  it('dil öneksiz yönlendirmede sorgu dizesi aynen taşınır', async () => {
    const proxy = await proxyYukle(new Map())
    const yanit = proxy(istek('/contact/?dept=satis&x=1'))
    expect(yanit.status).toBe(307)
    expect(yanit.headers.get('location')).toBe('http://localhost/tr/contact?dept=satis&x=1')
  })

  it('kodlu Türkçe karakter çift kodlanmaz', async () => {
    const proxy = await proxyYukle(new Map())
    const yanit = proxy(istek('/urunler/fan-%C3%A7ift'))
    expect(yanit.headers.get('location')).toBe('http://localhost/tr/urunler/fan-%C3%A7ift')
  })

  it('eski adres: tek 308, sorgusuz hedef, A11 başlığı, dilden bağımsız (Vary yok)', async () => {
    const proxy = await proxyYukle(harita)
    const dilBasliklari: Array<Record<string, string>> = [{}, { cookie: 'NEXT_LOCALE=en', 'accept-language': 'en-US' }]
    for (const basliklar of dilBasliklari) {
      const yanit = proxy(istek('/about?utm_source=x', basliklar))
      expect(yanit.status).toBe(308)
      expect(yanit.headers.get('location')).toBe('http://localhost/tr/hakkimizda')
      expect(yanit.headers.get('cache-control')).toBe('max-age=0, must-revalidate')
      expect(yanit.headers.get('vary')).toBeNull()
    }
  })

  it('TEK SIÇRAMA uçtan uca: yanıtın Location\'ı yeniden işlenince yönlendirme çıkmaz', async () => {
    const proxy = await proxyYukle(harita)
    const yollar = ['/', '/about', '/about/', '/tr/about', '/tr/about/', '/en/about', '/urunler/x', '/urunler/x/', '/contact/', '/tr/', '/en/x/', '/de/x', '/tr/products/eski-aile', '/en/products/eski-aile']
    for (const yol of yollar) {
      const ilk = proxy(istek(yol, { 'accept-language': 'en-US,en;q=0.9' }))
      const konum = ilk.headers.get('location')
      expect(konum, yol).not.toBeNull()
      const hedef = new URL(konum as string)
      const ikinci = proxy(istek(`${hedef.pathname}${hedef.search}`, { 'accept-language': 'en-US,en;q=0.9' }))
      expect(ikinci.headers.get('location'), `${yol} → ${konum}`).toBeNull()
      expect(ikinci.status, `${yol} → ${konum}`).toBe(200)
    }
  })

  it('SONDAKİ EĞİK ÇİZGİ: her yol tek sıçramayla normalleşir (Next\'in kendi 308\'i kapalı)', async () => {
    const proxy = await proxyYukle(harita)
    const tablo: Array<[string, number | null, string | null]> = [
      // [istek, durum, Location]; `null` = yönlendirme yok (200)
      ['/', 307, 'http://localhost/tr'],
      ['/tr', null, null],
      ['/contact/', 307, 'http://localhost/tr/contact'],
      ['/contact/?dept=satis', 307, 'http://localhost/tr/contact?dept=satis'],
      ['/tr/x/', 308, 'http://localhost/tr/x'],
      ['/tr/x/?a=1', 308, 'http://localhost/tr/x?a=1'],
      ['/tr/', 308, 'http://localhost/tr'],
      ['/about/', 308, 'http://localhost/tr/hakkimizda'],
      ['/api/health/', null, null],
    ]
    for (const [yol, durum, konum] of tablo) {
      const yanit = proxy(istek(yol))
      expect(yanit.headers.get('location'), yol).toBe(konum)
      expect(yanit.status, yol).toBe(durum ?? 200)
      if (durum === 308) {
        expect(yanit.headers.get('cache-control'), yol).toBe('max-age=0, must-revalidate')
        expect(yanit.headers.get('vary'), yol).toBeNull()
      }
    }
  })

  it('next.config skipTrailingSlashRedirect açık: proxy\'nin sondaki / kuralı Next\'in 308\'iyle çakışmaz', async () => {
    // Bayrak kapanırsa `/contact/` Next'ten 308, sonra proxy'den 307 alır: A9 bütçesi aşılır.
    const { default: yapilandirma } = await import('../next.config')
    expect(yapilandirma.skipTrailingSlashRedirect).toBe(true)
  })

  it('/api ve /_next yolları proxy doğrudan çağrılsa da yönlendirilmez (sağlık ucu)', async () => {
    const proxy = await proxyYukle(new Map())
    for (const yol of ['/api/health', '/_next/static/chunks/a.js']) {
      const yanit = proxy(istek(yol, { 'accept-language': 'en' }))
      expect(yanit.status, yol).toBe(200)
      expect(yanit.headers.get('location'), yol).toBeNull()
    }
  })
})

describe('INV-YENI-SITE-DIL-1 · matcher', () => {
  async function eslesir(yol: string): Promise<boolean> {
    const { config } = await import('../proxy')
    expect(config.matcher).toHaveLength(1)
    // Next matcher'ı `/(...)` biçiminde yol deseni olarak derler; kaynak, tüm yola uygulanan düzenli ifadedir.
    return new RegExp(`^${config.matcher[0]}$`).test(yol)
  }

  const girer = ['/', '/tr', '/en/x', '/urunler/x', '/about', '/apiary', '/apis/x', '/_nextx', '/sitemapx', '/robots', '/de/x', '/tr/urunler/fan-%C3%A7ift']
  const girmez = [
    '/api',
    '/api/health',
    '/api/webhook/supabase',
    '/_next/static/chunks/main.js',
    '/_next/image',
    '/favicon.ico',
    '/robots.txt',
    '/sitemap.xml',
    '/sitemap/0.xml',
    '/llms.txt',
    '/0123456789abcdef0123456789abcdef.txt',
    '/yandex_0123456789abcdef.html',
    '/images/a.png',
    '/fonts/a.woff2',
    '/models/a.glb',
    '/tr/urunler/a.webp',
    '/manifest.webmanifest',
  ]

  it.each(girer)('%s proxy\'ye girer', async (yol) => {
    expect(await eslesir(yol)).toBe(true)
  })

  it.each(girmez)('%s proxy\'ye GİRMEZ', async (yol) => {
    expect(await eslesir(yol)).toBe(false)
  })
})
