// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { dilCoz, dilParams, mobilVaryantParcasiMi, varyantParcasi } from '@/lib/dil'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { MOBIL_ISARET_BASLIGI, mobilIstekMi, telefonVaryantKurallari, varyantAcikMi, varyantKapsamindaMi, varyantKapsami } from '@/lib/mobil-istek'
import { ROTA_TABLOSU } from '@/lib/rota/tablo'
import type { YenilemeSonucu } from '@/lib/yetki/oturum-yenile'

/**
 * Telefon varyantı (ALT-375): tanıma, kapsam, dil parçası çözümü, dışarıdan `/trm` 404, proxy yeniden yazımı ve Vary.
 * Kabul: telefonda ilk çizim telefon düzeni; `/trm` `/enm` hiçbir yerde görünmez; bot ve tablet masaüstü; tek bayrakla kapanır.
 */
const yenile = vi.hoisted(() => ({ sonuc: { tur: 'gerekmedi', yazilacaklar: [] } as YenilemeSonucu }))
vi.mock('@/lib/yetki/oturum-yenile', () => ({ oturumuYenile: vi.fn(async () => yenile.sonuc) }))

import { proxy } from '../proxy'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 14; SM-X900) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/604.1'
const MASAUSTU = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
const GOOGLEBOT_MOBIL =
  'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

const bas = (o: Record<string, string>) => new Headers(o)
const istek = (yol: string, basliklar: Record<string, string> = {}) => new NextRequest(`https://ornek.test${yol}`, { headers: basliklar })

afterEach(() => {
  vi.unstubAllEnvs()
  yenile.sonuc = { tur: 'gerekmedi', yazilacaklar: [] }
})

describe('mobilIstekMi', () => {
  it('telefon UA ve ipucu → true', () => {
    expect(mobilIstekMi(bas({ 'user-agent': IPHONE }))).toBe(true)
    expect(mobilIstekMi(bas({ 'user-agent': ANDROID }))).toBe(true)
    expect(mobilIstekMi(bas({ 'user-agent': MASAUSTU, 'sec-ch-ua-mobile': '?1' }))).toBe(true)
  })
  it('masaüstü, tablet, ipucu ?0 → false; ipucu UA\'dan önce gelir', () => {
    expect(mobilIstekMi(bas({ 'user-agent': MASAUSTU }))).toBe(false)
    expect(mobilIstekMi(bas({ 'user-agent': IPAD }))).toBe(false)
    expect(mobilIstekMi(bas({ 'user-agent': ANDROID_TABLET }))).toBe(false)
    expect(mobilIstekMi(bas({ 'user-agent': IPHONE, 'sec-ch-ua-mobile': '?0' }))).toBe(false)
    expect(mobilIstekMi(bas({}))).toBe(false)
  })
  it('hız ölçüm araçları (Lighthouse, PageSpeed) bot sayılmaz: telefon UA\'sıyla telefon varyantını ölçer', () => {
    const lh = 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36 Chrome-Lighthouse'
    expect(mobilIstekMi(bas({ 'user-agent': lh }))).toBe(true)
  })
  it('bot (Googlebot mobil dahil) HER ZAMAN masaüstü', () => {
    expect(mobilIstekMi(bas({ 'user-agent': GOOGLEBOT_MOBIL }))).toBe(false)
    expect(mobilIstekMi(bas({ 'user-agent': GOOGLEBOT_MOBIL, 'sec-ch-ua-mobile': '?1' }))).toBe(false)
    expect(mobilIstekMi(bas({ 'user-agent': 'Mozilla/5.0 (compatible; bingbot/2.0)', 'sec-ch-ua-mobile': '?1' }))).toBe(false)
  })
})

