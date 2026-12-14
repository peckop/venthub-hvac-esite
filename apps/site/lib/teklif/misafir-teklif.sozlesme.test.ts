// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  anahtarFarki,
  MISAFIR_TEKLIF_GOVDE_ALANLARI,
  MISAFIR_TEKLIF_ILETISIM_ALANLARI,
  MISAFIR_TEKLIF_ISTEGE_BAGLI_KALEM_ALANLARI,
  MISAFIR_TEKLIF_KALEM_ALANLARI,
  MISAFIR_TEKLIF_YOK_SAYILAN_KALEM_ALANLARI,
  TEKLIF_KAYNAKLARI as KOK_TEKLIF_KAYNAKLARI,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { kokIcAktarmalar } from '../hesap/mimari-bekci'
import {
  MISAFIR_TEKLIF_EDGE_HATALARI,
  MISAFIR_TEKLIF_HATA_ANAHTARLARI,
  MISAFIR_TEKLIF_UCU,
  misafirTeklifGonder,
  misafirTeklifGovdesiKur,
  TEKLIF_KAYNAKLARI,
  type MisafirTeklifGirdisi,
  type MisafirTeklifGovdeSonucu,
  type TeklifKaynagi,
} from './misafir-teklif'
import { secimBaglamiSemasi, type SecimBaglami } from './secim-baglami'

/**
 * INV-SOZLESME-TEKLIF-1 (yeni site) · misafir teklif sözleşmesi, İSTEMCİ ayağı (STS-7 PR-1, ALT-126 devamı).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-misafir-teklif.test.ts (quoteService.createGuestQuoteRequest). Bu dosya yeni
 * sitenin `lib/teklif/misafir-teklif.ts` çıktısını AYNI ortak şemaya (src/lib/sozlesme/edgeSozlesmeleri.ts) bağlar. Üretim
 * kodu kök src'yi import ETMEZ; bağ testtedir. Edge ayağı (kaynak metin okuması) eski dosyada kalır; burada yalnız istemcinin
 * bildiği HATA KODLARI Edge kaynağıyla karşılaştırılır (kod ayrışırsa kullanıcı yanlış mesajı görür).
 *
 * DİKİŞLER: (1) `misafirTeklifGovdesiKur` gövde anahtarları = şema; (2) `misafirTeklifGonder` genel arayüzü, sahte
 * istemciyle (DI: ilk parametre supabase); (3) Edge hata kodu kümesi = istemcinin eşlemesi.
 * Beklenen DEĞERLER elle yazılmış örnektir (kodun kendi formülünden türetilmez).
 */

const URUN_1 = '00000000-0000-4000-8000-000000000001'
const URUN_2 = '00000000-0000-4000-8000-000000000002'

const GIRDI: MisafirTeklifGirdisi = {
  iletisim: { ad: 'Ayşe', eposta: 'ayse@example.com', telefon: '+905000000000' },
  kaynak: 'cart',
  kalemler: [{ urunId: URUN_1, urunAdi: 'Ürün', adet: 2, not: 'not' }],
  kvkkOnay: true,
}

const TEMIZ = { eksik: [], fazla: [] }

/** Bağlam YOKKEN gövdede bulunan kalem alanları: isteğe bağlılar (`selectionContext`) anahtar olarak hiç gönderilmez. */
const ZORUNLU_KALEM_ALANLARI: readonly string[] = MISAFIR_TEKLIF_KALEM_ALANLARI.filter(
  (a) => !(MISAFIR_TEKLIF_ISTEGE_BAGLI_KALEM_ALANLARI as readonly string[]).includes(a),
)

/** Elle yazılmış geçerli seçim bağlamı (eğri yöntemi); şemadan geçtiği ayrıca sınanır. */
const SECIM: SecimBaglami = {
  surum: 1,
  yontem: 'egri',
  debiM3h: 4200,
  basincPa: 180,
  kademe: '2',
  calismaNoktasi: { q: 4350, p: 172 },
  hat: { elemanlar: ['kanal', 'menfez'], emniyetYuzde: 15 },
  hukum: 'yeter',
  kaydedildi: '2026-12-14T11:13:08.123Z',
}

