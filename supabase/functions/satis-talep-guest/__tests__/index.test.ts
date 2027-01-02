// @vitest-environment node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `satis-talep-guest` UÇ DAVRANIŞ testi (STS-46 PR-B, INV-SATIS-TALEP-2'nin davranış ayağı).
 *
 * Statik kapı (`src/__tests__/conformance/sts46-satis-talep-uc.test.ts`) kapıların kaynakta VAR olduğunu ölçer; bu dosya GERÇEK
 * `index.ts`'yi çalıştırıp kararlarını ölçer. `Deno.serve`, `fetch` (hız limiti RPC'si + Resend) ve Supabase istemcisi taklittir.
 * Hız sayacı gerçek `bump_rate_limit` anlamını taşır (pencere içinde sayar, limit aşılınca `allowed=false`); `rate_limits` satırı
 * silinince sayaç da sıfırlanır — idempotency damgası geri alma yolu uçtan uca sınanır.
 *
 * ÖLÇÜLMEYEN: gerçek Postgres CHECK'leri (bu testte DB yok; tablo kısıtı ayrı CI koşusunda, scripts/db/checks/satis_talep.sql),
 * gerçek Resend ve gerçek Edge çalışma zamanı.
 */

type Satir = Record<string, unknown>
type Sonuc = { data: unknown; error: { code: string } | null }
interface Sorgu {
  tablo: string
  islem: 'select' | 'insert' | 'update' | 'delete'
  yuk?: Satir
  filtreler: Array<[string, unknown]>
}

type Isleyici = (req: Request) => Promise<Response>

const KOK = path.resolve(__dirname, '../../../..')
const FN = path.join(KOK, 'supabase/functions')
const UC_DIZINI = path.join(FN, 'satis-talep-guest')

let tmp = ''

/**
 * Edge kaynağını Node'da yüklenebilir kopyaya çevirir (depodaki kalıp: sozlesme-kupon.test.ts, webhook-imza-kapsami-ek.test.ts).
 * NİÇİN KOPYA: bu depoda vitest uzak `https:` adreslerini çözemiyor (dinamik içe aktarma dönüşümden geçmiyor ve Node varsayılan
 * yükleyicisi `https:` şemasını reddediyor). Yalnız İKİ belirteç değişir: esm.sh supabase-js → sahte istemci, `tenant_config.ts`
 * (esm.sh'ten supabase-js çeker) → gönderici saplaması. `../_shared/*` ve `./*` belirteçleri dosya adresine çevrilir; GÖVDE
 * bayt bayt aynıdır. Yeni bir uzak/göreli içe aktarma eklenirse kopya kasten hata verir.
 */
