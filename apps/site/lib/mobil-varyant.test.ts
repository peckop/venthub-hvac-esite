// @vitest-environment node
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { dilCoz, dilParams, mobilVaryantParcasiMi, varyantParcasi } from '@/lib/dil'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { MOBIL_ISARET_BASLIGI, mobilIstekMi, telefonVaryantKurallari, varyantAcikMi, varyantKapsamindaMi } from '@/lib/mobil-istek'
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
  it('yalnız /tr ve /en kapsamda', () => {
    expect(varyantKapsamindaMi('/tr')).toBe(true)
    expect(varyantKapsamindaMi('/en')).toBe(true)
    expect(varyantKapsamindaMi('/tr/urunler')).toBe(false)
    expect(varyantKapsamindaMi('/trm')).toBe(false)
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
  it('kapsam dışı yol (/tr/urunler) telefonda da işaretlenmez ve Vary taşımaz; taklit edilen işaret silinir', async () => {
    const y = await proxy(istek('/tr/urunler', { 'user-agent': IPHONE, [MOBIL_ISARET_BASLIGI]: '1' }))
    expect(y.headers.get(ISARET)).toBeNull()
    expect(y.headers.get('vary') ?? '').not.toContain('Sec-CH-UA-Mobile')
  })
  it('VENTHUB_MOBIL_VARYANT=0: telefon da işaretlenmez, Vary da yok', async () => {
    vi.stubEnv('VENTHUB_MOBIL_VARYANT', '0')
    const y = await proxy(istek('/tr', { 'user-agent': IPHONE }))
    expect(y.headers.get(ISARET)).toBeNull()
    expect(y.headers.get('vary') ?? '').not.toContain('Sec-CH-UA-Mobile')
  })
})

describe('next.config telefon varyantı kuralları', () => {
  it('yalnız /tr ve /en; işaret başlığı varsa /trm /enm iç yoluna', () => {
    expect(telefonVaryantKurallari()).toEqual([
      { source: '/tr', has: [{ type: 'header', key: MOBIL_ISARET_BASLIGI, value: '1' }], destination: '/trm' },
      { source: '/en', has: [{ type: 'header', key: MOBIL_ISARET_BASLIGI, value: '1' }], destination: '/enm' },
    ])
  })
})