describe('kapsam ve kapatma bayrağı', () => {
  it('ana sayfa, ürünler ve markalar ağacı, arama ve hesap kapsamda; adres dile göre (EN slug)', () => {
    for (const yol of [
      '/tr', '/en',
      '/tr/urunler', '/en/products',
      '/tr/urunler/hava-perdeleri', '/en/products/air-curtains',
      '/tr/urunler/vortice-vort-quadro-p-12345', '/en/products/x/y',
      '/tr/markalar', '/en/brands', '/tr/markalar/vortice', '/en/brands/vortice',
      '/tr/arama', '/en/search', '/tr/hesap', '/en/account',
      '/tr/hesapla', '/en/calculate', '/tr/karsilastir', '/en/compare', '/tr/hesapla/oda-icin-fan', '/en/calculate/air-curtain', '/tr/uygulama-alanlari', '/en/applications', '/tr/uygulama-alanlari/konut-havalandirmasi', '/en/applications/x',
    ]) {
      expect(varyantKapsamindaMi(yol), yol).toBe(true)
    }
  })
  it('kapsam dışı yol varyanta girmez: yasal, teklif, auth, panel, uygulama alanları, bilgi merkezi, öteki sabit sayfalar', () => {
    for (const yol of [
      '/tr/yasal/kvkk', '/en/legal/privacy-notice', '/tr/teklif/ABC', '/en/quote/ABC', '/tr/teklif-iste', '/tr/auth/login', '/en/auth/login',
      '/tr/panel', '/tr/bilgi-merkezi', '/en/knowledge-hub/x',
      '/tr/iletisim', '/tr/sepet', '/tr/odeme/sonuc', '/tr/site-haritasi', '/tr/destek', '/tr/belgeler', '/tr/hakkimizda',
    ]) {
      expect(varyantKapsamindaMi(yol), yol).toBe(false)
    }
  })
  it('yanlış dilin bölüm adı, iç klasör adı, varyant parçası ve benzer önek kapsamda değil', () => {
    for (const yol of [
      '/tr/products', '/en/urunler', '/tr/brands', '/en/markalar', // bölüm adı başka dilin
      '/en/hesap', '/en/arama', '/tr/account', '/tr/search', // sabit sayfa: iç klasör adı ya da başka dilin adresi
      '/trm', '/enm', '/trm/urunler', '/enm/products', // varyant parçası dışarıdan
      '/tr/urunlerx', '/tr/urunler-eski', '/tr/aramax', '/tr/hesap/x', '/tr/arama/x', '/en/search/x', // önek benzerliği, sabit sayfanın alt yolu yok
      '/', '/fr/urunler', '/TR/urunler',
    ]) {
      expect(varyantKapsamindaMi(yol), yol).toBe(false)
    }
  })
  it('kapsam kayıtları rota tablosundan: sabit kayıt tabloda yoksa ya da şablonluysa fırlatır (sessiz kapsam kaybı yok)', () => {
    const arama = ROTA_TABLOSU.find((k) => k.tur === 'sabit' && k.kimlik === 'arama')
    expect(arama).toBeDefined()
    expect(() => varyantKapsami(ROTA_TABLOSU.filter((k) => k !== arama))).toThrow(/tablosunda yok/)
    const sablonlu = ROTA_TABLOSU.map((k) => (k === arama && arama ? { ...arama, adres: { tr: '/tr/arama/{q}', en: '/en/search' } } : k))
    expect(() => varyantKapsami(sablonlu)).toThrow(/şablonlu/)
  })
  it('varyantAcikMi: varsayılan açık; 0/kapali/false kapatır', () => {
    expect(varyantAcikMi(undefined)).toBe(true)
    expect(varyantAcikMi('1')).toBe(true)
    for (const k of ['0', 'kapali', 'KAPALI', 'false', ' 0 ']) expect(varyantAcikMi(k)).toBe(false)
  })
})

describe('dilCoz / dilParams / varyantParcasi', () => {
  it('çözer', () => {
    expect(dilCoz('tr')).toEqual({ dil: 'tr', mobil: false })
    expect(dilCoz('enm')).toEqual({ dil: 'en', mobil: true })
    expect(dilCoz('trm')).toEqual({ dil: 'tr', mobil: true })
    for (const x of ['', 'm', 'fr', 'frm', 'trmm', 'TR']) expect(dilCoz(x)).toBeNull()
  })
  it('mobilVaryantParcasiMi yalnız trm/enm', () => {
    expect(mobilVaryantParcasiMi('trm')).toBe(true)
    expect(mobilVaryantParcasiMi('tr')).toBe(false)
    expect(mobilVaryantParcasiMi('urunler')).toBe(false)
  })
  it('varyantParcasi gidiş dönüş', () => {
    expect(varyantParcasi('en', true)).toBe('enm')
    expect(varyantParcasi('en', false)).toBe('en')
  })
  it('dilParams lang\'ı gerçek dile çevirir, tanınmayanı olduğu gibi bırakır', async () => {
    expect(await dilParams(Promise.resolve({ lang: 'trm', slug: 'x' }))).toEqual({ lang: 'tr', slug: 'x', mobil: true })
    expect(await dilParams(Promise.resolve({ lang: 'en' }))).toEqual({ lang: 'en', mobil: false })
    expect(await dilParams(Promise.resolve({ lang: 'fr' }))).toEqual({ lang: 'fr', mobil: false })
  })
})