function nodeKopyasi(metin: string): string {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'satis-talep-guest-'))
  const istemciYolu = path.join(tmp, 'sahte-supabase.mjs')
  fs.writeFileSync(istemciYolu, 'export const createClient = () => globalThis.__sahteIstemci()\n')
  const markaYolu = path.join(tmp, 'marka-stub.mjs')
  fs.writeFileSync(markaYolu, "export const getTenantBranding = async () => ({ emailFrom: 'VentHub <info@venthub.test>' })\n")
  const paylasilan = pathToFileURL(path.join(FN, '_shared')).href
  const kardes = pathToFileURL(UC_DIZINI).href
  const cevrilmis = metin
    .replace(/["']https:\/\/esm\.sh\/@supabase\/supabase-js@[\d.]+["']/, `'${pathToFileURL(istemciYolu).href}'`)
    .replace(/["']\.\.\/_shared\/tenant_config\.ts["']/, `'${pathToFileURL(markaYolu).href}'`)
    .replace(/(['"])\.\.\/_shared\//g, `$1${paylasilan}/`)
    .replace(/(['"])\.\/(?=[\w-]+\.ts\1)/g, `$1${kardes}/`)
  if (/https:\/\/esm\.sh|["']npm:|['"]\.\.?\//.test(cevrilmis)) {
    throw new Error('satis-talep-guest yeni bir uzak/göreli içe aktarma eklemiş: nodeKopyasi güncellenmeli')
  }
  const yol = path.join(tmp, 'satis-talep-guest.mts')
  fs.writeFileSync(yol, cevrilmis)
  return yol
}

const ORTAM: Record<string, string | undefined> = {}
let isleyici: Isleyici = () => {
  throw new Error('isleyici yuklenmedi')
}

const HMAC_SIRRI = 'test-hmac-sirri-en-az-otuz-iki-karakter-uzunlugunda'
const TENANT = '11111111-1111-4111-8111-111111111111'
const TALEP_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'

// ── taklit durumu ────────────────────────────────────────────────────────────────────────────────
let sorgular: Sorgu[]
let sayac: Map<string, number>
let rpcAnahtarlari: string[]
let resendCagrilari: Array<{ govde: Record<string, unknown>; basliklar: Record<string, string> }>
let rpcBozuk: boolean
/** RPC 200 döner ama gövde boş dizi/bozuk (STS-60: eskiden `allowed:true` uydurulurdu). */
let rpcBosYanit: '' | 'bos-dizi' | 'bozuk'
let resendDurumu: number
let resendAg: boolean
let ayarSonucu: Sonuc
let katalogSonucu: Sonuc
let insertSonucu: Sonuc
let logSatirlari: string[]
let sentryCagrilari: string[]
let sentryAskida: boolean

const AYAR_TAMAM: Sonuc = { data: { deger: { talep_saklama_ay: 24, bildirim_eposta: 'satis@venthub.test' } }, error: null }
const KATALOG_TAMAM: Sonuc = {
  data: [
    { sku: 'ABC-100', ad_tr: 'Kanal Tipi Fan', durum: 'yayinda' },
    { sku: 'TASLAK-1', ad_tr: 'Taslak Ürün', durum: 'taslak' },
  ],
  error: null,
}

function cozum(s: Sorgu): Sonuc {
  if (s.tablo === 'rate_limits' && s.islem === 'delete') {
    const anahtar = s.filtreler.find(([k]) => k === 'key')?.[1]
    if (typeof anahtar === 'string') sayac.delete(anahtar)
    return { data: null, error: null }
  }
  if (s.tablo === 'firma_ayar') return ayarSonucu
  if (s.tablo === 'katalog_model') return katalogSonucu
  if (s.tablo === 'satis_talep' && s.islem === 'insert') return insertSonucu
  return { data: null, error: null }
}

class SahteSorgu implements PromiseLike<Sonuc> {
  constructor(private readonly s: Sorgu) {
    sorgular.push(s)
  }
  select(): this {
    return this
  }
  eq(k: string, v: unknown): this {
    this.s.filtreler.push([k, v])
    return this
  }
  in(k: string, v: unknown): this {
    this.s.filtreler.push([k, v])
    return this
  }
  maybeSingle(): Promise<Sonuc> {
    return Promise.resolve(cozum(this.s))
  }
  single(): Promise<Sonuc> {
    return Promise.resolve(cozum(this.s))
  }
  then<T1 = Sonuc, T2 = never>(
    ok?: ((d: Sonuc) => T1 | PromiseLike<T1>) | null,
    red?: ((r: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(cozum(this.s)).then(ok, red)
  }
}

const sahteIstemci = {
  from(tablo: string) {
    return {
      select: () => new SahteSorgu({ tablo, islem: 'select', filtreler: [] }),
      insert: (yuk: Satir) => new SahteSorgu({ tablo, islem: 'insert', yuk, filtreler: [] }),
      update: (yuk: Satir) => new SahteSorgu({ tablo, islem: 'update', yuk, filtreler: [] }),
      delete: () => new SahteSorgu({ tablo, islem: 'delete', filtreler: [] }),
    }
  },
}

const fetchSahte = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
  if (url.includes('/rest/v1/rpc/bump_rate_limit')) {
    if (rpcBozuk) return new Response('x', { status: 500 })
    if (rpcBosYanit === 'bos-dizi') return new Response('[]', { status: 200 })
    if (rpcBosYanit === 'bozuk') return new Response('{', { status: 200 })
    const g = JSON.parse(String(init?.body)) as { p_key: string; p_limit: number }
    rpcAnahtarlari.push(g.p_key)
    const n = (sayac.get(g.p_key) ?? 0) + 1
    sayac.set(g.p_key, n)
    return new Response(JSON.stringify([{ allowed: n <= g.p_limit, remaining: Math.max(0, g.p_limit - n), reset_at: '2026-12-22T12:00:00Z' }]), {
      status: 200,
    })
  }
  if (url.includes('ingest.sentry.test')) {
    sentryCagrilari.push(String(init?.body))
    if (sentryAskida) return new Promise<Response>(() => {})
    return new Response('{}', { status: 200 })
  }
  if (url === 'https://api.resend.com/emails') {
    if (resendAg) throw new TypeError('fetch failed')
    resendCagrilari.push({
      govde: JSON.parse(String(init?.body)) as Record<string, unknown>,
      basliklar: init?.headers as Record<string, string>,
    })
    return new Response(JSON.stringify({ id: 're_1' }), { status: resendDurumu })
  }
  throw new Error(`beklenmeyen fetch: ${url}`)
})

beforeAll(async () => {
  vi.stubGlobal('fetch', fetchSahte)
  Object.assign(globalThis, { __sahteIstemci: () => sahteIstemci })
  let yakalanan: Isleyici | null = null
  vi.stubGlobal('Deno', {
    env: { get: (k: string) => ORTAM[k] },
    serve: (h: Isleyici) => {
      yakalanan = h
    },
  })
  const dosya = nodeKopyasi(fs.readFileSync(path.join(UC_DIZINI, 'index.ts'), 'utf8'))
  await import(/* @vite-ignore */ pathToFileURL(dosya).href)
  if (!yakalanan) throw new Error('Deno.serve cagrilmadi')
  isleyici = yakalanan
})

afterAll(() => {
  vi.unstubAllGlobals()
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
})

beforeEach(() => {
  for (const k of Object.keys(ORTAM)) delete ORTAM[k]
  Object.assign(ORTAM, {
    SUPABASE_URL: 'https://p.supabase.test',
    SUPABASE_SERVICE_ROLE_KEY: 'test-servis',
    DEFAULT_TENANT_ID: TENANT,
    SATIS_TALEP_HMAC_SIRRI: HMAC_SIRRI,
    RESEND_API_KEY: 're_test',
  })
  sorgular = []
  sayac = new Map()
  rpcAnahtarlari = []
  resendCagrilari = []
  rpcBozuk = false
  rpcBosYanit = ''
  resendDurumu = 200
  resendAg = false
  ayarSonucu = AYAR_TAMAM
  katalogSonucu = KATALOG_TAMAM
  insertSonucu = { data: { id: TALEP_ID }, error: null }
  logSatirlari = []
  sentryCagrilari = []
  sentryAskida = false
  fetchSahte.mockClear()
  const yakala = (...a: unknown[]) => {
    logSatirlari.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
  }
  vi.spyOn(console, 'error').mockImplementation(yakala)
  vi.spyOn(console, 'warn').mockImplementation(yakala)
  vi.spyOn(console, 'log').mockImplementation(yakala)
})

afterEach(() => {
  vi.restoreAllMocks()
})

// ── yardımcılar ──────────────────────────────────────────────────────────────────────────────────
const EPOSTA = 'ayse.yilmaz@musteri-ornek.test'
const TELEFON = '0532 123 45 67'
const AD = 'Ayşe Yılmaz Gizlisoyad'

function gonder(govde: unknown, basliklar: Record<string, string> = {}, ham?: string): Request {
  return new Request('https://p.supabase.test/functions/v1/satis-talep-guest', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7', ...basliklar },
    body: ham ?? JSON.stringify(govde),
  })
}

function teklifA(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tur: 'teklif',
    yol: 'a',
    iletisim: { ad: AD, eposta: EPOSTA, telefon: TELEFON, firma: 'ACME' },
    urunler: [{ sku: 'abc-100', adet: 2, not: 'Not satırı' }],
    kvkkOnay: true,
    kvkkAydinlatmaSurumu: '2026-12-22',
    ...ek,
  }
}

const govde = async (r: Response) => JSON.parse(await r.text()) as Record<string, unknown>
const yazimlar = () => sorgular.filter((s) => s.tablo === 'satis_talep' && s.islem === 'insert')
const guncellemeler = () => sorgular.filter((s) => s.islem === 'update')

describe('satis-talep-guest · başarı yolları', () => {
  it('A yolu kalemli talep: tek INSERT, kiracı ENV, ad katalogdan, KVKK zamanı uçta, saklama +24 ay, referans = kimliğin son 8 hanesi', async () => {
    const r = await isleyici(gonder(teklifA({ urunler: [{ sku: 'abc-100', adet: 2, not: 'Not', ad: '<a>ISTEMCI ADI</a>' }, { sku: 'yok-9', adet: 1 }, { sku: 'taslak-1', adet: 4 }] })))
    expect(r.status).toBe(200)
    expect(await govde(r)).toEqual({ ok: true, referans: '7728950E' })

    expect(yazimlar()).toHaveLength(1)
    const y = yazimlar()[0].yuk as Satir
    expect(y.tenant_id).toBe(TENANT)
    expect(y.tur).toBe('teklif')
    expect(y.kaynak).toBe('site')
    expect(y.yol).toBe('a')
    expect(y.kvkk_aydinlatma_surumu).toBe('2026-12-22')
    const onay = Date.parse(String(y.kvkk_onay_zamani))
    expect(Math.abs(Date.now() - onay)).toBeLessThan(5000)
    const bitis = new Date(String(y.saklama_bitis))
    const beklenen = new Date(onay)
    beklenen.setUTCFullYear(beklenen.getUTCFullYear() + 2)
    expect(Math.abs(bitis.getTime() - beklenen.getTime())).toBeLessThan(2 * 86400000)

    expect(y.urunler).toEqual([
      { sku: 'ABC-100', adet: 2, not: 'Not', ad: 'Kanal Tipi Fan', cozuldu: true },
      // çözülemeyen ve yayında olmayan satırlar DÜŞMEZ
      { sku: 'YOK-9', adet: 1, not: null, ad: null, cozuldu: false },
      { sku: 'TASLAK-1', adet: 4, not: null, ad: null, cozuldu: false },
    ])
    // katalog sorgusu kiracıya bağlı
    const k = sorgular.find((s) => s.tablo === 'katalog_model')
    expect(k?.filtreler).toContainEqual(['tenant_id', TENANT])
  })

  it('B yolu ihtiyaç metniyle yazılır, ürün listesi boş', async () => {
    const r = await isleyici(
      gonder({ tur: 'teklif', yol: 'b', iletisim: { ad: AD, eposta: EPOSTA }, ihtiyac: 'Mutfak için havalandırma', il: 'Ankara', sektorler: ['restoran'], kvkkOnay: true, kvkkAydinlatmaSurumu: 'v1' }),
    )
    expect(r.status).toBe(200)
    const y = yazimlar()[0].yuk as Satir
    expect(y.yol).toBe('b')
    expect(y.ihtiyac).toBe('Mutfak için havalandırma')
    expect(y.urunler).toEqual([])
    expect(y.telefon).toBeNull()
    expect(sorgular.some((s) => s.tablo === 'katalog_model')).toBe(false)
  })

  it('geri arama: ad + telefon + KVKK yeter, ayrı hız limiti anahtarları', async () => {
    const r = await isleyici(gonder({ tur: 'geri-arama', iletisim: { ad: AD, telefon: TELEFON }, kvkkOnay: true, kvkkAydinlatmaSurumu: 'v1' }))
    expect(r.status).toBe(200)
    const y = yazimlar()[0].yuk as Satir
    expect(y.tur).toBe('geri-arama')
    expect(y.yol).toBeNull()
    expect(rpcAnahtarlari.some((k) => k.startsWith('satis-talep-geri-ip:'))).toBe(true)
    expect(rpcAnahtarlari.some((k) => k.startsWith('satis-talep-geri-tel:'))).toBe(true)
    expect(rpcAnahtarlari.some((k) => k.startsWith('satis-talep-ip:'))).toBe(false)
  })
})

describe('satis-talep-guest · reddedilenler (hiçbir şey yazılmaz)', () => {
  it('B yolu ihtiyaçsız 400', async () => {
    const r = await isleyici(gonder({ tur: 'teklif', yol: 'b', iletisim: { ad: AD, eposta: EPOSTA }, kvkkOnay: true, kvkkAydinlatmaSurumu: 'v1' }))
    expect(r.status).toBe(400)
    expect(await govde(r)).toEqual({ error: 'ihtiyac_gerekli' })
    expect(yazimlar()).toHaveLength(0)
  })

  it('telefon/WhatsApp seçilip telefon yoksa 400; geri arama telefonsuz 400', async () => {
    const r1 = await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: EPOSTA }, donusKanallari: ['whatsapp'] })))
    expect(r1.status).toBe(400)
    expect(await govde(r1)).toEqual({ error: 'telefon_gerekli' })
    const r2 = await isleyici(gonder({ tur: 'geri-arama', iletisim: { ad: AD, eposta: EPOSTA }, kvkkOnay: true, kvkkAydinlatmaSurumu: 'v1' }))
    expect(r2.status).toBe(400)
    expect(await govde(r2)).toEqual({ error: 'telefon_gerekli' })
    expect(yazimlar()).toHaveLength(0)
  })

  it('KVKK onayı yok / true değil: 400, sayaç bile artmaz', async () => {
    for (const ek of [{ kvkkOnay: undefined }, { kvkkOnay: false }, { kvkkOnay: 'true' }, { kvkkOnay: 1 }]) {
      const r = await isleyici(gonder(teklifA(ek)))
      expect(r.status).toBe(400)
      expect(await govde(r)).toEqual({ error: 'kvkk_onay_gerekli' })
    }
    expect(yazimlar()).toHaveLength(0)
    expect(rpcAnahtarlari).toHaveLength(0)
  })

  it('müşteri e-postası alıcı listesi/başlık enjeksiyonuna açık biçimde ise 400 (virgül, noktalı virgül, açılı ayraç)', async () => {
    for (const eposta of ['a@b.co,kotu@x.co', 'a@b.co;kotu@x.co', '<a@b.co>', 'a@b.co>', 'ali kotu@b.co']) {
      const r = await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta } })))
      expect(r.status, eposta).toBe(400)
      expect(await govde(r)).toEqual({ error: 'eposta_gecersiz' })
    }
    expect(yazimlar()).toHaveLength(0)
  })

  it('reply_to yalnız uygun müşteri e-postasıyla eklenir; alıcı (to) hep satıcı', async () => {
    await isleyici(gonder(teklifA({ iletisim: { ad: AD, telefon: TELEFON } })))
    expect(resendCagrilari[0].govde.reply_to).toBeUndefined()
    expect(resendCagrilari[0].govde.to).toEqual(['satis@venthub.test'])
    resendCagrilari = []
    await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: 'iyi@musteri-ornek.test' } })))
    expect(resendCagrilari[0].govde.reply_to).toBe('iyi@musteri-ornek.test')
  })

  it('geçersiz il, sektör ve ürün alanı 400 (istemciye güvenilmez)', async () => {
    for (const ek of [{ il: 'Atlantis' }, { sektorler: ['uzay'] }, { urunler: [{ sku: 'a b', adet: 1 }] }, { urunler: [{ sku: 'A', adet: 0 }] }]) {
      expect((await isleyici(gonder(teklifA(ek)))).status).toBe(400)
    }
    expect(yazimlar()).toHaveLength(0)
  })

  it('bozuk JSON 400, devasa gövde 413, GET 405, OPTIONS 200', async () => {
    expect((await isleyici(gonder(null, {}, '{bozuk'))).status).toBe(400)
    expect((await isleyici(gonder(null, {}, '[]'))).status).toBe(400)
    expect((await isleyici(gonder(null, {}, JSON.stringify({ x: 'y'.repeat(200 * 1024) })))).status).toBe(413)
    expect((await isleyici(new Request('https://x.test', { method: 'GET' }))).status).toBe(405)
    expect((await isleyici(new Request('https://x.test', { method: 'OPTIONS' }))).status).toBe(200)
    expect(yazimlar()).toHaveLength(0)
  })

  it('honeypot dolu: sahte başarı, hiçbir şey yazılmaz, sayaç artmaz, e-posta gitmez', async () => {
    const r = await isleyici(gonder(teklifA({ website: 'http://bot.example' })))
    expect(r.status).toBe(200)
    const g = await govde(r)
    expect(g.ok).toBe(true)
    expect(String(g.referans)).toMatch(/^[0-9A-F]{8}$/)
    expect(g.referans).not.toBe('7728950E')
    expect(yazimlar()).toHaveLength(0)
    expect(sorgular).toHaveLength(0)
    expect(rpcAnahtarlari).toHaveLength(0)
    expect(resendCagrilari).toHaveLength(0)
  })
})

