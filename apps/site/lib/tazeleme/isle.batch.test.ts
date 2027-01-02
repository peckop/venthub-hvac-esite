// @vitest-environment node
import { createHmac, randomBytes, randomUUID } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { etiket } from './etiket'
import { imzaTekrarKumesiniSifirla, imzaUret } from './imza'
import { BATCH_OLAY_SINIRI, webhookIsle, type IsleBagimliligi, type IsleGirdisi } from './isle'
import type { OlaySonucu } from './olay'

/**
 * INV-YENI-SITE-TAZELEME-8 (ALT-313 P1) · tazeleme ucunun TOPLU (BATCH) olay sözleşmesi. Tek olay biçiminin testleri
 * `isle.test.ts`'tedir ve değişmeden yeşil kalır (regresyon); burada yalnız BATCH zarfı ve tek olayla birlikte yaşaması.
 *
 * Sözleşme: `{ event_id, type: 'BATCH', events: [{ ref, surum, type, table, schema, record, old_record }] }`. İmza ve tekrar
 * koruması ZARF başına bir kez (kök `event_id`); iç olayların kimliği yok. Her iç olay mevcut `tazelemeKarari`'ndan geçer,
 * etiketler parça içinde tekilleştirilir (güçlü profil kazanır), `revalidateTag` her tekil etiket için bir kez çağrılır.
 * Yanıtta her olay kendi sınıfıyla döner; tek kötü olay parçayı düşürmez.
 *
 * Test sırrı her koşuda üretilir (depoya sır yazılmaz); tek istisna çapraz imza vektörüdür: SQL tarafıyla bayt bayt aynı
 * olduğu kanıtlanacağı için SABİT olmak zorundadır ve açıkça sahte bir değerdir (bkz. son `describe`).
 */

const KIRACI = randomUUID()
const SIR = randomBytes(24).toString('hex')
const SIMDI_MS = 1_800_000_000_000

type Kayit = Record<string, unknown>

interface IcOlay {
  ref: string | number
  surum: number
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  table: string
  schema: string
  record: Kayit | null
  old_record: Kayit | null
}

function icOlay(ek: Partial<IcOlay> & { table: string }): IcOlay {
  return { ref: 1, surum: 1, type: 'INSERT', schema: 'public', record: null, old_record: null, ...ek }
}

function fiyatOlayi(modelId: string, ek: Partial<IcOlay> = {}): IcOlay {
  return icOlay({
    table: 'katalog_model_fiyat',
    record: { id: randomUUID(), tenant_id: KIRACI, model_id: modelId, net: 10 },
    ...ek,
  })
}

function modelKaydi(ek: Kayit = {}): Kayit {
  return {
    id: randomUUID(),
    tenant_id: KIRACI,
    sku: 'VRT-17160',
    slug_tr: 'lineo-100-quiet',
    slug_en: 'lineo-100-quiet-en',
    durum: 'yayinda',
    teklif_modu: false,
    kdv_orani: 20,
    ad_tr: 'Lineo',
    ...ek,
  }
}

/** Yalnız içerik değişir (ad): profil `max`; adres ve yayın durumu aynı. */
function icerikGuncelleme(ek: Partial<IcOlay> = {}): IcOlay {
  const eski = modelKaydi()
  return icOlay({ table: 'katalog_model', type: 'UPDATE', record: { ...eski, ad_tr: 'Yeni ad' }, old_record: eski, ...ek })
}

/** Görsel satırı: model FK'sı + `urun` listesi; INSERT olduğu için `anlik`. Liste etiketi `icerikGuncelleme` ile ÇAKIŞIR. */
function gorselEkle(modelId: string, ek: Partial<IcOlay> = {}): IcOlay {
  return icOlay({
    table: 'katalog_model_gorsel',
    record: { id: randomUUID(), tenant_id: KIRACI, model_id: modelId },
    ...ek,
  })
}

function batchGovde(olaylar: readonly unknown[], ek: Record<string, unknown> = {}): string {
  return JSON.stringify({ event_id: randomUUID(), type: 'BATCH', events: olaylar, ...ek })
}

function imzala(sir: string, zamanSn: string, ham: string): string {
  return createHmac('sha256', sir).update(`${zamanSn}.${ham}`).digest('hex')
}

