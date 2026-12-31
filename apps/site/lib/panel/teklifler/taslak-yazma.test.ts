import { describe, expect, it, vi, type Mock } from 'vitest'

import { manuelTaslakAc, TASLAK_EN_COK_KALEM, taslakHatasiniEsle, taslakIsteginiDogrula, type TaslakIstemcisi } from './taslak-yazma'

const P1 = '11111111-1111-4111-8111-111111111111'
const P2 = '22222222-2222-4222-8222-222222222222'
const Q = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

type Yanit = { data: unknown; error: { code?: string | null; message?: string | null } | null }

function istemci(yanit: Yanit | 'firlat'): { c: TaslakIstemcisi; rpc: Mock<TaslakIstemcisi['rpc']> } {
  const rpc = vi.fn<TaslakIstemcisi['rpc']>(async () => {
    if (yanit === 'firlat') throw new Error('ag')
    return yanit
  })
  return { c: { rpc }, rpc }
}

const GECERLI = { contact_name: 'Ayşe Müşteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00', kalemler: [{ product_id: P1, qty: 2, unit_price: 100, tax_rate: 20 }] }

describe('taslakIsteginiDogrula: işlevle aynı sınırlar', () => {
  it('geçerli istek RPC biçimine çevrilir (kırpılmış metin, yalnız verilen alanlar)', () => {
    expect(taslakIsteginiDogrula({ ...GECERLI, contact_name: '  Ayşe  ', currency: 'EUR', kalemler: [{ product_id: P1, qty: 3, note: ' not ' }, { product_id: P2, qty: 1, note: '   ' }] })).toEqual({
      p_baslik: { contact_name: 'Ayşe', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00', currency: 'EUR' },
      p_kalemler: [{ product_id: P1, qty: 3, note: 'not' }, { product_id: P2, qty: 1 }],
    })
  })

  it('kimlik üçlüsü zorunlu: eksik/boşluk/denetim karakteri/geçersiz e-posta/uzun değer reddedilir', () => {
    for (const kotu of [
      { contact_name: '' }, { contact_name: '   ' }, { contact_name: 'a\u0007b' }, { contact_name: 'a'.repeat(201) },
      { contact_email: 'yok' }, { contact_email: 'a@b' }, { contact_email: `${'a'.repeat(250)}@b.cc` },
      { contact_phone: '' }, { contact_phone: '1'.repeat(41) }, { contact_phone: '1\u007f2' },
    ]) {
      expect(taslakIsteginiDogrula({ ...GECERLI, ...kotu }), JSON.stringify(kotu)).toBeNull()
    }
    expect(taslakIsteginiDogrula(null)).toBeNull()
    expect(taslakIsteginiDogrula('x')).toBeNull()
  })

  it('para birimi 3 büyük harf; kalem sayısı 1..50; qty 1..9999 tamsayı; fiyat/KDV sınırları ve ondalık; not ≤500; UUID olmayan ürün', () => {
    const k = (ek: Record<string, unknown>) => ({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, ...ek }] })
    expect(taslakIsteginiDogrula({ ...GECERLI, currency: 'try' })).toBeNull()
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

  it('iskonto alanı iletilmez (işlev yalnız 0 kabul eder; çekirdek hiç yollamaz)', () => {
    const d = taslakIsteginiDogrula({ ...GECERLI, kalemler: [{ product_id: P1, qty: 1, discount_rate: 10 }] })
    expect(d?.p_kalemler[0]).toEqual({ product_id: P1, qty: 1 })
  })
})

describe('manuelTaslakAc', () => {
  it('geçersiz girdi RPC çağırmaz (dogrulama)', async () => {
    const { c, rpc } = istemci({ data: Q, error: null })
    expect(await manuelTaslakAc(c, { ...GECERLI, kalemler: [] })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('canlı imza: quote_manual_taslak_olustur(p_baslik, p_kalemler); başarıda yalnız teklif kimliği döner', async () => {
    const { c, rpc } = istemci({ data: Q, error: null })
    expect(await manuelTaslakAc(c, GECERLI)).toEqual({ ok: true, id: Q })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('quote_manual_taslak_olustur', { p_baslik: { contact_name: 'Ayşe Müşteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00' }, p_kalemler: [{ product_id: P1, qty: 2, unit_price: 100, tax_rate: 20 }] })
  })

  it('bozuk yanıt (kimlik değil) kayit-yapilamadi; fırlatan istemci ag; hata iletisi sızmaz', async () => {
    expect(await manuelTaslakAc(istemci({ data: null, error: null }).c, GECERLI)).toEqual({ ok: false, kod: 'kayit-yapilamadi' })
    expect(await manuelTaslakAc(istemci({ data: 'x', error: null }).c, GECERLI)).toEqual({ ok: false, kod: 'kayit-yapilamadi' })
    expect(await manuelTaslakAc(istemci('firlat').c, GECERLI)).toEqual({ ok: false, kod: 'ag' })
    const s = await manuelTaslakAc(istemci({ data: null, error: { code: '22023', message: 'quote_manual_taslak_olustur: urun bulunamadi SELECT gizli' } }).c, GECERLI)
    expect(JSON.stringify(s)).not.toMatch(/urun bulunamadi|SELECT|gizli/)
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