function govdeAl(sonuc: MisafirTeklifGovdeSonucu) {
  if (sonuc.tur !== 'hazir') throw new Error(`hazır gövde beklendi, gelen: ${JSON.stringify(sonuc)}`)
  return sonuc.govde
}

// ── sahte istemci (yalnız functions.invoke) ───────────────────────────────────────────────────────

type InvokeSonucu = { data: unknown; error: unknown }
type YanitUretici = InvokeSonucu | (() => Promise<InvokeSonucu>)

function sahteIstemci(yanit: YanitUretici) {
  // `secenek` BÜTÜN olarak izlenir (yalnız gövde değil): istemci başlık da gönderirse (ör. Idempotency-Key) görünür olsun.
  const cagrilar: Array<{ ad: string; govde: unknown; secenek: Record<string, unknown> }> = []
  const istemci = {
    functions: {
      invoke: async (ad: string, secenek: Record<string, unknown>) => {
        cagrilar.push({ ad, govde: secenek.body, secenek })
        return typeof yanit === 'function' ? yanit() : yanit
      },
    },
  } as unknown as SupabaseClient<Database>
  return { istemci, cagrilar }
}

/** Uca giden seçenek nesnesinde (başlıklar dahil, iç içe) idempotency/nonce anlamlı anahtar ya da başlık adları. */
function idempotencyIzleri(secenek: unknown, yol = 'secenek'): string[] {
  if (secenek === null || typeof secenek !== 'object') return []
  return Object.entries(secenek).flatMap(([ad, deger]) => {
    const burada = /idempoten|nonce/i.test(ad) ? [`${yol}.${ad}`] : []
    return [...burada, ...idempotencyIzleri(deger, `${yol}.${ad}`)]
  })
}

/** supabase-js'in non-2xx cevabı: `error.context` bir Response benzeri, `json()` gövdeyi verir. */
const httpHatasi = (govde: unknown) => ({ name: 'FunctionsHttpError', context: { json: async () => govde } })
const basari = (teklifId: string) => ({ data: { ok: true, quoteId: teklifId }, error: null })

