import { describe, expect, it, vi, type Mock } from 'vitest'

import { manuelTaslakAc, TASLAK_EN_COK_KALEM, taslakHatasiniEsle, taslakIsteginiDogrula, type TaslakIstemcisi } from './taslak-yazma'

const P1 = '11111111-1111-4111-8111-111111111111'
const P2 = '22222222-2222-4222-8222-222222222222'
const Q = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const CARI = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const YET = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const PRJ = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const YER = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
const SOR = 'abababab-abab-4bab-8bab-abababababab'

type Yanit = { data: unknown; error: { code?: string | null; message?: string | null } | null }

function istemci(yanit: Yanit | 'firlat'): { c: TaslakIstemcisi; rpc: Mock<TaslakIstemcisi['rpc']> } {
  const rpc = vi.fn<TaslakIstemcisi['rpc']>(async () => {
    if (yanit === 'firlat') throw new Error('ag')
    return yanit
  })
  return { c: { rpc }, rpc }
}

const GECERLI = { cari_id: CARI, teklif_turu: 'satis', gecerlilik_gun: 30, currency: 'TRY', kalemler: [{ product_id: P1, qty: 2, unit_price: 100, tax_rate: 20 }] }

describe('taslakIsteginiDogrula: işlevle aynı sınırlar', () => {
  it('geçerli istek RPC biçimine çevrilir (yalnız verilen alanlar, contact_* HİÇ yok)', () => {
    const d = taslakIsteginiDogrula({ ...GECERLI, yetkili_id: YET, proje_id: PRJ, yer_id: YER, sorumlu_id: SOR, currency: 'EUR', teklif_turu: 'bakim', gecerlilik_gun: 7, kalemler: [{ product_id: P1, qty: 3, note: ' not ' }, { product_id: P2, qty: 1, note: '   ' }] })
    expect(d).toEqual({
      p_baslik: { cari_id: CARI, yetkili_id: YET, proje_id: PRJ, yer_id: YER, sorumlu_id: SOR, teklif_turu: 'bakim', gecerlilik_gun: 7, currency: 'EUR' },
      p_kalemler: [{ product_id: P1, qty: 3, note: 'not' }, { product_id: P2, qty: 1 }],
    })
    expect(JSON.stringify(d)).not.toMatch(/contact_/)
  })

  it('isteğe bağlı kimlikler yok/null/boş yazıyken atlanır', () => {
    expect(taslakIsteginiDogrula({ ...GECERLI, yetkili_id: null, proje_id: '', yer_id: undefined })?.p_baslik).toEqual({ cari_id: CARI, teklif_turu: 'satis', gecerlilik_gun: 30, currency: 'TRY' })
  })

  it('cari zorunlu ve UUID; yetkili/proje/yer/sorumlu doluysa UUID; tür, gün, para kapalı kümede', () => {
    for (const kotu of [{ cari_id: undefined }, { cari_id: '' }, { cari_id: 'x' }, { cari_id: 5 }, { yetkili_id: 'x' }, { proje_id: 7 }, { yer_id: 'abc' }, { sorumlu_id: 'x' },
      { teklif_turu: 'baska' }, { teklif_turu: undefined }, { gecerlilik_gun: 0 }, { gecerlilik_gun: 366 }, { gecerlilik_gun: 1.5 }, { gecerlilik_gun: '30' }, { gecerlilik_gun: Number.NaN },
      { currency: 'try' }, { currency: 'GBP' }, { currency: undefined }]) {
      expect(taslakIsteginiDogrula({ ...GECERLI, ...kotu }), JSON.stringify(kotu)).toBeNull()
    }
    for (const iyi of [{ gecerlilik_gun: 1 }, { gecerlilik_gun: 365 }, { teklif_turu: 'servis' }, { teklif_turu: 'kesif' }, { currency: 'USD' }]) {
      expect(taslakIsteginiDogrula({ ...GECERLI, ...iyi }), JSON.stringify(iyi)).not.toBeNull()
    }
    expect(taslakIsteginiDogrula(null)).toBeNull()
    expect(taslakIsteginiDogrula('x')).toBeNull()
  })

  it('kalem sayısı 1..50; qty 1..9999 tamsayı; fiyat/KDV sınırları ve ondalık; not ≤500; UUID olmayan ürün', () => {
    const k = (ek: Record<string, unknown>) => ({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, ...ek }] })
    expect(taslakIsteginiDogrula({ ...GECERLI, kalemler: [] })).toBeNull()
    expect(taslakIsteginiDogrula({ ...GECERLI, kalemler: Array.from({ length: TASLAK_EN_COK_KALEM + 1 }, () => ({ product_id: P1, qty: 1 })) })).toBeNull()
    expect(taslakIsteginiDogrula({ ...GECERLI, kalemler: Array.from({ length: TASLAK_EN_COK_KALEM }, () => ({ product_id: P1, qty: 1 })) })).not.toBeNull()
    for (const kotu of [{ qty: 0 }, { qty: 10000 }, { qty: 1.5 }, { qty: '2' }, { qty: Number.NaN }, { unit_price: -1 }, { unit_price: 10000000000 }, { unit_price: 1.234 }, { unit_price: '1' }, { tax_rate: 101 }, { tax_rate: -1 }, { tax_rate: 0.123 }, { note: 'x'.repeat(501) }, { note: 5 }, { product_id: 'abc' }, { product_id: 7 }]) {
      expect(taslakIsteginiDogrula(k(kotu)), JSON.stringify(kotu)).toBeNull()
    }
    for (const iyi of [{ qty: 9999 }, { unit_price: 0 }, { unit_price: 9999999999.99 }, { tax_rate: 0 }, { tax_rate: 100 }, { tax_rate: 20.5 }, { unit_price: null, tax_rate: null, note: null }]) {
      expect(taslakIsteginiDogrula(k(iyi)), JSON.stringify(iyi)).not.toBeNull()
    }
  })

  it('not: NUL ve eşsiz vekil (yarım emoji) reddedilir; tam emoji geçer', () => {
    const k = (note: string) => ({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, note }] })
    for (const kotu of ['a\u0000b', 'a\ud800b', 'a\udc00', '\ud83d']) expect(taslakIsteginiDogrula(k(kotu)), JSON.stringify(kotu)).toBeNull()
    expect(taslakIsteginiDogrula(k('tam \ud83d\ude00 emoji'))).not.toBeNull()
  })

  it('iskonto yalnız 0: 0\'dan büyük (ya da sayı olmayan) iskonto REDDEDİLİR, 0 hiç iletilmez', () => {
    const k = (discount_rate: unknown) => ({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, discount_rate }] })
    for (const kotu of [10, 0.01, -1, '0', Number.NaN]) expect(taslakIsteginiDogrula(k(kotu)), String(kotu)).toBeNull()
    expect(taslakIsteginiDogrula(k(0))?.p_kalemler[0]).toEqual({ product_id: P1, qty: 1 })
    expect(taslakIsteginiDogrula(k(null))?.p_kalemler[0]).toEqual({ product_id: P1, qty: 1 })
  })
})