function girdi(ham: string, ek: { zamanMs?: number; sir?: string; secrets?: readonly string[] } = {}): IsleGirdisi {
  const zamanMs = ek.zamanMs ?? SIMDI_MS
  const zamanSn = String(Math.floor(zamanMs / 1000))
  return {
    hamGovde: ham,
    zamanSn,
    imza: imzala(ek.sir ?? SIR, zamanSn, ham),
    secrets: ek.secrets ?? [SIR],
    simdiMs: SIMDI_MS,
  }
}

interface Duzenek {
  bag: IsleBagimliligi
  olayTuket: ReturnType<typeof vi.fn>
  tazele: ReturnType<typeof vi.fn>
}

function duzenek(olay: OlaySonucu = 'yeni'): Duzenek {
  const olayTuket = vi.fn(async () => olay)
  const tazele = vi.fn()
  return { bag: { olayTuket, tazele }, olayTuket, tazele }
}

/** Gerçek RPC gibi davranan sahte: kimlik KÖK `event_id`'dir; aynı kimlik ikinci kez gelirse 'tekrar' (örnekler arası ortak). */
function kaliciDuzenek(): Duzenek {
  const gorulen = new Set<string>()
  const olayTuket = vi.fn(async (a: { hamGovde: string }): Promise<OlaySonucu> => {
    const kimlik = (JSON.parse(a.hamGovde) as { event_id: string }).event_id
    if (gorulen.has(kimlik)) return 'tekrar'
    gorulen.add(kimlik)
    return 'yeni'
  })
  const tazele = vi.fn()
  return { bag: { olayTuket, tazele }, olayTuket, tazele }
}

function cagrilar(d: Duzenek): Array<[string, string]> {
  return d.tazele.mock.calls.map((c) => [String(c[0]), String(c[1])])
}

let stderr: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  imzaTekrarKumesiniSifirla()
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(() => {
  stderr.mockRestore()
})