describe('INV-SOZLESME-TEKLIF-1 (yeni site) · gövde ortak şemaya birebir uyar', () => {
  let govde: ReturnType<typeof govdeAl>
  beforeEach(() => {
    govde = govdeAl(misafirTeklifGovdesiKur(GIRDI))
  })

  it('gövde alanları = şema (contact, source, items, kvkkOnay, website); iletişim ve kalem alanları şemada', () => {
    expect(anahtarFarki(Object.keys(govde), MISAFIR_TEKLIF_GOVDE_ALANLARI)).toEqual(TEMIZ)
    expect(anahtarFarki(Object.keys(govde.contact), MISAFIR_TEKLIF_ILETISIM_ALANLARI)).toEqual(TEMIZ)
    expect(anahtarFarki(Object.keys(govde.items[0] ?? {}), ZORUNLU_KALEM_ALANLARI)).toEqual(TEMIZ)
  })

  it('elle yazılmış örnek: tel biçimi birebir', () => {
    expect(govde).toEqual({
      contact: { name: 'Ayşe', email: 'ayse@example.com', phone: '+905000000000' },
      source: 'cart',
      items: [{ productId: URUN_1, productName: 'Ürün', qty: 2, note: 'not' }],
      kvkkOnay: true,
      website: '',
    })
  })

  it('not verilmediyse kalemde note anahtarı yine VARDIR ve null olur (şema alanı düşmez)', () => {
    const notsuz = govdeAl(misafirTeklifGovdesiKur({ ...GIRDI, kalemler: [{ urunId: URUN_1, urunAdi: 'Ürün', adet: 1 }] }))
    expect(anahtarFarki(Object.keys(notsuz.items[0] ?? {}), ZORUNLU_KALEM_ALANLARI)).toEqual(TEMIZ)
    expect(notsuz.items[0]?.note).toBeNull()
  })

  it('çok kalemli sepet: sıra korunur, her kalem şemada', () => {
    const cok = govdeAl(
      misafirTeklifGovdesiKur({
        ...GIRDI,
        kalemler: [
          { urunId: URUN_1, urunAdi: 'A', adet: 1 },
          { urunId: URUN_2, urunAdi: 'B', adet: 9999, not: null },
        ],
      }),
    )
    expect(cok.items.map((k) => k.productId)).toEqual([URUN_1, URUN_2])
    expect(cok.items.map((k) => k.qty)).toEqual([1, 9999])
    for (const kalem of cok.items) expect(anahtarFarki(Object.keys(kalem), ZORUNLU_KALEM_ALANLARI)).toEqual(TEMIZ)
  })

  describe('seçim bağlamı (STS-3): kalem başına isteğe bağlı `selectionContext`', () => {
    it('elle yazılmış örnek: bağlam verilen kalemde `selectionContext` AYNEN taşınır, öteki alanlar değişmez; tel adı camelCase', () => {
      const bagli = govdeAl(misafirTeklifGovdesiKur({ ...GIRDI, kalemler: [{ urunId: URUN_1, urunAdi: 'Ürün', adet: 2, not: 'not', secimBaglami: SECIM }] }))
      expect(bagli.items).toEqual([{ productId: URUN_1, productName: 'Ürün', qty: 2, note: 'not', selectionContext: SECIM }])
      expect(anahtarFarki(Object.keys(bagli.items[0] ?? {}), MISAFIR_TEKLIF_KALEM_ALANLARI)).toEqual(TEMIZ)
    })

    it('bağlam verilmeyen kalemde anahtar HİÇ yoktur (null DEĞİL): eski tel biçimi bozulmaz', () => {
      const bagsiz = govdeAl(misafirTeklifGovdesiKur(GIRDI))
      expect(Object.keys(bagsiz.items[0] ?? {})).not.toContain('selectionContext')
      expect(JSON.stringify(bagsiz)).not.toContain('selectionContext')
    })

    it('karışık sepet: yalnız bağlam verilen kalemde anahtar var; sıra korunur', () => {
      const karisik = govdeAl(
        misafirTeklifGovdesiKur({
          ...GIRDI,
          kalemler: [
            { urunId: URUN_1, urunAdi: 'A', adet: 1 },
            { urunId: URUN_2, urunAdi: 'B', adet: 3, secimBaglami: { ...SECIM, yontem: 'girilmedi', debiM3h: null, basincPa: null, calismaNoktasi: null, hat: null, hukum: null } },
          ],
        }),
      )
      expect(karisik.items.map((k) => Object.keys(k).includes('selectionContext'))).toEqual([false, true])
      expect(karisik.items.map((k) => k.productId)).toEqual([URUN_1, URUN_2])
    })

    it('elle yazılmış bağlam şemadan geçer (örnek, istemci tipiyle şema aynı kaydı kabul eder)', () => {
      expect(secimBaglamiSemasi.safeParse(SECIM).success).toBe(true)
    })

    it('misafirTeklifGonder bağlamı uca iletir: uca giden gövdenin kaleminde selectionContext var', async () => {
      const { istemci, cagrilar } = sahteIstemci(basari('q-1'))
      await misafirTeklifGonder(istemci, { ...GIRDI, kalemler: [{ urunId: URUN_1, urunAdi: 'Ürün', adet: 1, secimBaglami: SECIM }] })
      const govde = cagrilar[0]?.govde as { items: Array<Record<string, unknown>> }
      expect(govde.items[0]?.selectionContext).toEqual(SECIM)
    })

    it('sabotaj: bağlam anahtarı ortak şemada yoksa ya da başka adla gönderilirse ölçüt KIRMIZI', () => {
      const bagli = govdeAl(misafirTeklifGovdesiKur({ ...GIRDI, kalemler: [{ urunId: URUN_1, urunAdi: 'Ürün', adet: 1, secimBaglami: SECIM }] }))
      const anahtarlar = Object.keys(bagli.items[0] ?? {})
      expect(anahtarFarki(anahtarlar.filter((a) => a !== 'selectionContext'), MISAFIR_TEKLIF_KALEM_ALANLARI).eksik).toEqual(['selectionContext'])
      expect(anahtarFarki([...anahtarlar, 'secimBaglami'], MISAFIR_TEKLIF_KALEM_ALANLARI).fazla).toEqual(['secimBaglami'])
    })
  })

  it('productName gövdede taşınır (Edge bilerek okumaz: ad veritabanından çözülür, güvenlik bulgusu 1)', () => {
    expect(Object.keys(govde.items[0] ?? {})).toContain('productName')
    expect(MISAFIR_TEKLIF_YOK_SAYILAN_KALEM_ALANLARI).toContain('productName')
  })

  it('bal tuzağı: website gövdede VARDIR; verilmezse boş dize, verilirse aynen taşınır', () => {
    expect(govde.website).toBe('')
    const dolu = govdeAl(misafirTeklifGovdesiKur({ ...GIRDI, website: 'https://spam.example' }))
    expect(dolu.website).toBe('https://spam.example')
    expect(anahtarFarki(Object.keys(dolu), MISAFIR_TEKLIF_GOVDE_ALANLARI)).toEqual(TEMIZ)
  })

  it('kvkkOnay gövdede YALNIZ boolean true (dize ya da sayı değil)', () => {
    expect(govde.kvkkOnay).toBe(true)
    expect(typeof govde.kvkkOnay).toBe('boolean')
  })

  it('idempotency: istemci anahtar GÖNDERMEZ (damga sunucuda: e-posta + sepet imzası, 10 dk); gövdede şema dışı alan yok', () => {
    const anahtarAdayi = Object.keys(govde).filter((a) => /idem|key|nonce|token/i.test(a))
    expect(anahtarAdayi).toEqual([])
    expect(anahtarFarki(Object.keys(govde), MISAFIR_TEKLIF_GOVDE_ALANLARI).fazla).toEqual([])
  })

  it('kaynak: her şema kaynağı kabul edilir ve gövdeye aynen girer; istemci listesi = şema listesi (derleme anı bağı dahil)', () => {
    expect(anahtarFarki(TEKLIF_KAYNAKLARI, KOK_TEKLIF_KAYNAKLARI)).toEqual(TEMIZ)
    // Derleme anı bağı, iki yön (tsc ölçer; çalışma anı karşılığı yukarıdaki eşitlik).
    const ileri: TeklifKaynagi[] = [...KOK_TEKLIF_KAYNAKLARI]
    const geri: (typeof KOK_TEKLIF_KAYNAKLARI)[number][] = [...TEKLIF_KAYNAKLARI]
    expect(ileri).toEqual(geri)
    for (const kaynak of KOK_TEKLIF_KAYNAKLARI) {
      expect(govdeAl(misafirTeklifGovdesiKur({ ...GIRDI, kaynak })).source).toBe(kaynak)
    }
  })

  it('sabotaj: gövdeden alan düşerse ya da şema dışı alan eklenirse ölçüt KIRMIZI', () => {
    const eksikAnahtarlar = Object.keys(govde).filter((a) => a !== 'website')
    expect(anahtarFarki(eksikAnahtarlar, MISAFIR_TEKLIF_GOVDE_ALANLARI).eksik).toEqual(['website'])
    expect(anahtarFarki([...Object.keys(govde), 'idempotencyKey'], MISAFIR_TEKLIF_GOVDE_ALANLARI).fazla).toEqual(['idempotencyKey'])
    const adetsizAnahtarlar = Object.keys(govde.items[0] ?? {}).filter((a) => a !== 'qty')
    expect(anahtarFarki(adetsizAnahtarlar, ZORUNLU_KALEM_ALANLARI).eksik).toEqual(['qty'])
    expect(anahtarFarki([...Object.keys(govde.contact), 'company'], MISAFIR_TEKLIF_ILETISIM_ALANLARI).fazla).toEqual(['company'])
  })
})