describe('satis-talep-guest · fail-closed (ortam, ayar, tablo)', () => {
  it('DEFAULT_TENANT_ID yok ya da UUID değil: 500, hiçbir işlem yok', async () => {
    delete ORTAM.DEFAULT_TENANT_ID
    expect((await isleyici(gonder(teklifA()))).status).toBe(500)
    ORTAM.DEFAULT_TENANT_ID = 'varsayilan'
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(500)
    expect(await govde(r)).toEqual({ error: 'CONFIG_MISSING' })
    expect(sorgular).toHaveLength(0)
    expect(rpcAnahtarlari).toHaveLength(0)
  })

  it('SATIS_TALEP_HMAC_SIRRI yok: 503, sayaç düz özetle/ham veriyle KULLANILMAZ, yazım yok', async () => {
    delete ORTAM.SATIS_TALEP_HMAC_SIRRI
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(503)
    expect(await govde(r)).toEqual({ error: 'hmac_sirri_eksik' })
    expect(rpcAnahtarlari).toHaveLength(0)
    expect(yazimlar()).toHaveLength(0)
  })

  it('HMAC sırrı kırpıldıktan sonra 32 karakterden kısaysa 503 (boşluk dolgusu sayılmaz); 32 karakter geçer', async () => {
    for (const kisa of ['kisa', ' '.repeat(40), ` ${'x'.repeat(31)} `]) {
      ORTAM.SATIS_TALEP_HMAC_SIRRI = kisa
      const r = await isleyici(gonder(teklifA()))
      expect(r.status, JSON.stringify(kisa)).toBe(503)
      expect(await govde(r)).toEqual({ error: 'hmac_sirri_eksik' })
    }
    expect(rpcAnahtarlari).toHaveLength(0)
    expect(yazimlar()).toHaveLength(0)
    ORTAM.SATIS_TALEP_HMAC_SIRRI = ` ${'x'.repeat(32)} `
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
  })

  it('üç fail-closed dalı yalnız KOD loglar (CONFIG_MISSING, hmac_sirri_eksik, saklama_ayari_eksik), kişisel veri yok', async () => {
    delete ORTAM.DEFAULT_TENANT_ID
    await isleyici(gonder(teklifA()))
    ORTAM.DEFAULT_TENANT_ID = TENANT
    delete ORTAM.SATIS_TALEP_HMAC_SIRRI
    await isleyici(gonder(teklifA()))
    ORTAM.SATIS_TALEP_HMAC_SIRRI = HMAC_SIRRI
    ayarSonucu = { data: { deger: {} }, error: null }
    await isleyici(gonder(teklifA()))
    expect(logSatirlari).toEqual([
      'satis-talep-guest: CONFIG_MISSING',
      'satis-talep-guest: hmac_sirri_eksik',
      'satis-talep-guest: saklama_ayari_eksik',
    ])
  })

  it('Sentry: yapılandırma hatası isolate başına KOD başına 5 dakikada bir gider; console.error her seferinde yazılır', async () => {
    ORTAM.SENTRY_DSN = 'https://anahtar@o1.ingest.sentry.test/42'
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
      delete ORTAM.DEFAULT_TENANT_ID
      for (let i = 0; i < 4; i++) expect((await isleyici(gonder(teklifA()))).status).toBe(500)
      expect(sentryCagrilari).toHaveLength(1)
      expect(logSatirlari.filter((s) => s === 'satis-talep-guest: CONFIG_MISSING')).toHaveLength(4)
      vi.setSystemTime(new Date('2030-01-01T00:04:59Z'))
      await isleyici(gonder(teklifA()))
      expect(sentryCagrilari).toHaveLength(1)
      vi.setSystemTime(new Date('2030-01-01T00:05:01Z'))
      await isleyici(gonder(teklifA()))
      expect(sentryCagrilari).toHaveLength(2)
      // başka kod kendi sınırında: CONFIG_MISSING susmuşken hmac_sirri_eksik gider ve o da tekrarlanmaz
      ORTAM.DEFAULT_TENANT_ID = TENANT
      delete ORTAM.SATIS_TALEP_HMAC_SIRRI
      for (let i = 0; i < 3; i++) expect((await isleyici(gonder(teklifA()))).status).toBe(503)
      expect(sentryCagrilari).toHaveLength(3)
      // gönderilen gövde yalnız kod taşır: kişisel veri yok
      for (const g of sentryCagrilari) {
        for (const sizinti of ['ayse', 'musteri-ornek', '5321234567', '0532', 'Gizlisoyad', '203.0.113']) expect(g).not.toContain(sizinti)
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('Sentry takılırsa yanıt en çok ~2 sn bekler ve hata yutulur (istek düşmez)', async () => {
    ORTAM.SENTRY_DSN = 'https://anahtar@o1.ingest.sentry.test/42'
    sentryAskida = true
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2031-01-01T00:00:00Z'))
      delete ORTAM.SATIS_TALEP_HMAC_SIRRI
      const bas = performance.now()
      const r = await isleyici(gonder(teklifA()))
      const sure = performance.now() - bas
      expect(r.status).toBe(503)
      expect(await govde(r)).toEqual({ error: 'hmac_sirri_eksik' })
      expect(sentryCagrilari).toHaveLength(1)
      expect(sure).toBeGreaterThanOrEqual(1500)
      expect(sure).toBeLessThan(4500)
    } finally {
      vi.useRealTimers()
    }
  }, 15000)

  it('saklama ayarı yok ya da geçersiz: 503, yazım yok (süre koda gömülmez)', async () => {
    for (const sonuc of [
      { data: null, error: null },
      { data: { deger: {} }, error: null },
      { data: { deger: { talep_saklama_ay: 0 } }, error: null },
      { data: { deger: { talep_saklama_ay: 121 } }, error: null },
      { data: { deger: { talep_saklama_ay: 'yirmi' } }, error: null },
    ] as Sonuc[]) {
      ayarSonucu = sonuc
      const r = await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: `x${Math.random()}@o.test` } })))
      expect(r.status, JSON.stringify(sonuc)).toBe(503)
      expect(await govde(r)).toEqual({ error: 'saklama_ayari_eksik' })
    }
    expect(yazimlar()).toHaveLength(0)
  })

  it('ayar okunamadı: 503', async () => {
    ayarSonucu = { data: null, error: { code: '57014' } }
    expect((await isleyici(gonder(teklifA()))).status).toBe(503)
    expect(yazimlar()).toHaveLength(0)
  })

  it('hız limiti RPC çökerse 503 (korumasız yazılmaz)', async () => {
    rpcBozuk = true
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(503)
    expect(await govde(r)).toEqual({ error: 'rate_limit_unavailable' })
    expect(yazimlar()).toHaveLength(0)
  })

  it.each(['bos-dizi', 'bozuk'] as const)('hız limiti RPC 200 döner ama yanıt %s: 503 (allowed uydurulmaz), yazım yok', async (tur) => {
    rpcBosYanit = tur
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(503)
    expect(await govde(r)).toEqual({ error: 'rate_limit_unavailable' })
    expect(yazimlar()).toHaveLength(0)
  })

  it('tablo yok (42P01 ve PGRST205): 503 ve damga geri alınır, yeniden deneme 409 almaz', async () => {
    for (const kod of ['42P01', 'PGRST205']) {
      insertSonucu = { data: null, error: { code: kod } }
      const r = await isleyici(gonder(teklifA()))
      expect(r.status, kod).toBe(503)
      expect(await govde(r)).toEqual({ error: 'tablo_yok' })
    }
    expect(resendCagrilari).toHaveLength(0)
  })

  it('katalog okunamadı: 503, yazım yok, damga geri alınır', async () => {
    katalogSonucu = { data: null, error: { code: '57014' } }
    const r1 = await isleyici(gonder(teklifA()))
    expect(r1.status).toBe(503)
    expect(await govde(r1)).toEqual({ error: 'katalog_okunamadi' })
    katalogSonucu = KATALOG_TAMAM
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
  })
})