describe('BATCH mutlu yol: iki tablo, etiket tekilleştirme, güçlü profil', () => {
  const M1 = randomUUID()
  const M2 = randomUUID()

  it('aynı etiket birden çok olaydan gelse de revalidateTag her tekil etiket için BİR kez çağrılır', async () => {
    const d = duzenek()
    const ham = batchGovde([
      fiyatOlayi(M1, { ref: 1 }),
      fiyatOlayi(M1, { ref: 2, type: 'UPDATE' }), // aynı model: aynı iki fiyat etiketi
      icerikGuncelleme({ ref: 3 }),
      gorselEkle(M2, { ref: 4 }),
    ])
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc.durum).toBe(200)

    const etiketler = cagrilar(d).map(([e]) => e)
    expect(new Set(etiketler).size, 'tekrarlı revalidateTag çağrısı').toBe(etiketler.length)
    const beklenen = [
      etiket.fiyat(KIRACI, 'tr', M1),
      etiket.fiyat(KIRACI, 'en', M1),
      etiket.sayfa(KIRACI, 'tr', '/tr/urunler/lineo-100-quiet-p-vrt-17160'),
      etiket.sayfa(KIRACI, 'en', '/en/products/lineo-100-quiet-en-p-vrt-17160'),
      etiket.liste(KIRACI, 'tr', 'urun'),
      etiket.liste(KIRACI, 'en', 'urun'),
      etiket.gorsel(KIRACI, 'tr', M2),
      etiket.gorsel(KIRACI, 'en', M2),
    ]
    expect([...etiketler].sort()).toEqual([...beklenen].sort())
  })

  it('başarılı tazeleme günlüğe tek satır: tablo dağılımı ve anlık etiket sayısı (URN-436: önbellek neden düştü); kayıt içeriği yok', async () => {
    const d = duzenek()
    const ham = batchGovde([fiyatOlayi(M1, { ref: 1 }), fiyatOlayi(M1, { ref: 2, type: 'UPDATE' }), gorselEkle(M2, { ref: 4 })])
    await webhookIsle(girdi(ham), d.bag)
    const satirlar = (stderr.mock.calls as unknown[][]).map((c): Record<string, unknown> => JSON.parse(String(c[0])) as Record<string, unknown>)
    const satir = satirlar.find((k) => k.olay === 'webhook-batch-tazelendi')
    expect(satir).toBeDefined()
    expect(satir?.tablolar).toEqual({ katalog_model_fiyat: 2, katalog_model_gorsel: 1 })
    expect(satir?.etiketSayisi).toBe(cagrilar(d).length)
    expect(typeof satir?.anlikEtiketSayisi).toBe('number')
    expect(JSON.stringify(satir)).not.toContain(M1)
  })

  it('yanıt: olay başına kendi etiket sayısı, toplam TEKİL etiket sayısı (revalidateTag çağrı sayısı)', async () => {
    const d = duzenek()
    const ham = batchGovde([
      fiyatOlayi(M1, { ref: 101, surum: 7 }),
      fiyatOlayi(M1, { ref: 'k-102', surum: 8, type: 'UPDATE' }),
      icerikGuncelleme({ ref: 103, surum: 9 }),
      gorselEkle(M2, { ref: 104, surum: 10 }),
    ])
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc.govde).toEqual({
      revalidated: true,
      sonuclar: [
        { ref: 101, surum: 7, sonuc: 'tazelendi', etiket_sayisi: 2 },
        { ref: 'k-102', surum: 8, sonuc: 'tazelendi', etiket_sayisi: 2 },
        { ref: 103, surum: 9, sonuc: 'tazelendi', etiket_sayisi: 4 },
        { ref: 104, surum: 10, sonuc: 'tazelendi', etiket_sayisi: 4 },
      ],
      etiket_sayisi_toplam: 8, // olay başına toplam 12; liste ×2 ve fiyat ×2 çakışır
    })
    expect(d.tazele).toHaveBeenCalledTimes(8)
  })

  it.each([
    ['içerik olayı önce (max), görsel olayı sonra (anlik)', false],
    ['görsel olayı önce (anlik), içerik olayı sonra (max)', true],
  ])('aynı etiket hem anlık hem gecikmeli istenirse GÜÇLÜ (anlik) profil kazanır, sıradan bağımsız: %s', async (_ad, gorselOnce) => {
    const d = duzenek()
    const icerik = icerikGuncelleme({ ref: 1 })
    const gorsel = gorselEkle(M2, { ref: 2 })
    const ham = batchGovde(gorselOnce ? [gorsel, icerik] : [icerik, gorsel])
    expect((await webhookIsle(girdi(ham), d.bag)).durum).toBe(200)

    const profiller = new Map(cagrilar(d))
    // Çakışan liste etiketleri: içerik olayı `max`, görsel olayı `anlik` ister -> `anlik`.
    expect(profiller.get(etiket.liste(KIRACI, 'tr', 'urun'))).toBe('anlik')
    expect(profiller.get(etiket.liste(KIRACI, 'en', 'urun'))).toBe('anlik')
    // Çakışmayan etiket kendi profilinde kalır: içerik sayfası `max`, görsel çocuğu `anlik`.
    expect(profiller.get(etiket.sayfa(KIRACI, 'tr', '/tr/urunler/lineo-100-quiet-p-vrt-17160'))).toBe('max')
    expect(profiller.get(etiket.gorsel(KIRACI, 'tr', M2))).toBe('anlik')
  })

  it('tek olaylık BATCH de geçerlidir ve tek olay yoluyla AYNI etiketleri çeker', async () => {
    const tek = fiyatOlayi(M1)
    const batch = duzenek()
    await webhookIsle(girdi(batchGovde([tek])), batch.bag)
    const eski = duzenek()
    await webhookIsle(
      girdi(JSON.stringify({ event_id: randomUUID(), type: tek.type, table: tek.table, record: tek.record, old_record: null })),
      eski.bag,
    )
    expect(cagrilar(batch)).toEqual(cagrilar(eski))
  })
})