describe('misafirTeklifGovdesiKur · ağa çıkmadan önce kapılar', () => {
  it.each([
    ['false', false],
    ['tanımsız', undefined],
    ['dize "true"', 'true'],
    ['sayı 1', 1],
    ['null', null],
  ])('KVKK onayı %s: gövde KURULMAZ (yalnız boolean true geçer)', (_ad, kvkkOnay) => {
    const sonuc = misafirTeklifGovdesiKur({ ...GIRDI, kvkkOnay: kvkkOnay as unknown as boolean })
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'kvkk_onay_gerekli',
      sozlukAnahtari: MISAFIR_TEKLIF_HATA_ANAHTARLARI.kvkk_onay_gerekli,
    })
  })

  it('kalemsiz talep: gövde KURULMAZ (kalem_sayisi_gecersiz)', () => {
    expect(misafirTeklifGovdesiKur({ ...GIRDI, kalemler: [] })).toEqual({
      tur: 'hata',
      kod: 'kalem_sayisi_gecersiz',
      sozlukAnahtari: MISAFIR_TEKLIF_HATA_ANAHTARLARI.kalem_sayisi_gecersiz,
    })
  })
})

describe('misafirTeklifGonder · uç çağrısı (DI: ilk parametre supabase)', () => {
  it('quote-request-guest ucunu şema gövdesiyle çağırır; başarıda teklif kimliğini döner', async () => {
    const { istemci, cagrilar } = sahteIstemci(basari('q-1'))
    const sonuc = await misafirTeklifGonder(istemci, GIRDI)
    expect(sonuc).toEqual({ tur: 'tamam', teklifId: 'q-1' })
    expect(MISAFIR_TEKLIF_UCU).toBe('quote-request-guest')
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]?.ad).toBe('quote-request-guest')
    const govde = cagrilar[0]?.govde as Record<string, unknown>
    expect(anahtarFarki(Object.keys(govde), MISAFIR_TEKLIF_GOVDE_ALANLARI)).toEqual(TEMIZ)
    expect(govde).toEqual(govdeAl(misafirTeklifGovdesiKur(GIRDI)))
  })

  it('idempotency: istemci anahtarı hiçbir yerde göndermez: seçenek yalnız { body }, başlık YOK (damga sunucuda: e-posta + sepet imzası, 10 dk)', async () => {
    const { istemci, cagrilar } = sahteIstemci(basari('q-1'))
    await misafirTeklifGonder(istemci, GIRDI)
    const secenek = cagrilar[0]?.secenek
    expect(Object.keys(secenek ?? {})).toEqual(['body'])
    expect(secenek).not.toHaveProperty('headers')
    expect(idempotencyIzleri(secenek)).toEqual([])
    // Gövde ile başlık aynı dizgeye bakılır: büyük/küçük harf ve tire farkı kaçırmasın.
    expect(JSON.stringify(secenek).toLowerCase()).not.toMatch(/idempotency|x-request-id/)
  })

  it('sabotaj: istemci Idempotency-Key BAŞLIĞI ya da gövde alanı gönderse iz denetimi KIRMIZI görür', () => {
    expect(idempotencyIzleri({ body: {}, headers: { 'Idempotency-Key': 'abc' } })).toEqual(['secenek.headers.Idempotency-Key'])
    expect(idempotencyIzleri({ body: { idempotencyKey: 'abc' } })).toEqual(['secenek.body.idempotencyKey'])
    expect(idempotencyIzleri({ body: { items: [{ nonce: 'x' }] } })).toEqual(['secenek.body.items.0.nonce'])
    expect(idempotencyIzleri({ body: { contact: { name: 'a' } } })).toEqual([])
  })

  it('KVKK onaysız ya da kalemsiz talepte AĞ ÇAĞRISI YAPILMAZ', async () => {
    const a = sahteIstemci(basari('q-1'))
    expect(await misafirTeklifGonder(a.istemci, { ...GIRDI, kvkkOnay: false })).toMatchObject({ tur: 'hata', kod: 'kvkk_onay_gerekli' })
    expect(a.cagrilar).toHaveLength(0)
    const b = sahteIstemci(basari('q-1'))
    expect(await misafirTeklifGonder(b.istemci, { ...GIRDI, kalemler: [] })).toMatchObject({ tur: 'hata', kod: 'kalem_sayisi_gecersiz' })
    expect(b.cagrilar).toHaveLength(0)
  })

  it('honeypot yakalanan gerçek kullanıcı da başarı görür (Edge sahte kimlik döner, istemci hata göstermez)', async () => {
    const { istemci } = sahteIstemci(basari('00000000-0000-4000-8000-0000000000ff'))
    expect(await misafirTeklifGonder(istemci, { ...GIRDI, website: 'bot' })).toEqual({
      tur: 'tamam',
      teklifId: '00000000-0000-4000-8000-0000000000ff',
    })
  })

  it.each([
    ['ayni_talep_yeni_gonderildi', 409],
    ['cok_fazla_istek', 429],
    ['kvkk_onay_gerekli', 422],
    ['iletisim_bilgisi_eksik', 422],
    ['kalem_adedi_gecersiz', 422],
    ['rate_limit_unavailable', 503],
    ['quote_insert_failed', 500],
  ])('uç %s (%i) döndürünce kod gövdeden okunur ve sözlük anahtarı eşlenir', async (kod) => {
    const { istemci } = sahteIstemci({ data: null, error: httpHatasi({ error: kod }) })
    expect(await misafirTeklifGonder(istemci, GIRDI)).toEqual({
      tur: 'hata',
      kod,
      sozlukAnahtari: MISAFIR_TEKLIF_HATA_ANAHTARLARI[kod as keyof typeof MISAFIR_TEKLIF_HATA_ANAHTARLARI],
    })
  })

  it('kullanıcıya dönük dört ayrım farklı sözlük anahtarına gider; diğer kodlar genel anahtara', () => {
    const anahtarlar = ['ayni_talep_yeni_gonderildi', 'cok_fazla_istek', 'kvkk_onay_gerekli', 'iletisim_bilgisi_eksik'].map(
      (k) => MISAFIR_TEKLIF_HATA_ANAHTARLARI[k as keyof typeof MISAFIR_TEKLIF_HATA_ANAHTARLARI],
    )
    expect(new Set(anahtarlar).size).toBe(4)
    const genel = MISAFIR_TEKLIF_HATA_ANAHTARLARI.bilinmiyor
    expect(anahtarlar).not.toContain(genel)
    expect(MISAFIR_TEKLIF_HATA_ANAHTARLARI.quote_insert_failed).toBe(genel)
    expect(MISAFIR_TEKLIF_HATA_ANAHTARLARI.product_lookup_failed).toBe(genel)
  })

  it('uç şemada olmayan bir kod döndürürse bilinmiyor (ham kod kullanıcıya sızmaz)', async () => {
    const { istemci } = sahteIstemci({ data: null, error: httpHatasi({ error: 'yeni_bir_kod' }) })
    expect(await misafirTeklifGonder(istemci, GIRDI)).toEqual({
      tur: 'hata',
      kod: 'bilinmiyor',
      sozlukAnahtari: MISAFIR_TEKLIF_HATA_ANAHTARLARI.bilinmiyor,
    })
  })

  it.each([
    ['gövde okunamaz (json fırlatır)', { name: 'FunctionsHttpError', context: { json: async () => Promise.reject(new Error('gövde yok')) } }],
    ['context yok', { name: 'FunctionsHttpError' }],
    ['gövde dizesi', httpHatasi('düz metin')],
    ['gövde null', httpHatasi(null)],
    ['kod sayı', httpHatasi({ error: 500 })],
  ])('hata gövdesi çözülemezse (%s) bilinmiyor; ASLA başarı sayılmaz', async (_ad, error) => {
    const { istemci } = sahteIstemci({ data: null, error })
    expect(await misafirTeklifGonder(istemci, GIRDI)).toMatchObject({ tur: 'hata', kod: 'bilinmiyor' })
  })

  it('ağ yok: FunctionsFetchError ve fırlatılan istisna ag_hatasi olur', async () => {
    const a = sahteIstemci({ data: null, error: { name: 'FunctionsFetchError', context: new Error('Failed to fetch') } })
    expect(await misafirTeklifGonder(a.istemci, GIRDI)).toEqual({
      tur: 'hata',
      kod: 'ag_hatasi',
      sozlukAnahtari: MISAFIR_TEKLIF_HATA_ANAHTARLARI.ag_hatasi,
    })
    const b = sahteIstemci(() => Promise.reject(new Error('ağ koptu')))
    expect(await misafirTeklifGonder(b.istemci, GIRDI)).toMatchObject({ tur: 'hata', kod: 'ag_hatasi' })
  })

  it.each([
    ['ok yok', { data: {}, error: null }],
    ['ok false', { data: { ok: false }, error: null }],
    ['ok false ama quoteId dolu', { data: { ok: false, quoteId: 'q-9' }, error: null }],
    ['ok dize "true"', { data: { ok: 'true', quoteId: 'q-9' }, error: null }],
    ['ok true ama quoteId yok', { data: { ok: true }, error: null }],
    ['quoteId boş', { data: { ok: true, quoteId: '' }, error: null }],
    ['quoteId dize değil', { data: { ok: true, quoteId: 7 }, error: null }],
    ['data null', { data: null, error: null }],
  ])('2xx ama başarısız gövde (%s): sessizce başarı SAYILMAZ', async (_ad, yanit) => {
    const { istemci } = sahteIstemci(yanit)
    const sonuc = await misafirTeklifGonder(istemci, GIRDI)
    expect(sonuc.tur).toBe('hata')
  })

  it('2xx gövdede şemadaki bir hata kodu varsa o kod döner', async () => {
    const { istemci } = sahteIstemci({ data: { ok: false, error: 'cok_fazla_istek' }, error: null })
    expect(await misafirTeklifGonder(istemci, GIRDI)).toMatchObject({ tur: 'hata', kod: 'cok_fazla_istek' })
  })
})

