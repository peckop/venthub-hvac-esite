// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dilOnekiKarari, dilSec, tercihEdilenDil, yoluNormallestir } from './dil-oneki'
import { GONE_GOVDESI } from './yonlendirme'

/**
 * INV-YENI-SITE-DIL-1 (ALT-261 Dalga 0 parça C): dil öneki kararı ve proxy yanıtı.
 * Kurallar docs/standards/adres-semasi-standard.md: A9 (tek sıçrama), A10 (dil tespiti), A11 (308 önbelleği).
 * 1. A10: çerez, sonra Accept-Language (q sırası), sonra tr; `en` harflerini içeren başka dil İngilizce sayılmaz.
 * 2. A9: önce eski adres haritası (308), sonra dil öneki (307); hiçbir yol iki sıçrama harcamaz.
 * 3. Matcher: `/api/*` (sağlık ucu), `/_next/*`, statik dosya, robots, sitemap proxy'ye girmez.
 * 4. Güvenlik: harita hedefi açık yönlendirme ya da döngü üretemez.
 * 5. 410 (parça E): kalkmış adres (GONE kümesi) hedefsiz 410 alır; gövde kısa, noindex, A11 önbellek başlığı; haritalı yol
 *    308, kalkmış yol 410, diğer yol geçer; sondaki `/` ek sıçrama harcamaz.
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
    ['önekli yol, başlık başka dil: dil DEĞİŞTİRİLMEZ', '/tr/iletisim', { acceptLanguage: 'en' }, 'gec'],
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
        if (!('hedefYol' in karar)) continue
        // İkinci sıçrama yok: geçer ya da (tabloda olmayan katalog adresi, ALT-375) 404 olur; ikisi de sıçrama değil.
        expect(['gec', 'tabloda-yok'], `${yol} → ${karar.hedefYol}`).toContain(dilOnekiKarari({ yol: karar.hedefYol, ...girdi, harita }).tur)
      }
    }
  })
})

describe('INV-YENI-SITE-DIL-1 · 410 kararı (kalkmış adres)', () => {
  const gone = new Set(['/tr/category/kalkmis-bir-sey', '/en/category/gone-thing', '/tr/about'])

  it('GONE adresi hedefsiz 410 olur; yol dil önekli ve normalleştirilmiş olmalı', () => {
    expect(dilOnekiKarari({ yol: '/tr/category/kalkmis-bir-sey', harita, gone })).toEqual({ tur: 'gone', durum: 410 })
    expect(dilOnekiKarari({ yol: '/en/category/gone-thing', harita, gone })).toEqual({ tur: 'gone', durum: 410 })
  })

  it('sondaki / ek sıçrama harcamaz: normalize edilip doğrudan 410 (önce 308 yok)', () => {
    expect(dilOnekiKarari({ yol: '/tr/category/kalkmis-bir-sey/', harita, gone })).toEqual({ tur: 'gone', durum: 410 })
    expect(dilOnekiKarari({ yol: '/tr/category/kalkmis-bir-sey//', harita, gone })).toEqual({ tur: 'gone', durum: 410 })
  })

  it('dil öneksiz GONE adresi önce dil önekini alır (307); dilli yolda 410 olur', () => {
    const birinci = dilOnekiKarari({ yol: '/category/kalkmis-bir-sey', harita, gone })
    expect(birinci).toEqual({ tur: 'dil-oneki', durum: 307, hedefYol: '/tr/category/kalkmis-bir-sey', dil: 'tr' })
    expect(dilOnekiKarari({ yol: '/tr/category/kalkmis-bir-sey', harita, gone })).toEqual({ tur: 'gone', durum: 410 })
  })

  it('SIRA: harita önce bakılır (kapı kesişimi yasaklar; sıra ikinci savunma): ikisinde de olan yol 308 alır', () => {
    expect(dilOnekiKarari({ yol: '/tr/about', harita, gone })).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: '/tr/hakkimizda' })
  })

  it('GONE yalnız tam yol eşleşmesi: önek, alt yol ve büyük harf 410 almaz', () => {
    expect(dilOnekiKarari({ yol: '/tr/category', harita, gone }).tur).not.toBe('gone') // 410 değil; ilk parça tabloda yok → proxy 404 (ALT-375)
    for (const yol of ['/tr/category/kalkmis-bir-sey/alt', '/tr/category/kalkmis-bir', '/tr/category/Kalkmis-Bir-Sey']) {
      // 410 değil: kök parça ('category') tabloda yoksa iki parçalı yol proxy 404 olur (kayıt oluşmaz), aksi hâlde geçer.
      expect(['gec', 'tabloda-yok'], yol).toContain(dilOnekiKarari({ yol, harita, gone }).tur)
    }
  })

  it('dilden bağımsız yollar (api, _next) GONE kümesinde olsa da dokunulmaz', () => {
    const tuhaf = new Set(['/api/health', '/_next/static/x.js'])
    expect(dilOnekiKarari({ yol: '/api/health', harita, gone: tuhaf })).toEqual({ tur: 'gec' })
    expect(dilOnekiKarari({ yol: '/_next/static/x.js', harita, gone: tuhaf })).toEqual({ tur: 'gec' })
  })

  it('gone verilmezse gerçek (üretilmiş) küme kullanılır; boş küme hiçbir yolu 410 yapmaz', () => {
    expect(dilOnekiKarari({ yol: '/tr/category/kalkmis-bir-sey', harita }).tur).not.toBe('gone')
    expect(dilOnekiKarari({ yol: '/tr/category/kalkmis-bir-sey', harita, gone: new Set() }).tur).not.toBe('gone')
  })
})

function istek(yol: string, basliklar: Record<string, string> = {}): NextRequest {
  return new NextRequest(`http://localhost${yol}`, { headers: basliklar })
}

/** `gone` verilmezse boş küme: mevcut testler üretilmiş GONE verisinden bağımsız kalır. */
async function proxyYukle(eskiHarita: ReadonlyMap<string, string>, gone: ReadonlySet<string> = new Set()) {
  vi.resetModules()
  vi.doMock('./yonlendirme', async (orijinal) => ({
    ...(await orijinal<typeof import('./yonlendirme')>()),
    ESKI_ADRES_HARITASI: eskiHarita,
    GONE_ADRESLERI: gone,
  }))
  // Dil kararı yanıtı: eşzamanlı çekirdek (`proxy` oturum yenilemeyle asenkron oldu, ALT-371; yenileme `proxy.test.ts`'te).
  return (await import('./proxy-dil')).dilYaniti
}