describe('BATCH karışık parça: tek kötü olay parçayı düşürmez', () => {
  it('kiraci-yok, eslesme-yok, kayit-yok, ilgisiz bir arada: parça 200, her olay kendi sınıfıyla, iyi olaylar tazelenir', async () => {
    const M3 = randomUUID()
    const M4 = randomUUID()
    const d = duzenek()
    const ham = batchGovde([
      fiyatOlayi(M3, { ref: 11, surum: 3 }),
      icOlay({ ref: 'q-12', surum: 4, table: 'katalog_model', record: { id: randomUUID(), sku: 'X' } }), // kiracı yok
      icOlay({ ref: 13, surum: 5, table: 'products', record: { id: 'p1', tenant_id: KIRACI } }), // tanınmayan tablo
      icOlay({ ref: 14, surum: 6, table: 'katalog_model_fiyat', record: null, old_record: null }), // iki görüntü de yok
      icOlay({ ref: 15, surum: 7, table: 'site_settings', record: { key: 'baska_anahtar', value: 'x' } }), // süzgeç dışı
      fiyatOlayi(M4, { ref: 16, surum: 8 }), // kötü olaylardan SONRA: erken dönüş olsaydı hiç görülmezdi
    ])
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc.durum).toBe(200)
    expect(sonuc.govde).toEqual({
      revalidated: true,
      sonuclar: [
        { ref: 11, surum: 3, sonuc: 'tazelendi', etiket_sayisi: 2 },
        { ref: 'q-12', surum: 4, sonuc: 'kiraci-yok', etiket_sayisi: 0 },
        { ref: 13, surum: 5, sonuc: 'eslesme-yok', etiket_sayisi: 0 },
        { ref: 14, surum: 6, sonuc: 'kayit-yok', etiket_sayisi: 0 },
        { ref: 15, surum: 7, sonuc: 'ilgisiz', etiket_sayisi: 0 },
        { ref: 16, surum: 8, sonuc: 'tazelendi', etiket_sayisi: 2 },
      ],
      etiket_sayisi_toplam: 4,
    })
    expect(d.olayTuket).toHaveBeenCalledTimes(1)
    expect(cagrilar(d).map(([e]) => e).sort()).toEqual(
      [
        etiket.fiyat(KIRACI, 'tr', M3),
        etiket.fiyat(KIRACI, 'en', M3),
        etiket.fiyat(KIRACI, 'tr', M4),
        etiket.fiyat(KIRACI, 'en', M4),
      ].sort(),
    )
  })

  it('kiracısız olay günlüğe `webhook-kiraci-yok` olarak (ref ve tabloyla) yazılır; yanıt gövdesine sızmaz', async () => {
    const d = duzenek()
    const ham = batchGovde([icOlay({ ref: 77, table: 'katalog_model', record: { id: randomUUID(), sku: 'X' } })])
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    const gunlukMetni = JSON.stringify(stderr.mock.calls)
    expect(gunlukMetni).toContain('webhook-kiraci-yok')
    expect(gunlukMetni).toContain('katalog_model')
    expect(JSON.stringify(sonuc.govde)).not.toContain('Missing tenant_id')
  })

  it('hiçbir olay tazelenmediyse revalidated:false, etiket_sayisi_toplam:0, hiçbir revalidateTag çağrısı yok', async () => {
    const d = duzenek()
    const ham = batchGovde([icOlay({ ref: 1, table: 'products', record: { id: 'p', tenant_id: KIRACI } })])
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc).toEqual({
      durum: 200,
      govde: {
        revalidated: false,
        sonuclar: [{ ref: 1, surum: 1, sonuc: 'eslesme-yok', etiket_sayisi: 0 }],
        etiket_sayisi_toplam: 0,
      },
    })
    expect(d.tazele).not.toHaveBeenCalled()
  })

  it('bir etiket tazelenemezse (revalidateTag fırlatır) kalan etiketler yine denenir, yanıt 500 Internal error', async () => {
    const d = duzenek()
    d.tazele.mockImplementationOnce(() => {
      throw new Error('iç ayrıntı: parola=hunter2')
    })
    const ham = batchGovde([fiyatOlayi(randomUUID(), { ref: 1 }), fiyatOlayi(randomUUID(), { ref: 2 })])
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc).toEqual({ durum: 500, govde: { error: 'Internal error' } })
    expect(d.tazele).toHaveBeenCalledTimes(4) // ilk çağrı fırlattı; kalan üçü yine denendi
    expect(JSON.stringify(stderr.mock.calls)).toContain('webhook-ic-hata')
  })
})

