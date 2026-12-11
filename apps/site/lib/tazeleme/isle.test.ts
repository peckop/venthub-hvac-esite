// @vitest-environment node
import { createHmac, randomBytes, randomUUID } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { etiket } from './etiket'
import { imzaTekrarKumesiniSifirla } from './imza'
import { webhookIsle, type IsleBagimliligi, type IsleGirdisi } from './isle'
import type { OlaySonucu } from './olay'

/**
 * INV-YENI-SITE-TAZELEME-3 (ALT-261 parça H) · tazeleme ucunun karar akışı: imza, zaman penceresi, tekrar, fail-closed.
 * `src/__tests__/conformance/webhook-hmac-imza.test.ts` ve `webhook-auth-fail-closed.test.ts`'in karşılığı; DB ve Next yok.
 * Test sırrı her koşuda üretilir (depoya sır yazılmaz). İmza beklentisi `createHmac` ile ELLE kurulur, `imzaUret`
 * yeniden kullanılmaz: biçim sözleşmesi (`<zaman>.<ham gövde>`, hex, SHA-256) testin kendi ifadesidir.
 */

const KIRACI = randomUUID()
const SIR = randomBytes(24).toString('hex')
const SIR_NEXT = randomBytes(24).toString('hex')
const BASKA_SIR = randomBytes(24).toString('hex')
const SIMDI_MS = 1_800_000_000_000

function govde(ek: Record<string, unknown> = {}): string {
  return JSON.stringify({
    event_id: randomUUID(),
    type: 'INSERT',
    table: 'katalog_model_fiyat',
    record: { id: randomUUID(), tenant_id: KIRACI, model_id: randomUUID(), net: 1 },
    old_record: null,
    ...ek,
  })
}

function imzala(sir: string, zamanSn: string, ham: string): string {
  return createHmac('sha256', sir).update(`${zamanSn}.${ham}`).digest('hex')
}

function girdi(ham: string, ek: Partial<IsleGirdisi> & { sir?: string; zamanMs?: number } = {}): IsleGirdisi {
  const zamanMs = ek.zamanMs ?? SIMDI_MS
  const zamanSn = ek.zamanSn !== undefined ? ek.zamanSn : String(Math.floor(zamanMs / 1000))
  return {
    hamGovde: ham,
    zamanSn,
    imza: ek.imza !== undefined ? ek.imza : imzala(ek.sir ?? SIR, zamanSn ?? '', ham),
    secrets: ek.secrets ?? [SIR],
    simdiMs: ek.simdiMs ?? SIMDI_MS,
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

let stderr: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  imzaTekrarKumesiniSifirla()
  stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})

afterEach(() => {
  stderr.mockRestore()
})

describe('geçerli istek', () => {
  it('imza, zaman ve olay kimliği geçerliyse 200 döner ve etiketler profille tazelenir', async () => {
    const modelId = randomUUID()
    const ham = govde({ record: { id: randomUUID(), tenant_id: KIRACI, model_id: modelId } })
    const d = duzenek()
    const sonuc = await webhookIsle(girdi(ham), d.bag)
    expect(sonuc.durum).toBe(200)
    expect(sonuc.govde).toMatchObject({ revalidated: true, event: { table: 'katalog_model_fiyat', type: 'INSERT' } })
    expect(d.olayTuket).toHaveBeenCalledTimes(1)
    expect(d.tazele.mock.calls).toEqual([
      [etiket.fiyat(KIRACI, 'tr', modelId), 'anlik'],
      [etiket.fiyat(KIRACI, 'en', modelId), 'anlik'],
    ])
  })

  it('olay tüketimine imza, zaman ve ham gövde AYNEN gider (DB imzayı Vault sırrıyla yeniden doğrular)', async () => {
    const ham = govde()
    const g = girdi(ham)
    const d = duzenek()
    await webhookIsle(g, d.bag)
    expect(d.olayTuket).toHaveBeenCalledWith({ zamanSn: g.zamanSn, hamGovde: ham, imza: g.imza })
  })

  it('zaman penceresinin içinde (4 dk 59 sn eski ve ileri) kabul edilir', async () => {
    for (const sapma of [-299_000, 299_000]) {
      const ham = govde()
      const d = duzenek()
      const sonuc = await webhookIsle(girdi(ham, { zamanMs: SIMDI_MS + sapma }), d.bag)
      expect(sonuc.durum, `sapma ${sapma}`).toBe(200)
    }
  })

  it('rotasyon: SUPABASE_WEBHOOK_SECRET_NEXT ile imzalı istek de kabul edilir, listede olmayan sır 401', async () => {
    const d = duzenek()
    expect((await webhookIsle(girdi(govde(), { sir: SIR_NEXT, secrets: [SIR, SIR_NEXT] }), d.bag)).durum).toBe(200)
    expect((await webhookIsle(girdi(govde(), { sir: BASKA_SIR, secrets: [SIR, SIR_NEXT] }), d.bag)).durum).toBe(401)
  })

  it('yanıt gövdesi sırrı, ham gövdeyi ve imzayı içermez', async () => {
    const g = girdi(govde())
    const sonuc = await webhookIsle(g, duzenek().bag)
    const metin = JSON.stringify(sonuc.govde)
    for (const gizli of [SIR, g.imza ?? '', g.hamGovde]) expect(metin).not.toContain(gizli)
  })
})