describe('dışarıdan /trm /enm → 404 (tek sayfanın tek adresi)', () => {
  it('dilOnekiKarari ic-kapali 404', () => {
    for (const yol of ['/trm', '/enm', '/trm/urunler', '/enm/products']) {
      const k = dilOnekiKarari({ yol, kabulDili: null, cerezDili: null, harita: new Map() } as never)
      expect(k, yol).toEqual({ tur: 'ic-kapali', durum: 404 })
    }
  })
  it('proxy: /trm istenirse 404 ve yeniden yazım yok', async () => {
    const y = await proxy(istek('/trm', { 'user-agent': IPHONE }))
    expect(y.status).toBe(404)
    expect(y.headers.get('x-middleware-rewrite')).toBeNull()
  })
})

describe('proxy telefon varyantı', () => {
  // Yazımın kendisi `next.config` kuralındadır (proxy'nin kendi rewrite'ı sunucu adresiyle uyuşmayınca DIŞ sayılıp 404 verdi, yerelde ölçüldü);
  // proxy yalnız işaret başlığını isteğe koyar (`x-middleware-request-*` aşağı akış isteğidir) ve Vary ekler.
  const ISARET = `x-middleware-request-${MOBIL_ISARET_BASLIGI}`

  it('telefon /tr → işaret başlığı isteğe konur, proxy yazım yapmaz, Vary var', async () => {
    const y = await proxy(istek('/tr', { 'user-agent': IPHONE }))
    expect(y.headers.get(ISARET)).toBe('1')
    expect(y.headers.get('x-middleware-rewrite')).toBeNull()
    expect(y.headers.get('vary')).toContain('Sec-CH-UA-Mobile')
    expect(y.headers.get('vary')).toContain('User-Agent')
  })
  it('telefon /en de işaretlenir', async () => {
    const y = await proxy(istek('/en', { 'user-agent': ANDROID }))
    expect(y.headers.get(ISARET)).toBe('1')
  })
  it('masaüstü ve bot: işaret yok ama Vary var (ara önbellek karıştırmasın)', async () => {
    for (const ua of [MASAUSTU, IPAD, GOOGLEBOT_MOBIL]) {
      const y = await proxy(istek('/tr', { 'user-agent': ua }))
      expect(y.headers.get(ISARET), ua).toBeNull()
      expect(y.headers.get('x-middleware-next'), ua).toBe('1')
      expect(y.headers.get('vary'), ua).toContain('User-Agent')
    }
  })
  it('istemci işaret başlığını taklit edemez: masaüstü UA + x-vh-mobil:1 → işaret yok', async () => {
    const y = await proxy(istek('/tr', { 'user-agent': MASAUSTU, [MOBIL_ISARET_BASLIGI]: '1' }))
    expect(y.headers.get(ISARET)).toBeNull()
  })
  it('kapsam dışı yol (yasal, teklif, auth, uygulama alanları) telefonda da işaretlenmez ve Vary taşımaz; taklit edilen işaret silinir', async () => {
    for (const yol of ['/tr/yasal/kvkk', '/en/legal/cookies', '/tr/teklif/ABC', '/en/auth/login', '/tr/bilgi-merkezi', '/en/knowledge-hub']) {
      const y = await proxy(istek(yol, { 'user-agent': IPHONE, [MOBIL_ISARET_BASLIGI]: '1' }))
      expect(y.headers.get(ISARET), yol).toBeNull()
      expect(y.headers.get('vary') ?? '', yol).not.toContain('Sec-CH-UA-Mobile')
    }
  })
  it('kapsamdaki sayfalarda (ürünler, marka, arama, hesap; iki dil) telefon işaretlenir, masaüstü işaretlenmez', async () => {
    for (const yol of ['/tr/urunler', '/en/products', '/tr/urunler/hava-perdeleri', '/en/products/air-curtains', '/tr/markalar/vortice', '/en/brands', '/tr/arama', '/en/search', '/tr/hesap', '/en/account', '/tr/karsilastir', '/en/compare']) {
      const tel = await proxy(istek(yol, { 'user-agent': IPHONE }))
      expect(tel.headers.get(ISARET), yol).toBe('1')
      expect(tel.headers.get('vary'), yol).toContain('User-Agent')
      const masa = await proxy(istek(yol, { 'user-agent': MASAUSTU }))
      expect(masa.headers.get(ISARET), yol).toBeNull()
    }
  })
  it('VENTHUB_MOBIL_VARYANT=0: telefon da işaretlenmez, Vary da yok', async () => {
    vi.stubEnv('VENTHUB_MOBIL_VARYANT', '0')
    const y = await proxy(istek('/tr', { 'user-agent': IPHONE }))
    expect(y.headers.get(ISARET)).toBeNull()
    expect(y.headers.get('vary') ?? '').not.toContain('Sec-CH-UA-Mobile')
  })
})