describe('BATCH zarf doğrulaması: şema, olay sayısı (zarf bozuksa mevcut kodlar)', () => {
  async function gecersiz(ham: string): Promise<void> {
    const d = duzenek()
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc, ham.slice(0, 120)).toEqual({ durum: 400, govde: { error: 'Invalid payload' } })
    expect(d.olayTuket).not.toHaveBeenCalled()
    expect(d.tazele).not.toHaveBeenCalled()
  }

  it('boş events 400, olay kimliği TÜKETİLMEZ', async () => {
    await gecersiz(batchGovde([]))
  })

  it('events yok ya da dizi değilse 400', async () => {
    await gecersiz(JSON.stringify({ event_id: randomUUID(), type: 'BATCH' }))
    await gecersiz(JSON.stringify({ event_id: randomUUID(), type: 'BATCH', events: 'x' }))
    await gecersiz(JSON.stringify({ event_id: randomUUID(), type: 'BATCH', events: { 0: {} } }))
  })

  it('iç olay şeması bozuksa (tür, tablo, ref, surum, kayıt) bütün parça 400', async () => {
    const iyi = fiyatOlayi(randomUUID())
    for (const bozuk of [
      { ...iyi, type: 'TRUNCATE' },
      { ...iyi, type: 'BATCH' }, // iç içe BATCH yok
      { ...iyi, table: '' },
      { ...iyi, table: 5 },
      { ...iyi, ref: undefined },
      { ...iyi, ref: null },
      { ...iyi, ref: '' },
      { ...iyi, surum: '3' },
      { ...iyi, surum: undefined },
      { ...iyi, record: 'x' },
    ]) {
      await gecersiz(batchGovde([iyi, bozuk]))
    }
  })

  it('olay sayısı sınırı: tam sınırdaki (500) parça kabul edilir', async () => {
    expect(BATCH_OLAY_SINIRI).toBe(500)
    const d = duzenek()
    const olaylar = Array.from({ length: BATCH_OLAY_SINIRI }, (_, i) =>
      icOlay({ ref: i, table: 'products', record: { id: 'p' } }),
    )
    const sonuc = await webhookIsle(girdi(batchGovde(olaylar)), d.bag)
    expect(sonuc.durum).toBe(200)
    expect((sonuc.govde.sonuclar as unknown[]).length).toBe(BATCH_OLAY_SINIRI)
    expect(d.olayTuket).toHaveBeenCalledTimes(1)
  })

  it('olay sayısı sınırı: 501 olay 413 Too many events, olay kimliği TÜKETİLMEZ, hiçbir etiket tazelenmez', async () => {
    const d = duzenek()
    const olaylar = Array.from({ length: BATCH_OLAY_SINIRI + 1 }, (_, i) => fiyatOlayi(randomUUID(), { ref: i }))
    const sonuc = await webhookIsle(girdi(batchGovde(olaylar)), d.bag)
    expect(sonuc).toEqual({ durum: 413, govde: { error: 'Too many events', azami: BATCH_OLAY_SINIRI } })
    expect(d.olayTuket).not.toHaveBeenCalled()
    expect(d.tazele).not.toHaveBeenCalled()
  })

  it('kök event_id yok ya da UUID değilse mevcut kod: 400 Missing event_id', async () => {
    for (const ek of [{ event_id: undefined }, { event_id: 'x' }, { event_id: 5 }]) {
      const d = duzenek()
      const sonuc = await webhookIsle(girdi(batchGovde([fiyatOlayi(randomUUID())], ek)), d.bag)
      expect(sonuc).toEqual({ durum: 400, govde: { error: 'Missing event_id' } })
      expect(d.olayTuket).not.toHaveBeenCalled()
    }
  })
})