describe('satis-talep-guest · hız limiti ve idempotency', () => {
  it('aynı gövde 10 dakika içinde 409; yazım düşerse damga geri alınır ve yeniden gönderilebilir', async () => {
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
    const ikinci = await isleyici(gonder(teklifA()))
    expect(ikinci.status).toBe(409)
    expect(await govde(ikinci)).toEqual({ error: 'ayni_talep_yeni_gonderildi' })
    expect(yazimlar()).toHaveLength(1)

    const diger = teklifA({ iletisim: { ad: AD, eposta: 'baska@musteri-ornek.test', telefon: TELEFON } })
    insertSonucu = { data: null, error: { code: '23514' } }
    expect((await isleyici(gonder(diger))).status).toBe(500)
    insertSonucu = { data: { id: TALEP_ID }, error: null }
    expect((await isleyici(gonder(diger))).status, 'damga geri alınmadı: kullanıcı 409 ile kilitlendi').toBe(200)
  })

  it('izinsiz gönderilen talebin 10 dakika içinde izinli yeniden gönderimi 409 almaz: izin kaydedilir (imzaya izin girer)', async () => {
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
    const izinli = await isleyici(gonder(teklifA({ pazarlamaIzni: true, pazarlamaIzniMetinSurumu: '2026-12-24', pazarlamaIzniDil: 'tr' })))
    expect(izinli.status, 'izinli yeniden gönderim mükerrer sayıldı').toBe(200)
    expect(yazimlar()).toHaveLength(2)
  })

  it('IP başına saatte 10: on birinci istek 429', async () => {
    for (let i = 0; i < 10; i++) {
      const r = await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: `k${i}@musteri-ornek.test`, telefon: `0532 000 00 ${String(i).padStart(2, '0')}` } })))
      expect(r.status, `istek ${i}`).toBe(200)
    }
    const r = await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: 'k99@musteri-ornek.test', telefon: '0532 999 99 99' } })))
    expect(r.status).toBe(429)
    expect(r.headers.get('RateLimit-Limit')).toBe('10')
  })

  it('e-posta başına saatte 5: başka IP, başka telefon olsa da altıncı istek 429', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await isleyici(
        gonder(teklifA({ iletisim: { ad: AD, eposta: EPOSTA, telefon: `0532 111 11 ${String(i).padStart(2, '0')}` } }), { 'cf-connecting-ip': `198.51.100.${i + 1}` }),
      )
      expect(r.status, `istek ${i}`).toBe(200)
    }
    const r = await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: EPOSTA, telefon: '0532 111 11 99' } }), { 'cf-connecting-ip': '198.51.100.99' }))
    expect(r.status).toBe(429)
  })

  it('geri arama telefon başına saatte 3', async () => {
    const g = (i: number) => ({ tur: 'geri-arama', iletisim: { ad: `Kişi ${i}`, telefon: TELEFON }, kvkkOnay: true, kvkkAydinlatmaSurumu: 'v1' })
    for (let i = 0; i < 3; i++) expect((await isleyici(gonder(g(i)))).status, `istek ${i}`).toBe(200)
    expect((await isleyici(gonder(g(3)))).status).toBe(429)
  })

  it('x-real-ip yok sayılır: başlık değiştirmek IP kovasını değiştirmez; x-forwarded-for SON öğe kovayı belirler', async () => {
    await isleyici(gonder(teklifA(), { 'cf-connecting-ip': '', 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }))
    await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: 'b@o.test' } }), { 'cf-connecting-ip': '', 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '7.7.7.7, 8.8.8.8' }))
    const ipAnahtarlari = rpcAnahtarlari.filter((k) => k.startsWith('satis-talep-ip:'))
    expect(ipAnahtarlari).toHaveLength(2)
    expect(ipAnahtarlari[0]).toBe(ipAnahtarlari[1])
  })

  const KIRACI_TEKLIF = `satis-talep-kiraci-yazim-teklif:${TENANT}`
  const KIRACI_GERI = `satis-talep-kiraci-yazim-geri:${TENANT}`
  const geriGovde = (i: number) => ({ tur: 'geri-arama', iletisim: { ad: `Kişi ${i}`, telefon: `0533 000 00 ${String(i).padStart(2, '0')}` }, kvkkOnay: true, kvkkAydinlatmaSurumu: 'v1' })

  it('kiracı geneli yazım tavanı (teklif saatte 200): aşılınca 429, yazım yok; damga geri alınır ve tavan açılınca aynı istek geçer', async () => {
    sayac.set(KIRACI_TEKLIF, 200)
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(429)
    expect(await govde(r)).toEqual({ error: 'cok_fazla_istek' })
    expect(yazimlar()).toHaveLength(0)
    expect(rpcAnahtarlari).toContain(KIRACI_TEKLIF)
    sayac.set(KIRACI_TEKLIF, 199)
    expect((await isleyici(gonder(teklifA()))).status, 'tavan 429 damgayı geri almadı: kullanıcı 409 ile kilitlendi').toBe(200)
  })

  it('teklif ve geri arama AYRI kiracı tavanı: biri dolunca öteki etkilenmez (her biri 200)', async () => {
    sayac.set(KIRACI_TEKLIF, 200)
    expect((await isleyici(gonder(geriGovde(1)))).status).toBe(200)
    expect(sayac.get(KIRACI_GERI)).toBe(1)
    sayac.set(KIRACI_GERI, 200)
    expect((await isleyici(gonder(geriGovde(2)))).status).toBe(429)
    sayac.set(KIRACI_TEKLIF, 10)
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
  })

  it('kiracı sayacı INSERT öncesinde ve yalnız GEÇERLİ istekte artar: bozuk/erken reddedilen istek bütçeyi tüketmez', async () => {
    const eksikOnay = { ...teklifA(), kvkkOnay: false }
    const bozuk = teklifA({ iletisim: { ad: AD, eposta: 'bozuk@@o.test' } })
    const bal = { ...teklifA(), website: 'bot' }
    expect((await isleyici(gonder(eksikOnay))).status).toBe(400)
    expect((await isleyici(gonder(bozuk))).status).toBe(400)
    expect((await isleyici(gonder(bal))).status).toBe(200)
    expect((await isleyici(gonder('{', {}, '{'))).status).toBe(400)
    // geçerli istek: ilki yazılır; AYNI gövde 409 (mükerrer damgası) ve bütçe yemez
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
    expect((await isleyici(gonder(teklifA()))).status).toBe(409)
    // katalog okunamadı ve ürün boyutu reddi de INSERT'e varmadan düşer
    katalogSonucu = { data: null, error: { code: '57014' } }
    expect((await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: 'k1@o.test' } })))).status).toBe(503)
    expect(sayac.get(KIRACI_TEKLIF)).toBe(1)
    // sıra: kiracı sayacı idempotency damgasından SONRA ve INSERT'ten ÖNCE
    const idem = rpcAnahtarlari.findIndex((k) => k.startsWith('satis-talep-idem:'))
    const kiraci = rpcAnahtarlari.findIndex((k) => k === KIRACI_TEKLIF)
    expect(idem).toBeGreaterThanOrEqual(0)
    expect(kiraci).toBeGreaterThan(idem)
  })

  it('INSERT düşerse kiracı sayacı SIFIRLANMAZ (satır silinmez): yalnız tek istek damgası geri alınır', async () => {
    sayac.set(KIRACI_TEKLIF, 50)
    insertSonucu = { data: null, error: { code: '23514' } }
    expect((await isleyici(gonder(teklifA()))).status).toBe(500)
    expect(sayac.get(KIRACI_TEKLIF)).toBe(51)
    const silinenler = sorgular.filter((s) => s.tablo === 'rate_limits' && s.islem === 'delete').map((s) => s.filtreler.find(([k]) => k === 'key')?.[1])
    expect(silinenler.every((k) => typeof k === 'string' && k.startsWith('satis-talep-idem:'))).toBe(true)
  })

  it('kiracı sayacı ölçülemezse 503 ve damga geri alınır (korumasız yazılmaz)', async () => {
    const asil = fetchSahte.getMockImplementation()
    fetchSahte.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes('/rest/v1/rpc/bump_rate_limit') && String(init?.body).includes('satis-talep-kiraci-yazim')) throw new TypeError('fetch failed')
      return asil ? asil(url, init) : new Response('x', { status: 500 })
    })
    try {
      const r = await isleyici(gonder(teklifA()))
      expect(r.status).toBe(503)
      expect(await govde(r)).toEqual({ error: 'rate_limit_unavailable' })
      expect(yazimlar()).toHaveLength(0)
    } finally {
      if (asil) fetchSahte.mockImplementation(asil)
    }
    expect((await isleyici(gonder(teklifA()))).status, 'damga geri alınmadı').toBe(200)
  })

  it('IPv6 /56 kaba kova: aynı /56 içindeki 31 farklı /64 saatte 30 ile sınırlı; farklı /56 ve IPv4 etkilenmez', async () => {
    const kisi = (i: number, ip: string) =>
      isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: `b${i}@musteri-ornek.test`, telefon: `0534 000 ${String(i).padStart(4, '0')}` } }), { 'cf-connecting-ip': ip }))
    for (let i = 0; i < 30; i++) expect((await kisi(i, `2001:db8:cafe:${i}::1`)).status, `istek ${i}`).toBe(200)
    expect((await kisi(30, '2001:db8:cafe:1e::1')).status).toBe(429)
    expect((await kisi(31, '2001:db8:cafe:100::1')).status, 'farklı /56').toBe(200)
    expect((await kisi(32, '198.51.100.9')).status, 'IPv4').toBe(200)
    expect(rpcAnahtarlari.filter((k) => k.startsWith('satis-talep-ip56:'))).toHaveLength(32)
  })

  it('geri arama /56 kaba kovası AYRI anahtarda (geri-ip56) ve aynı sınıra tabi', async () => {
    const kisi = (i: number) =>
      isleyici(gonder({ ...geriGovde(i), iletisim: { ad: `K${i}`, telefon: `0535 000 ${String(i).padStart(4, '0')}` } }, { 'cf-connecting-ip': `2001:db8:beef:${i}::1` }))
    for (let i = 0; i < 30; i++) expect((await kisi(i)).status, `istek ${i}`).toBe(200)
    expect((await kisi(30)).status).toBe(429)
    expect(rpcAnahtarlari.some((k) => k.startsWith('satis-talep-geri-ip56:'))).toBe(true)
    expect(rpcAnahtarlari.some((k) => k.startsWith('satis-talep-ip56:'))).toBe(false)
  })

  it('kiracı tavanı farklı IP, e-posta ve telefonla aşılamaz: tavandaki kayıt, kişi sayaçları temiz olsa da 429', async () => {
    let kabul = 0
    sayac.set(KIRACI_TEKLIF, 198)
    for (let i = 0; i < 5; i++) {
      const r = await isleyici(
        gonder(teklifA({ iletisim: { ad: AD, eposta: `t${i}@musteri-ornek.test`, telefon: `0532 777 00 ${String(i).padStart(2, '0')}` } }), {
          'cf-connecting-ip': `2001:db8:${i}::1`,
        }),
      )
      if (r.status === 200) kabul += 1
    }
    expect(kabul).toBe(2)
  })

  it('IPv6: aynı /64 içindeki her adres TEK IP kovasını paylaşır; farklı /64 ayrı kova; IPv4-eşlenmiş IPv4 ile aynı kova', async () => {
    const ipKovasi = async (ip: string) => {
      rpcAnahtarlari.length = 0
      await isleyici(gonder(teklifA({ iletisim: { ad: AD, eposta: `${Math.random()}@o.test` } }), { 'cf-connecting-ip': ip }))
      return rpcAnahtarlari.find((k) => k.startsWith('satis-talep-ip:'))
    }
    const a = await ipKovasi('2001:db8:aaaa:1::1')
    expect(a).toBeDefined()
    expect(await ipKovasi('2001:db8:aaaa:1:ffff:ffff:ffff:ffff')).toBe(a)
    expect(await ipKovasi('2001:db8:aaaa:2::1')).not.toBe(a)
    const v4 = await ipKovasi('192.0.2.1')
    expect(await ipKovasi('::ffff:192.0.2.1')).toBe(v4)
    expect(await ipKovasi('::ffff:c000:201')).toBe(v4)
  })

  it('IPv6 /64: 11 farklı /64 son eki ile IP sınırı aşılır (tek blok = tek kova)', async () => {
    for (let i = 0; i < 10; i++) {
      const r = await isleyici(
        gonder(teklifA({ iletisim: { ad: AD, eposta: `s${i}@musteri-ornek.test`, telefon: `0532 888 00 ${String(i).padStart(2, '0')}` } }), {
          'cf-connecting-ip': `2001:db8:cafe:1:${i.toString(16)}::${i + 1}`,
        }),
      )
      expect(r.status, `istek ${i}`).toBe(200)
    }
    const r = await isleyici(
      gonder(teklifA({ iletisim: { ad: AD, eposta: 's99@musteri-ornek.test', telefon: '0532 888 00 99' } }), { 'cf-connecting-ip': '2001:db8:cafe:1:ffff::1' }),
    )
    expect(r.status).toBe(429)
  })

  it('sayaç anahtarları HAM e-posta, telefon, IP, ad içermez', async () => {
    await isleyici(gonder(teklifA()))
    expect(rpcAnahtarlari.length).toBeGreaterThanOrEqual(4)
    for (const k of rpcAnahtarlari) {
      for (const sizinti of ['ayse', 'musteri-ornek', '5321234567', '0532', '203.0.113', 'Gizlisoyad']) {
        expect(k, `${k} → ${sizinti}`).not.toContain(sizinti)
      }
    }
    expect(rpcAnahtarlari.some((k) => k.startsWith('satis-talep-idem:'))).toBe(true)
  })
})