describe('INV-YENI-SITE-DIL-1 · proxy yanıtı', () => {
  afterEach(() => {
    vi.doUnmock('./yonlendirme')
    vi.resetModules()
  })

  it('dil önekli yol dokunulmadan geçer (yönlendirme yok)', async () => {
    const proxy = await proxyYukle(harita)
    for (const yol of ['/tr', '/en/x', '/tr/iletisim?a=1']) {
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
      // Tabloda olmayan katalog adresi (ör. /tr/urunler/x) ikinci istekte 404 olur (ALT-375): sıçrama değil.
      expect([200, 404], `${yol} → ${konum}`).toContain(ikinci.status)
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

  describe('410 (kalkmış adres)', () => {
    const gone = new Set(['/tr/category/kalkmis-bir-sey', '/en/category/gone-thing', '/tr/about'])

    it('GONE yolu 410: kısa iki dilli düz metin, noindex, A11 önbellek başlığı, Location ve Vary yok', async () => {
      const proxy = await proxyYukle(harita, gone)
      for (const yol of ['/tr/category/kalkmis-bir-sey', '/en/category/gone-thing', '/tr/category/kalkmis-bir-sey?utm_source=x']) {
        const yanit = proxy(istek(yol))
        expect(yanit.status, yol).toBe(410)
        expect(yanit.headers.get('location'), yol).toBeNull()
        expect(yanit.headers.get('x-robots-tag'), yol).toBe('noindex')
        expect(yanit.headers.get('cache-control'), yol).toBe('max-age=0, must-revalidate')
        expect(yanit.headers.get('content-type'), yol).toBe('text/plain; charset=utf-8')
        expect(yanit.headers.get('vary'), yol).toBeNull()
        expect(yanit.headers.get('x-middleware-next'), yol).toBeNull()
        // Gövde SABİT metindir: yol ve sorgu yanıta yansımaz (kullanıcı girdisini basmak enjeksiyon yüzeyi açardı).
        const govde = await yanit.text()
        const adres = new URL(yol, 'http://localhost')
        expect(govde, yol).toBe(GONE_GOVDESI)
        expect(govde.length, yol).toBeLessThan(200)
        expect(govde, yol).toContain('410')
        expect(govde, yol).not.toContain(adres.pathname)
        expect(govde, yol).not.toContain('utm_source')
      }
    })

    it('üçü bir arada: haritalı yol 308, GONE yolu 410, diğer yol geçer', async () => {
      const proxy = await proxyYukle(harita, gone)
      const eski = proxy(istek('/tr/products/eski-aile'))
      expect(eski.status).toBe(308)
      expect(eski.headers.get('location')).toBe('http://localhost/tr/urunler/yeni-aile')
      expect(proxy(istek('/tr/category/kalkmis-bir-sey')).status).toBe(410)
      const gecen = proxy(istek('/tr/iletisim'))
      expect(gecen.status).toBe(200)
      expect(gecen.headers.get('x-middleware-next')).toBe('1')
      expect(gecen.headers.get('location')).toBeNull()
    })

    it('harita ve GONE aynı yolu içerirse harita kazanır (kapı kesişimi yasaklar; bu ikinci savunma)', async () => {
      const proxy = await proxyYukle(harita, gone)
      const yanit = proxy(istek('/tr/about'))
      expect(yanit.status).toBe(308)
      expect(yanit.headers.get('location')).toBe('http://localhost/tr/hakkimizda')
    })

    it('sondaki / ek sıçrama harcamaz (doğrudan 410); dil öneksiz GONE adresi 307 sonra 410', async () => {
      const proxy = await proxyYukle(harita, gone)
      const egik = proxy(istek('/tr/category/kalkmis-bir-sey/'))
      expect(egik.status).toBe(410)
      expect(egik.headers.get('location')).toBeNull()
      const dilsiz = proxy(istek('/category/kalkmis-bir-sey'))
      expect(dilsiz.status).toBe(307)
      expect(dilsiz.headers.get('location')).toBe('http://localhost/tr/category/kalkmis-bir-sey')
      expect(proxy(istek('/tr/category/kalkmis-bir-sey')).status).toBe(410)
    })

    it('boş GONE kümesinde hiçbir yol 410 almaz', async () => {
      const proxy = await proxyYukle(harita)
      for (const yol of ['/tr/category/kalkmis-bir-sey', '/tr', '/en/x']) expect(proxy(istek(yol)).status, yol).toBe(200)
    })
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

describe('INV-YENI-SITE-AUTH-CALLBACK-1 · muafiyet yalnız iki tam yol', () => {
  it('/auth/callback ve /auth/signout geçer; başka dilsiz auth yolu dil önekine gider (307)', async () => {
    const proxy = await proxyYukle(harita)
    for (const yol of ['/auth/callback', '/auth/signout']) {
      expect(proxy(istek(yol)).headers.get('location'), yol).toBeNull()
    }
    const y = proxy(istek('/auth/login'))
    expect(y.status).toBe(307)
    expect(y.headers.get('location')).toBe('http://localhost/tr/auth/login')
  })
})

describe('INV-YENI-SITE-DIL-1 · matcher', () => {
  async function eslesir(yol: string): Promise<boolean> {
    const { config } = await import('../proxy')
    expect(config.matcher).toHaveLength(1)
    // Next matcher'ı `/(...)` biçiminde yol deseni olarak derler; kaynak, tüm yola uygulanan düzenli ifadedir.
    return new RegExp(`^${config.matcher[0]}$`).test(yol)
  }

  const girer = ['/', '/tr', '/en/x', '/urunler/x', '/about', '/apiary', '/apis/x', '/_nextx', '/sitemapx', '/robots', '/de/x', '/tr/urunler/fan-%C3%A7ift',
    // yalnız `callback` ve `signout` muaf: başka dilsiz auth yolu ve dilli auth yolları matcher'a girer
    '/auth', '/auth/login', '/auth/callbackx', '/auth/callback/x', '/auth/signoutx', '/tr/auth/callback', '/en/auth/signout']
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
    // INV-YENI-SITE-AUTH-CALLBACK-1 (ALT-371): dilsiz auth kök rotaları dil önekine yönlendirilmez
    '/auth/callback',
    '/auth/callback/',
    '/auth/signout',
    '/auth/signout/',
  ]

  it.each(girer)('%s proxy\'ye girer', async (yol) => {
    expect(await eslesir(yol)).toBe(true)
  })

  it.each(girmez)('%s proxy\'ye GİRMEZ', async (yol) => {
    expect(await eslesir(yol)).toBe(false)
  })
})