describe('next.config telefon varyantı kuralları', () => {
  const has = [{ type: 'header', key: MOBIL_ISARET_BASLIGI, value: '1' }]
  it('rota tablosundan: dil başına ana sayfa, ürünler ve markalar ağacı (:yol*), arama, hesap; hedef iç klasör yolu', () => {
    expect(telefonVaryantKurallari()).toEqual([
      { source: '/tr', has, destination: '/trm' },
      { source: '/tr/urunler/:yol*', has, destination: '/trm/urunler/:yol*' },
      { source: '/tr/markalar/:yol*', has, destination: '/trm/markalar/:yol*' },
      { source: '/tr/uygulama-alanlari/:yol*', has, destination: '/trm/uygulama-alanlari/:yol*' },
      { source: '/en', has, destination: '/enm' },
      { source: '/en/products/:yol*', has, destination: '/enm/products/:yol*' },
      { source: '/en/brands/:yol*', has, destination: '/enm/brands/:yol*' },
      { source: '/en/applications/:yol*', has, destination: '/enm/applications/:yol*' },
      { source: '/tr/arama', has, destination: '/trm/arama' },
      { source: '/en/search', has, destination: '/enm/arama' },
      { source: '/tr/hesap', has, destination: '/trm/hesap' },
      { source: '/en/account', has, destination: '/enm/hesap' },
      { source: '/tr/hesapla', has, destination: '/trm/hesapla' },
      { source: '/en/calculate', has, destination: '/enm/hesapla' },
      { source: '/tr/karsilastir', has, destination: '/trm/karsilastir' },
      { source: '/en/compare', has, destination: '/enm/karsilastir' },
      { source: '/tr/hesapla/oda-icin-fan', has, destination: '/trm/hesapla/oda-icin-fan' },
      { source: '/en/calculate/room-fan', has, destination: '/enm/hesapla/oda-icin-fan' },
      { source: '/tr/hesapla/hava-perdesi', has, destination: '/trm/hesapla/hava-perdesi' },
      { source: '/en/calculate/air-curtain', has, destination: '/enm/hesapla/hava-perdesi' },
      { source: '/tr/hesapla/jet-fan', has, destination: '/trm/hesapla/jet-fan' },
      { source: '/en/calculate/jet-fan', has, destination: '/enm/hesapla/jet-fan' },
      { source: '/tr/hesapla/otopark', has, destination: '/trm/hesapla/otopark' },
      { source: '/en/calculate/car-park', has, destination: '/enm/hesapla/otopark' },
    ])
  })
  it('kapsam kararı ve yazım kuralları aynı kayıttan: her kuralın kaynağı kapsamda, hedefi dışarıdan 404 (varyant parçası)', () => {
    for (const kural of telefonVaryantKurallari()) {
      const ornek = kural.source.replace('/:yol*', '')
      expect(varyantKapsamindaMi(ornek), kural.source).toBe(true)
      expect(dilOnekiKarari({ yol: kural.destination.replace('/:yol*', '') })).toEqual({ tur: 'ic-kapali', durum: 404 })
    }
  })
  it('kapsam dışı sabit sayfa için kural yok (yasal, teklif, auth)', () => {
    const kaynaklar = telefonVaryantKurallari().map((k) => k.source)
    for (const yasak of ['/tr/yasal', '/en/legal', '/tr/teklif', '/tr/auth', '/en/quote']) {
      expect(kaynaklar.filter((k) => k.startsWith(yasak)), yasak).toEqual([])
    }
  })
})