describe('imza kapısı (kural 11): reddedilen istek hiçbir şeyi tazelemez', () => {
  async function reddedilmeli(g: IsleGirdisi, durum = 401): Promise<void> {
    const d = duzenek()
    const sonuc = await webhookIsle(g, d.bag)
    expect(sonuc.durum).toBe(durum)
    expect(sonuc.govde).toEqual({ error: 'Unauthorized' })
    expect(d.tazele).not.toHaveBeenCalled()
    expect(d.olayTuket).not.toHaveBeenCalled()
  }

  it('sır tanımsız (liste boş): FAIL-CLOSED 401, doğru imza bile geçmez', async () => {
    await reddedilmeli(girdi(govde(), { secrets: [] }))
  })

  it('imzasız istek 401 (eski düz x-webhook-secret yolu YOK)', async () => {
    await reddedilmeli(girdi(govde(), { imza: null }))
    await reddedilmeli(girdi(govde(), { imza: '' }))
  })

  it('yanlış imza 401', async () => {
    await reddedilmeli(girdi(govde(), { sir: BASKA_SIR }))
    await reddedilmeli(girdi(govde(), { imza: 'a'.repeat(64) }))
  })

  it('imza gövdeye bağlı: gövde imzadan sonra değiştirilirse 401', async () => {
    const ham = govde()
    await reddedilmeli({ ...girdi(ham), hamGovde: ham.replace('INSERT', 'DELETE') })
  })

  it('imza zaman damgasına bağlı: başka zamanla imzalanmış mesaj 401', async () => {
    const ham = govde()
    const g = girdi(ham)
    await reddedilmeli({ ...g, zamanSn: String(Number(g.zamanSn) + 1) })
  })

  it('eski zaman damgası (5 dk 1 sn) 401; ileri tarihli zaman damgası da 401', async () => {
    await reddedilmeli(girdi(govde(), { zamanMs: SIMDI_MS - 301_000 }))
    await reddedilmeli(girdi(govde(), { zamanMs: SIMDI_MS + 301_000 }))
  })

  it('zaman damgası eksik ya da sayı değilse 401', async () => {
    for (const zamanSn of [null, '', 'abc', '12', '1.8e9', '-1800000000', '18000000000000']) {
      const ham = govde()
      await reddedilmeli({ ...girdi(ham), zamanSn, imza: imzala(SIR, zamanSn ?? '', ham) })
    }
  })

  it('kimliksiz çağıran bozuk JSON ile iç durum öğrenemez: imzasız bozuk gövde 400 değil 401', async () => {
    await reddedilmeli(girdi('{bozuk', { imza: null }))
  })
})

describe('tekrar koruması (replay)', () => {
  it('aynı imzalı istek ikinci kez gelirse 401 ve DB\'ye gidilmeden kesilir', async () => {
    const g = girdi(govde())
    const d = duzenek()
    expect((await webhookIsle(g, d.bag)).durum).toBe(200)
    const ikinci = await webhookIsle(g, d.bag)
    expect(ikinci.durum).toBe(401)
    expect(d.olayTuket).toHaveBeenCalledTimes(1)
    expect(d.tazele).toHaveBeenCalledTimes(2) // yalnız ilk istekteki iki dil
  })

  it('imza büyük harfle yeniden gönderilse de aynı imza sayılır (kanonik küçük harf)', async () => {
    const g = girdi(govde())
    const d = duzenek()
    expect((await webhookIsle(g, d.bag)).durum).toBe(200)
    expect((await webhookIsle({ ...g, imza: (g.imza ?? '').toUpperCase() }, d.bag)).durum).toBe(401)
  })

  it('örnek belleği boşken (yeni sunucusuz örnek) kalıcı olay tüketimi tekrarı yakalar: 401', async () => {
    const g = girdi(govde())
    const ilk = duzenek('yeni')
    expect((await webhookIsle(g, ilk.bag)).durum).toBe(200)
    imzaTekrarKumesiniSifirla()
    const ikinci = duzenek('tekrar')
    const sonuc = await webhookIsle(g, ikinci.bag)
    expect(sonuc.durum).toBe(401)
    expect(ikinci.tazele).not.toHaveBeenCalled()
  })

  it('DB imzayı reddederse (rota ile Vault sırrı ayrışmış) 401, tazeleme yok', async () => {
    const d = duzenek('reddedildi')
    expect((await webhookIsle(girdi(govde()), d.bag)).durum).toBe(401)
    expect(d.tazele).not.toHaveBeenCalled()
  })

  it('FAIL-CLOSED: olay tüketimine ulaşılamazsa 503, tazeleme yok', async () => {
    const d = duzenek('hata')
    const sonuc = await webhookIsle(girdi(govde()), d.bag)
    expect(sonuc.durum).toBe(503)
    expect(sonuc.govde).toEqual({ error: 'Service Unavailable' })
    expect(d.tazele).not.toHaveBeenCalled()
  })
})