describe('BATCH tekrar koruması: zarf başına BİR kez, kök event_id ile', () => {
  it('olay tüketimi parça başına bir kez, iç olay sayısından bağımsız; imza, zaman ve ham gövde AYNEN gider', async () => {
    const ham = batchGovde([fiyatOlayi(randomUUID(), { ref: 1 }), fiyatOlayi(randomUUID(), { ref: 2 }), fiyatOlayi(randomUUID(), { ref: 3 })])
    const g = girdi(ham)
    const d = duzenek()
    expect((await webhookIsle(g, d.bag)).durum).toBe(200)
    expect(d.olayTuket).toHaveBeenCalledTimes(1)
    expect(d.olayTuket).toHaveBeenCalledWith({ zamanSn: g.zamanSn, hamGovde: ham, imza: g.imza })
  })

  it('aynı BATCH ikinci kez gelirse (aynı örnek) 401; olay tüketimine tek kez gidilmiştir, ikinci istek hiçbir etiketi çekmez', async () => {
    const g = girdi(batchGovde([fiyatOlayi(randomUUID())]))
    const d = kaliciDuzenek()
    expect((await webhookIsle(g, d.bag)).durum).toBe(200)
    const ilkCagri = d.tazele.mock.calls.length
    const ikinci = await webhookIsle(g, d.bag)
    expect(ikinci).toEqual({ durum: 401, govde: { error: 'Unauthorized' } })
    expect(d.olayTuket).toHaveBeenCalledTimes(1)
    expect(d.tazele.mock.calls.length).toBe(ilkCagri)
  })

  it('aynı BATCH başka örneğe düşerse (bellek boş, imza farklı zaman damgasıyla yeniden üretilmiş) kalıcı olay tüketimi yakalar: 401', async () => {
    const ham = batchGovde([fiyatOlayi(randomUUID())])
    const d = kaliciDuzenek()
    expect((await webhookIsle(girdi(ham), d.bag)).durum).toBe(200)
    imzaTekrarKumesiniSifirla() // yeni sunucusuz örnek: bellek içi küme boş
    const sonuc = await webhookIsle(girdi(ham, { zamanMs: SIMDI_MS + 1_000 }), d.bag) // farklı imza, AYNI kök event_id
    expect(sonuc).toEqual({ durum: 401, govde: { error: 'Unauthorized' } })
    expect(d.olayTuket).toHaveBeenCalledTimes(2)
    const tazelenen = d.tazele.mock.calls.length
    expect(tazelenen).toBe(2) // yalnız ilk parçanın iki dili
  })

  it('DB imzayı reddederse 401, tazeleme yok', async () => {
    const d = duzenek('reddedildi')
    expect((await webhookIsle(girdi(batchGovde([fiyatOlayi(randomUUID())])), d.bag)).durum).toBe(401)
    expect(d.tazele).not.toHaveBeenCalled()
  })

  it('FAIL-CLOSED: olay tüketimine ulaşılamazsa 503, tazeleme yok', async () => {
    const d = duzenek('hata')
    const sonuc = await webhookIsle(girdi(batchGovde([fiyatOlayi(randomUUID())])), d.bag)
    expect(sonuc).toEqual({ durum: 503, govde: { error: 'Service Unavailable' } })
    expect(d.tazele).not.toHaveBeenCalled()
  })
})

describe('BATCH imza kapısı: imzasız ya da değiştirilmiş parça hiçbir şeyi tazelemez', () => {
  async function reddedilmeli(g: IsleGirdisi): Promise<void> {
    const d = duzenek()
    const sonuc = await webhookIsle(g, d.bag)
    expect(sonuc).toEqual({ durum: 401, govde: { error: 'Unauthorized' } })
    expect(d.tazele).not.toHaveBeenCalled()
    expect(d.olayTuket).not.toHaveBeenCalled()
  }

  it('yanlış sır, imzasız ve sır tanımsız (FAIL-CLOSED) 401', async () => {
    const ham = batchGovde([fiyatOlayi(randomUUID())])
    await reddedilmeli(girdi(ham, { sir: randomBytes(24).toString('hex') }))
    await reddedilmeli({ ...girdi(ham), imza: null })
    await reddedilmeli(girdi(ham, { secrets: [] }))
  })

  it('imza gövdeye bağlı: iç olay imzadan sonra değiştirilirse 401 (bir olayın tablosu, tür, kiracı)', async () => {
    const ham = batchGovde([fiyatOlayi(randomUUID())])
    await reddedilmeli({ ...girdi(ham), hamGovde: ham.replace('katalog_model_fiyat', 'katalog_model_stok') })
    await reddedilmeli({ ...girdi(ham), hamGovde: ham.replace('INSERT', 'DELETE') })
  })
})