describe('INV-SOZLESME-TEKLIF-1 (yeni site) · istemcinin bildiği hata kodları = Edge kaynağındaki kodlar', () => {
  const EDGE = fs.readFileSync(
    fileURLToPath(new URL('../../../../supabase/functions/quote-request-guest/index.ts', import.meta.url)),
    'utf8',
  )
  /** Edge kaynağında `{ error: 'kod' }` biçiminde dönen her kod. */
  const edgeKodlari = (kaynak: string) => [...new Set([...kaynak.matchAll(/error:\s*'(\w+)'/g)].map((m) => m[1] ?? ''))]

  it('Edge\'in döndürdüğü her kod istemcide tanımlı ve istemcinin bildiği her Edge kodu kaynakta var', () => {
    expect(anahtarFarki(edgeKodlari(EDGE), MISAFIR_TEKLIF_EDGE_HATALARI)).toEqual(TEMIZ)
  })

  it('eşleme tablosu her Edge kodunu ve iki istemci kodunu (ag_hatasi, bilinmiyor) kapsar; anahtarlar boş değil', () => {
    expect(anahtarFarki(Object.keys(MISAFIR_TEKLIF_HATA_ANAHTARLARI), [...MISAFIR_TEKLIF_EDGE_HATALARI, 'ag_hatasi', 'bilinmiyor'])).toEqual(TEMIZ)
    for (const anahtar of Object.values(MISAFIR_TEKLIF_HATA_ANAHTARLARI)) expect(anahtar).toMatch(/^teklif\.misafir\.hata\.[a-z_]+$/)
  })

  it('sabotaj: Edge bir kodu yeniden adlandırırsa (eskisi kaybolur, yenisi çıkar) ölçüt KIRMIZI', () => {
    const yeni = EDGE.replaceAll("error: 'cok_fazla_istek'", "error: 'kota_asildi'")
    expect(yeni).not.toBe(EDGE)
    expect(anahtarFarki(edgeKodlari(yeni), MISAFIR_TEKLIF_EDGE_HATALARI)).toEqual({
      eksik: ['cok_fazla_istek'],
      fazla: ['kota_asildi'],
    })
  })
})