describe('gövde doğrulaması (imza geçtikten sonra)', () => {
  it('bozuk JSON 400; JSON ama nesne değil 400', async () => {
    const d = duzenek()
    expect((await webhookIsle(girdi('{bozuk'), d.bag)).govde).toEqual({ error: 'Invalid JSON body' })
    expect((await webhookIsle(girdi('"metin"'), d.bag)).govde).toEqual({ error: 'Invalid JSON body' })
    expect((await webhookIsle(girdi('null'), d.bag)).govde).toEqual({ error: 'Invalid JSON body' })
    expect(d.olayTuket).not.toHaveBeenCalled()
  })

  it('event_id yok ya da UUID değilse 400 ve olay tüketilmez', async () => {
    const d = duzenek()
    for (const ek of [{ event_id: undefined }, { event_id: 'x' }, { event_id: 5 }]) {
      const sonuc = await webhookIsle(girdi(govde(ek)), d.bag)
      expect(sonuc).toEqual({ durum: 400, govde: { error: 'Missing event_id' } })
    }
    expect(d.olayTuket).not.toHaveBeenCalled()
  })

  it('yük şeması bozuksa (tür, tablo) 400 ve olay kimliği TÜKETİLMEZ', async () => {
    const d = duzenek()
    for (const ek of [{ type: 'TRUNCATE' }, { table: '' }, { table: 5 }, { record: 'x' }]) {
      const sonuc = await webhookIsle(girdi(govde(ek)), d.bag)
      expect(sonuc, JSON.stringify(ek)).toEqual({ durum: 400, govde: { error: 'Invalid payload' } })
    }
    expect(d.olayTuket).not.toHaveBeenCalled()
  })

  it('kiracı çıkarılamayan katalog olayı 400 (eski uç sessizce atlıyordu)', async () => {
    const d = duzenek()
    const sonuc = await webhookIsle(girdi(govde({ table: 'katalog_model', record: { id: randomUUID(), sku: 'X' } })), d.bag)
    expect(sonuc).toEqual({ durum: 400, govde: { error: 'Missing tenant_id' } })
    expect(d.tazele).not.toHaveBeenCalled()
  })
})

describe('eşleşmeyen olay ve iç hata', () => {
  it('tanınmayan tablo 200 + revalidated:false + neden (sessiz değil, görünür); hiçbir etiket tazelenmez', async () => {
    const d = duzenek()
    const sonuc = await webhookIsle(girdi(govde({ table: 'products', record: { id: 'p1', tenant_id: KIRACI } })), d.bag)
    expect(sonuc.durum).toBe(200)
    expect(sonuc.govde).toMatchObject({ revalidated: false, neden: 'eslesme-yok', event: { table: 'products', type: 'INSERT' } })
    expect(d.tazele).not.toHaveBeenCalled()
    expect(d.olayTuket).toHaveBeenCalledTimes(1)
  })

  it('tazeleme fırlatırsa 500 Internal error; iç hata metni çağırana dönmez', async () => {
    const d = duzenek()
    d.tazele.mockImplementation(() => {
      throw new Error('iç ayrıntı: parola=hunter2')
    })
    const sonuc = await webhookIsle(girdi(govde()), d.bag)
    expect(sonuc).toEqual({ durum: 500, govde: { error: 'Internal error' } })
    expect(JSON.stringify(stderr.mock.calls)).toContain('webhook-ic-hata')
  })

  it('olay tüketimi fırlatırsa da 500 (sızıntı yok)', async () => {
    const bag: IsleBagimliligi = {
      olayTuket: async () => {
        throw new Error('bağlantı dizesi postgres://kullanici:parola@ic-adres')
      },
      tazele: vi.fn(),
    }
    const sonuc = await webhookIsle(girdi(govde()), bag)
    expect(sonuc).toEqual({ durum: 500, govde: { error: 'Internal error' } })
  })
})