describe('manuelTaslakAc', () => {
  it('geçersiz girdi RPC çağırmaz (dogrulama)', async () => {
    const { c, rpc } = istemci({ data: Q, error: null })
    expect(await manuelTaslakAc(c, { ...GECERLI, kalemler: [] })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await manuelTaslakAc(c, { ...GECERLI, cari_id: undefined })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('canlı imza: quote_manual_taslak_olustur(p_baslik, p_kalemler); başarıda yalnız teklif kimliği döner', async () => {
    const { c, rpc } = istemci({ data: Q, error: null })
    expect(await manuelTaslakAc(c, GECERLI)).toEqual({ ok: true, id: Q })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('quote_manual_taslak_olustur', { p_baslik: { cari_id: CARI, teklif_turu: 'satis', gecerlilik_gun: 30, currency: 'TRY' }, p_kalemler: [{ product_id: P1, qty: 2, unit_price: 100, tax_rate: 20 }] })
  })

  it('yeni alan (teslim tarihi, resimleri gizle, kalem teslim tarihi, bölüm etiketi) varsa ÜÇ anahtarlı imza çağrılır (istek kimliği null); yoksa eski iki anahtarlı çağrı aynen gider', async () => {
    const { c, rpc } = istemci({ data: Q, error: null })
    await manuelTaslakAc(c, { ...GECERLI, teslim_tarihi: '2027-02-15', resimleri_gizle: true, kalemler: [{ product_id: P1, qty: 2, teslim_tarihi: '2027-02-16', group_label: ' Mutfak ' }] })
    expect(rpc).toHaveBeenLastCalledWith('quote_manual_taslak_olustur', {
      p_baslik: { cari_id: CARI, teklif_turu: 'satis', gecerlilik_gun: 30, currency: 'TRY', teslim_tarihi: '2027-02-15', resimleri_gizle: true },
      p_kalemler: [{ product_id: P1, qty: 2, teslim_tarihi: '2027-02-16', group_label: 'Mutfak' }],
      p_istek_kimligi: null,
    })
    // Yalnız kalemde yeni alan olsa da üç anahtarlı imza (eski imza kalem alanını sessizce yok sayardı).
    await manuelTaslakAc(c, { ...GECERLI, kalemler: [{ product_id: P1, qty: 2, group_label: 'Mutfak' }] })
    expect(rpc.mock.lastCall?.[1]).toHaveProperty('p_istek_kimligi', null)
    // Boş etiket yazı olarak gelse bile kırpılınca boşsa alan yok sayılır: iki anahtarlı çağrı.
    await manuelTaslakAc(c, { ...GECERLI, resimleri_gizle: null, teslim_tarihi: null, kalemler: [{ product_id: P1, qty: 2, group_label: '   ', teslim_tarihi: null }] })
    expect(rpc.mock.lastCall?.[1]).not.toHaveProperty('p_istek_kimligi')
  })

  it('resimleri gizle = false açık seçimdir ve gider (yalnız null/yok atlanır)', () => {
    expect(taslakIsteginiDogrula({ ...GECERLI, resimleri_gizle: false })?.p_baslik).toMatchObject({ resimleri_gizle: false })
    expect(taslakIsteginiDogrula({ ...GECERLI, resimleri_gizle: null })?.p_baslik).not.toHaveProperty('resimleri_gizle')
    expect(taslakIsteginiDogrula({ ...GECERLI, resimleri_gizle: 'evet' })).toBeNull()
  })

  it('yeni alanların sınırları işlevle aynı: tarih gerçek gün ve ≥ 2000-01-01, bölüm ≤100 karakter, denetim karakteri ve yarım vekil yok', () => {
    for (const kotu of ['15.02.2027', '2027-02-30', '1999-12-31', '2027-2-5', 20270215]) expect(taslakIsteginiDogrula({ ...GECERLI, teslim_tarihi: kotu }), String(kotu)).toBeNull()
    const kalem = (ek: Record<string, unknown>) => ({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, ...ek }] })
    for (const kotu of [{ teslim_tarihi: '2027-02-30' }, { teslim_tarihi: '1999-12-31' }, { teslim_tarihi: 5 }, { group_label: 'x'.repeat(101) }, { group_label: 'a\u0007b' }, { group_label: 'a\ud800' }, { group_label: 5 }]) {
      expect(taslakIsteginiDogrula(kalem(kotu)), JSON.stringify(kotu)).toBeNull()
    }
    expect(taslakIsteginiDogrula({ ...GECERLI, teslim_tarihi: '2000-01-01' })).not.toBeNull()
    expect(taslakIsteginiDogrula(kalem({ group_label: 'x'.repeat(100) }))).not.toBeNull()
  })

  it('bozuk yanıt (kimlik değil) kayit-yapilamadi; fırlatan istemci ag; hata iletisi sızmaz', async () => {
    expect(await manuelTaslakAc(istemci({ data: null, error: null }).c, GECERLI)).toEqual({ ok: false, kod: 'kayit-yapilamadi' })
    expect(await manuelTaslakAc(istemci({ data: 'x', error: null }).c, GECERLI)).toEqual({ ok: false, kod: 'kayit-yapilamadi' })
    expect(await manuelTaslakAc(istemci('firlat').c, GECERLI)).toEqual({ ok: false, kod: 'ag' })
    const s = await manuelTaslakAc(istemci({ data: null, error: { code: '22023', message: 'quote_manual_taslak_olustur: cari bulunamadi SELECT gizli' } }).c, GECERLI)
    expect(JSON.stringify(s)).not.toMatch(/cari bulunamadi|SELECT|gizli/)
  })
})

describe('taslakHatasiniEsle', () => {
  it('42501 yetkisiz; 22023 dogrulama; kodsuz/zaman aşımı ag; başka kayit-yapilamadi', () => {
    expect(taslakHatasiniEsle({ code: '42501' })).toBe('yetkisiz')
    expect(taslakHatasiniEsle({ code: '22023' })).toBe('dogrulama')
    expect(taslakHatasiniEsle(null)).toBe('ag')
    expect(taslakHatasiniEsle({ code: '' })).toBe('ag')
    expect(taslakHatasiniEsle({ code: '57014' })).toBe('ag')
    expect(taslakHatasiniEsle({ code: 'XX000' })).toBe('kayit-yapilamadi')
  })
})