describe('misafir-teklif.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./misafir-teklif.ts', import.meta.url))
  const KOK_SRC = '../../../../src/lib/sozlesme/edgeSozlesmeleri'

  // Bekçi artık ../hesap/mimari-bekci.ts'te ortaktır (yol çözer; dinamik import, require, yan etkili import ve `from` ile yolun
  // ayrı satıra düştüğü biçimi de yakalar). Eski satır tabanlı kalıp bunların hiçbirini görmüyordu.
  it('gerçek dosyada kök src içe aktarması yok', () => {
    expect(kokIcAktarmalar(fs.readFileSync(yol, 'utf8'), yol)).toEqual([])
  })

  it('sabotaj: her biçimden kök src içe aktarması eklenirse bekçi KIRMIZI; yorumdaki ve @/ takma adlı satır yanlış alarm vermez (CRLF dahil)', () => {
    const bozukBicimler = [
      `import x from '${KOK_SRC}'`,
      `import x from\n  '${KOK_SRC}'`,
      `import '${KOK_SRC}'`,
      `const m = await import('${KOK_SRC}')`,
      `const m = require('${KOK_SRC}')`,
    ]
    for (const bozuk of bozukBicimler) expect(kokIcAktarmalar(bozuk, yol)).toEqual([KOK_SRC])
    const temiz = `import y from '@/lib/dil'\r\n// from '../../src/yorum'\r\n`
    expect(kokIcAktarmalar(temiz, yol)).toEqual([])
    expect(kokIcAktarmalar(`import x from '${KOK_SRC}'\r\n${temiz}`, yol)).toEqual([KOK_SRC])
  })
})