describe('satis-talep-guest · bildirim (yalnız satıcıya, talebi düşürmez)', () => {
  it('commit sonrası satıcıya gider: alıcı yalnız ayardaki adres, Idempotency-Key talep kimliği, müşteri adresi to içinde YOK', async () => {
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
    expect(resendCagrilari).toHaveLength(1)
    const { govde: g, basliklar } = resendCagrilari[0]
    expect(g.to).toEqual(['satis@venthub.test'])
    expect(JSON.stringify(g.to)).not.toContain('musteri-ornek')
    expect(basliklar['Idempotency-Key']).toBe(`satis-talep-ic/${TALEP_ID}`)
    expect(g.from).toBe('VentHub <info@venthub.test>')
    const durum = guncellemeler()
    expect(durum).toHaveLength(1)
    expect(durum[0].tablo).toBe('satis_talep')
    expect(durum[0].yuk).toEqual({ bildirim_durumu: 'gitti' })
    // INSERT sırası: yazım bildirimden ÖNCE
    const ins = sorgular.findIndex((s) => s.islem === 'insert')
    const upd = sorgular.findIndex((s) => s.islem === 'update')
    expect(ins).toBeGreaterThanOrEqual(0)
    expect(upd).toBeGreaterThan(ins)
  })

  it('serbest metin HTML kaçışlı: ad, ihtiyaç ve ürün notu etiket taşımaz', async () => {
    await isleyici(
      gonder({
        tur: 'teklif',
        yol: 'b',
        iletisim: { ad: '<script>alert(1)</script>', eposta: EPOSTA },
        ihtiyac: '<img src=x onerror=alert(1)>',
        kvkkOnay: true,
        kvkkAydinlatmaSurumu: 'v1',
      }),
    )
    const html = String(resendCagrilari[0].govde.html)
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  it('Resend 500: talep YİNE de kayıtlı ve 200 döner, bildirim_durumu hata', async () => {
    resendDurumu = 500
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(200)
    expect(yazimlar()).toHaveLength(1)
    expect(guncellemeler()[0].yuk).toEqual({ bildirim_durumu: 'hata' })
  })

  it('Resend ağ hatası (fetch fırlatır): talep YİNE de kayıtlı, 200, bildirim_durumu hata', async () => {
    resendAg = true
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(200)
    expect(yazimlar()).toHaveLength(1)
    expect(guncellemeler()[0].yuk).toEqual({ bildirim_durumu: 'hata' })
  })

  it('alıcı ayarı yok / geçersiz (virgüllü liste dahil): e-posta gitmez, durum hata, talep kayıtlı', async () => {
    for (const alici of [undefined, '', 'yok', 'a@b.co, kotu@x.co', 'a@b.co;kotu@x.co']) {
      resendCagrilari = []
      sorgular = []
      sayac.clear()
      ayarSonucu = { data: { deger: { talep_saklama_ay: 24, ...(alici === undefined ? {} : { bildirim_eposta: alici }) } }, error: null }
      const r = await isleyici(gonder(teklifA()))
      expect(r.status, String(alici)).toBe(200)
      expect(resendCagrilari, String(alici)).toHaveLength(0)
      expect(guncellemeler()[0].yuk, String(alici)).toEqual({ bildirim_durumu: 'hata' })
    }
  })

  it('RESEND_API_KEY yok: durum hata, talep kayıtlı', async () => {
    delete ORTAM.RESEND_API_KEY
    expect((await isleyici(gonder(teklifA()))).status).toBe(200)
    expect(resendCagrilari).toHaveLength(0)
    expect(guncellemeler()[0].yuk).toEqual({ bildirim_durumu: 'hata' })
  })

  it('kiracı başına saatte 30 tavan: otuz birinci bildirim atlanır (ayrı anahtar), talep kayıtlı', async () => {
    sayac.set(`satis-talep-bildirim-kiraci:${TENANT}`, 30)
    const r = await isleyici(gonder(teklifA()))
    expect(r.status).toBe(200)
    expect(resendCagrilari).toHaveLength(0)
    expect(guncellemeler()[0].yuk).toEqual({ bildirim_durumu: 'hata' })
    expect(rpcAnahtarlari).toContain(`satis-talep-bildirim-kiraci:${TENANT}`)
  })

  it('uç yalnız bildirim_durumu günceller: başka UPDATE yok', async () => {
    await isleyici(gonder(teklifA()))
    for (const u of guncellemeler()) expect(Object.keys(u.yuk ?? {})).toEqual(['bildirim_durumu'])
  })
})

describe('satis-talep-guest · ticari ileti izni kanıtı (STS-81)', () => {
  const IZIN = { pazarlamaIzni: true, pazarlamaIzniMetinSurumu: '2026-12-24', pazarlamaIzniDil: 'en' }
  const KOLONLAR = ['pazarlama_izni', 'pazarlama_izni_at', 'pazarlama_izni_metin_surumu', 'pazarlama_izni_dil', 'pazarlama_izni_geri_alindi_at']

  it('izin true + geçerli sürüm + dil: INSERT dört alanı dolu taşır; zaman sunucu saati ve KVKK onay zamanıyla AYNI an', async () => {
    const r = await isleyici(gonder(teklifA(IZIN)))
    expect(r.status).toBe(200)
    const y = yazimlar()[0].yuk as Satir
    expect(y.pazarlama_izni).toBe(true)
    expect(y.pazarlama_izni_metin_surumu).toBe('2026-12-24')
    expect(y.pazarlama_izni_dil).toBe('en')
    expect(y.pazarlama_izni_at).toBe(y.kvkk_onay_zamani)
    expect(Math.abs(Date.now() - Date.parse(String(y.pazarlama_izni_at)))).toBeLessThan(5000)
    // geri alma kolonu uçtan ASLA yazılmaz
    expect(Object.hasOwn(y, 'pazarlama_izni_geri_alindi_at')).toBe(false)
  })

  it('izin yok ya da false: INSERT nesnesinde pazarlama kolonlarının HİÇBİRİ yok (uç migration öncesi de çalışır)', async () => {
    const ekler: Array<Record<string, unknown>> = [
      {},
      { pazarlamaIzni: false },
      { pazarlamaIzni: false, pazarlamaIzniMetinSurumu: '2026-12-24', pazarlamaIzniDil: 'tr' },
      { pazarlamaIzniMetinSurumu: '2026-12-24', pazarlamaIzniDil: 'tr' },
    ]
    for (const ek of ekler) {
      sorgular = []
      sayac.clear()
      const r = await isleyici(gonder(teklifA(ek)))
      expect(r.status, JSON.stringify(ek)).toBe(200)
      const y = yazimlar()[0].yuk as Satir
      for (const kolon of KOLONLAR) expect(Object.hasOwn(y, kolon), `${kolon} ${JSON.stringify(ek)}`).toBe(false)
    }
  })

  it('izin "true" dizgesi ya da 1: izin SAYILMAZ, talep yazılır, kolon yok', async () => {
    for (const deger of ['true', 1]) {
      sorgular = []
      sayac.clear()
      const r = await isleyici(gonder(teklifA({ ...IZIN, pazarlamaIzni: deger })))
      expect(r.status, JSON.stringify(deger)).toBe(200)
      const y = yazimlar()[0].yuk as Satir
      for (const kolon of KOLONLAR) expect(Object.hasOwn(y, kolon)).toBe(false)
    }
  })

  it('izin true + bilinmeyen / eksik sürüm: 400 pazarlama_izni_gecersiz, INSERT çağrısı 0', async () => {
    for (const ek of [{ ...IZIN, pazarlamaIzniMetinSurumu: '2026-12-23' }, { ...IZIN, pazarlamaIzniMetinSurumu: undefined }, { ...IZIN, pazarlamaIzniMetinSurumu: 20261224 }]) {
      const r = await isleyici(gonder(teklifA(ek)))
      expect(r.status).toBe(400)
      expect(await govde(r)).toEqual({ error: 'pazarlama_izni_gecersiz' })
    }
    expect(yazimlar()).toHaveLength(0)
  })

  it('izin true + dil de / boş / eksik: 400 pazarlama_izni_gecersiz, INSERT çağrısı 0', async () => {
    for (const ek of [{ ...IZIN, pazarlamaIzniDil: 'de' }, { ...IZIN, pazarlamaIzniDil: '' }, { ...IZIN, pazarlamaIzniDil: undefined }]) {
      const r = await isleyici(gonder(teklifA(ek)))
      expect(r.status).toBe(400)
      expect(await govde(r)).toEqual({ error: 'pazarlama_izni_gecersiz' })
    }
    expect(yazimlar()).toHaveLength(0)
  })

  it('geçersiz izin reddi kiracı bütçesini ve idempotency damgasını tüketmez; düzeltilmiş aynı talep geçer', async () => {
    expect((await isleyici(gonder(teklifA({ ...IZIN, pazarlamaIzniDil: 'de' })))).status).toBe(400)
    expect(rpcAnahtarlari).toHaveLength(0)
    expect((await isleyici(gonder(teklifA(IZIN)))).status).toBe(200)
  })

  it('istemci zamanı gönderilse de yok sayılır: izin zamanı sunucu saatidir', async () => {
    const r = await isleyici(gonder(teklifA({ ...IZIN, pazarlamaIzniAt: '1999-01-01T00:00:00.000Z', pazarlama_izni_at: '1999-01-01T00:00:00.000Z', pazarlamaIzniGeriAlindiAt: '1999-01-01T00:00:00.000Z' })))
    expect(r.status).toBe(200)
    const y = yazimlar()[0].yuk as Satir
    expect(String(y.pazarlama_izni_at)).not.toContain('1999')
    expect(JSON.stringify(y)).not.toContain('1999')
    expect(Object.hasOwn(y, 'pazarlama_izni_geri_alindi_at')).toBe(false)
  })

  it('izin değeri ve dili log satırına girmez (yeni log satırı yok)', async () => {
    insertSonucu = { data: null, error: { code: '23514' } }
    await isleyici(gonder(teklifA(IZIN)))
    expect(logSatirlari.length).toBeGreaterThan(0)
    for (const satir of logSatirlari) {
      expect(satir).not.toContain('pazarlama')
      expect(satir).not.toContain('2026-12-24')
    }
  })
})

describe('satis-talep-guest · kişisel veri loglanmaz', () => {
  it('hata yollarında bile ad, e-posta, telefon, serbest metin log satırına girmez', async () => {
    const gizli = ['Gizlisoyad', 'ayse.yilmaz', 'musteri-ornek', '0532 123 45 67', '5321234567', 'Mutfak sirri']
    const senaryolar: Array<() => Promise<Response>> = [
      async () => {
        insertSonucu = { data: null, error: { code: '23514' } }
        return isleyici(gonder(teklifA({ ihtiyac: 'Mutfak sirri' })))
      },
      async () => {
        insertSonucu = { data: null, error: { code: '42P01' } }
        return isleyici(gonder(teklifA({ ihtiyac: 'Mutfak sirri' })))
      },
      async () => {
        rpcBozuk = true
        return isleyici(gonder(teklifA({ ihtiyac: 'Mutfak sirri' })))
      },
      async () => {
        resendDurumu = 500
        return isleyici(gonder(teklifA({ ihtiyac: 'Mutfak sirri' })))
      },
      async () => {
        katalogSonucu = { data: null, error: { code: '57014' } }
        return isleyici(gonder(teklifA({ ihtiyac: 'Mutfak sirri' })))
      },
    ]
    for (const s of senaryolar) {
      sayac.clear()
      insertSonucu = { data: { id: TALEP_ID }, error: null }
      katalogSonucu = KATALOG_TAMAM
      rpcBozuk = false
      resendDurumu = 200
      await s()
    }
    expect(logSatirlari.length).toBeGreaterThan(0)
    for (const satir of logSatirlari) {
      for (const g of gizli) expect(satir, `log satırı kişisel veri taşıyor: ${g}`).not.toContain(g)
    }
  })
})