describe('tek olay biçimi BATCH ile birlikte yaşar (regresyon)', () => {
  it('tek olay yanıtı eski şekli korur: revalidatedTags var, sonuclar YOK', async () => {
    const d = duzenek()
    const modelId = randomUUID()
    const ham = JSON.stringify({
      event_id: randomUUID(),
      type: 'INSERT',
      table: 'katalog_model_fiyat',
      record: { id: randomUUID(), tenant_id: KIRACI, model_id: modelId },
      old_record: null,
    })
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc.durum).toBe(200)
    expect(sonuc.govde).toMatchObject({
      revalidated: true,
      revalidatedTags: [
        { tag: etiket.fiyat(KIRACI, 'tr', modelId), profile: 'anlik' },
        { tag: etiket.fiyat(KIRACI, 'en', modelId), profile: 'anlik' },
      ],
    })
    expect(sonuc.govde).not.toHaveProperty('sonuclar')
  })

  it('ayrım `type` ile yapılır: type INSERT iken `events` alanı yok sayılır (tek olay), BATCH iken table/record yok sayılır', async () => {
    const modelId = randomUUID()
    const tek = duzenek()
    const tekHam = JSON.stringify({
      event_id: randomUUID(),
      type: 'INSERT',
      table: 'katalog_model_fiyat',
      record: { id: randomUUID(), tenant_id: KIRACI, model_id: modelId },
      old_record: null,
      events: [fiyatOlayi(randomUUID())],
    })
    expect((await webhookIsle(girdi(tekHam), tek.bag)).govde).toHaveProperty('revalidatedTags')
    expect(tek.tazele).toHaveBeenCalledTimes(2) // yalnız tek olayın iki dili

    const batch = duzenek()
    const batchHam = batchGovde([icOlay({ ref: 1, table: 'products', record: { id: 'p' } })], {
      table: 'katalog_model_fiyat',
      record: { tenant_id: KIRACI, model_id: modelId },
    })
    expect((await webhookIsle(girdi(batchHam), batch.bag)).govde).toHaveProperty('sonuclar')
    expect(batch.tazele).not.toHaveBeenCalled()
  })

  it('tek olay yolunda kiracısız olay HÂLÂ 400 Missing tenant_id (BATCH yalnız parça içinde yumuşar)', async () => {
    const d = duzenek()
    const ham = JSON.stringify({
      event_id: randomUUID(),
      type: 'INSERT',
      table: 'katalog_model',
      record: { id: randomUUID(), sku: 'X' },
      old_record: null,
    })
    expect(await webhookIsle(girdi(ham), d.bag)).toEqual({ durum: 400, govde: { error: 'Missing tenant_id' } })
  })

  it('bilinmeyen tür (BATCH yazımı hatalı) 400 Invalid payload', async () => {
    const d = duzenek()
    for (const tur of ['batch', 'BATCHES', 'TRUNCATE']) {
      const sonuc = await webhookIsle(girdi(batchGovde([fiyatOlayi(randomUUID())], { type: tur })), d.bag)
      expect(sonuc, tur).toEqual({ durum: 400, govde: { error: 'Invalid payload' } })
    }
    expect(d.olayTuket).not.toHaveBeenCalled()
  })
})

/**
 * SQL ↔ Node ÇAPRAZ İMZA VEKTÖRÜ (ALT-313 P1). Gönderici (Postgres, `pg_net` ile) zarfı şu ifadeyle imzalar:
 *
 *   encode(extensions.hmac(z || '.' || govde, 'sir', 'sha256'), 'hex')
 *   -- bkz. supabase/migrations/20261105090000_webhook_olay_tekillestirme.sql:152 (`zaman_sn || '.' || payload::text`)
 *
 * Aşağıdaki sabitler SQL'deki `z`, `govde` ve `'sir'` karşılığıdır. Beklenen hex Node'da (`createHmac`) hesaplandı ve
 * ayrıca `openssl dgst -sha256 -hmac` ile BAĞIMSIZ doğrulandı (iki gerçekleme aynı hex'i verdi; ALT-313 P1, 16 Aralık 2026).
 * SQL'e karşı koşulmadı: HMAC-SHA256 RFC 2104 standardıdır ve pgcrypto `hmac(text, text, 'sha256')` metni veritabanı
 * kodlamasında (UTF-8) bayta çevirir; vektörün gövdesi bilerek ASCII dışı karakter (Ş, ı, Ç) taşır ki UTF-8 sözleşmesi de
 * sabitlensin. Gönderici tarafı yazılırken aynı vektör `select encode(extensions.hmac('1800000000' || '.' || <govde>,
 * 'capraz-vektor-sahte-sir-test-icin', 'sha256'), 'hex')` ile bir kez de Postgres'te koşulmalıdır (P2'nin kabul ölçütü).
 *
 * ⚠ Sır AÇIKÇA SAHTEDİR (yalnız bu vektör için uydurulmuş, hiçbir ortamda tanımlı değildir); gerçek sır depoya yazılmaz.
 * ⚠ Gönderici, İMZALADIĞI METNİN AYNISINI göndermelidir: `jsonb` yeniden serileştirmesi anahtar sırasını ve boşlukları
 *   değiştirir; imza `payload::text` üzerinden hesaplanıp aynı metin gövde olarak yollanmalıdır (mevcut tetikteki gibi).
 */