describe('MISAFIR_TEKLIF_HATA_ANAHTARLARI · sözlük anahtarları elle sabit (tablo kendisiyle sınanmaz)', () => {
  it('her hata kodunun anahtarı yazılı değerle aynı', () => {
    expect(MISAFIR_TEKLIF_HATA_ANAHTARLARI).toEqual({
      CONFIG_MISSING: 'teklif.misafir.hata.genel',
      ayni_talep_yeni_gonderildi: 'teklif.misafir.hata.tekrar_gonderim',
      cok_fazla_istek: 'teklif.misafir.hata.cok_fazla_istek',
      gecersiz_kaynak: 'teklif.misafir.hata.genel',
      iletisim_bilgisi_eksik: 'teklif.misafir.hata.iletisim_bilgisi_eksik',
      invalid_json: 'teklif.misafir.hata.genel',
      kalem_adedi_gecersiz: 'teklif.misafir.hata.genel',
      kalem_kimligi_gecersiz: 'teklif.misafir.hata.genel',
      kalem_sayisi_gecersiz: 'teklif.misafir.hata.genel',
      kvkk_onay_gerekli: 'teklif.misafir.hata.kvkk_onay_gerekli',
      method_not_allowed: 'teklif.misafir.hata.genel',
      product_lookup_failed: 'teklif.misafir.hata.genel',
      quote_insert_failed: 'teklif.misafir.hata.genel',
      quote_items_insert_failed: 'teklif.misafir.hata.genel',
      rate_limit_unavailable: 'teklif.misafir.hata.genel',
      ag_hatasi: 'teklif.misafir.hata.ag',
      bilinmiyor: 'teklif.misafir.hata.genel',
    })
  })
})