describe('SQL-Node çapraz imza vektörü (sabit zaman + gövde + sır → sabit hex)', () => {
  const VEKTOR_ZAMAN_SN = '1800000000'
  const VEKTOR_SIR = 'capraz-vektor-sahte-sir-test-icin'
  const VEKTOR_GOVDE =
    '{"event_id":"3f2a9c1e-5b7d-4e8a-9c0b-1d2e3f4a5b6c","type":"BATCH","events":[{"ref":4101,"surum":2,"type":"UPDATE","table":"katalog_model","schema":"public","record":{"ad_tr":"Şık Çerçeve","sku":"VRT-17160"},"old_record":null}]}'
  const VEKTOR_IMZA = 'dba6b0595b6ebcd8024ddee2f247b2dffbe29f12bf1fbea0b364193e2060cfc1'

  it('imzaUret sabit vektörle birebir aynı hex\'i verir (biçim: HMAC-SHA256(sir, "<zaman>.<ham gövde>"), hex küçük harf)', () => {
    expect(imzaUret(VEKTOR_SIR, VEKTOR_ZAMAN_SN, VEKTOR_GOVDE)).toBe(VEKTOR_IMZA)
  })

  it('bağımsız createHmac ifadesi (imzaUret kullanılmadan) aynı hex\'i verir; gövde UTF-8 bayt uzunluğu da sabit', () => {
    const hex = createHmac('sha256', VEKTOR_SIR).update(`${VEKTOR_ZAMAN_SN}.${VEKTOR_GOVDE}`).digest('hex')
    expect(hex).toBe(VEKTOR_IMZA)
    // SQL karşılığı: octet_length(govde) = 231 (karakter sayısı 227: Ş, ı, Ç, ç ikişer bayt).
    expect(Buffer.byteLength(VEKTOR_GOVDE, 'utf8')).toBe(231)
  })

  it('uçtan uca: vektörün imzasıyla gelen BATCH zarfı kabul edilir (imza geçer, zarf tüketilir)', async () => {
    const d = duzenek()
    const sonuc = await webhookIsle(
      {
        hamGovde: VEKTOR_GOVDE,
        zamanSn: VEKTOR_ZAMAN_SN,
        imza: VEKTOR_IMZA,
        secrets: [VEKTOR_SIR],
        simdiMs: Number(VEKTOR_ZAMAN_SN) * 1000,
      },
      d.bag,
    )
    // Vektörün tek olayı kiracısız `katalog_model` UPDATE'idir: imza geçer, olay tüketilir, olay 'kiraci-yok' döner.
    expect(sonuc.durum).toBe(200)
    expect(sonuc.govde).toMatchObject({ sonuclar: [{ ref: 4101, surum: 2, sonuc: 'kiraci-yok' }] })
    expect(d.olayTuket).toHaveBeenCalledWith({ zamanSn: VEKTOR_ZAMAN_SN, hamGovde: VEKTOR_GOVDE, imza: VEKTOR_IMZA })
  })

  it('vektörün tek bayt farklı gövdesi ya da zamanı kabul edilmez', async () => {
    for (const ek of [{ hamGovde: VEKTOR_GOVDE.replace('Şık', 'Sık') }, { zamanSn: '1800000001' }]) {
      const d = duzenek()
      const sonuc = await webhookIsle(
        {
          hamGovde: VEKTOR_GOVDE,
          zamanSn: VEKTOR_ZAMAN_SN,
          imza: VEKTOR_IMZA,
          secrets: [VEKTOR_SIR],
          simdiMs: Number(VEKTOR_ZAMAN_SN) * 1000,
          ...ek,
        },
        d.bag,
      )
      expect(sonuc.durum, JSON.stringify(Object.keys(ek))).toBe(401)
    }
  })
})
