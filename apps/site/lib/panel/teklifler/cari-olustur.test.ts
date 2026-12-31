import { describe, expect, it, vi } from 'vitest'

import { type CariIstemcisi, cariGirdisiniDogrula, cariIstemcisiMi, cariOlustur } from './cari-olustur'

const CARI = '11111111-1111-4111-8111-111111111111'
const YETKILI = '22222222-2222-4222-8222-222222222222'

function istemci(yanit: { data: unknown; error: { code?: string | null; message?: string | null } | null } | Error): { i: CariIstemcisi; rpc: ReturnType<typeof vi.fn> } {
  const rpc = vi.fn(async () => {
    if (yanit instanceof Error) throw yanit
    return yanit
  })
  return { i: { rpc }, rpc }
}

describe('cariGirdisiniDogrula', () => {
  it('yalnız ünvanla geçerlidir; boşlukları kırpar, yetkili yoksa null', () => {
    expect(cariGirdisiniDogrula({ unvan: '  Deneme AŞ  ' })).toEqual({ p_cari: { unvan: 'Deneme AŞ' }, p_yetkili: null })
  })
  it('ünvan yok/boş, vergi no 9 rakam, bozuk e-posta ve kısa telefon reddedilir', () => {
    expect(cariGirdisiniDogrula({ unvan: '' })).toBeNull()
    expect(cariGirdisiniDogrula({})).toBeNull()
    expect(cariGirdisiniDogrula(null)).toBeNull()
    expect(cariGirdisiniDogrula({ unvan: 'A', vergi_no: '123456789' })).toBeNull()
    expect(cariGirdisiniDogrula({ unvan: 'A', fatura_eposta: 'bozuk' })).toBeNull()
    expect(cariGirdisiniDogrula({ unvan: 'A', yetkili: { tel: '123' } })).toBeNull()
    expect(cariGirdisiniDogrula({ unvan: 'A'.repeat(201) })).toBeNull()
  })
  it('yetkili: boş alanlar atlanır, dolu olan gider; yalnız unvanla yetkili kaydı olmaz', () => {
    expect(cariGirdisiniDogrula({ unvan: 'A', yetkili: { ad: '', tel: '', eposta: '' } })?.p_yetkili).toBeNull()
    expect(cariGirdisiniDogrula({ unvan: 'A', yetkili: { ad: 'Ayşe', tel: '0532 000 00 00', eposta: 'a@b.co' } })?.p_yetkili).toEqual({ ad: 'Ayşe', tel: '0532 000 00 00', eposta: 'a@b.co' })
    expect(cariGirdisiniDogrula({ unvan: 'A', yetkili: { unvan: 'Müdür' } })).toBeNull()
  })
})

describe('cariOlustur', () => {
  it('başarıda kimlikleri döner ve işlevi doğru adla çağırır', async () => {
    const { i, rpc } = istemci({ data: { cari_id: CARI, kod: 'C-0009', yetkili_id: YETKILI }, error: null })
    const s = await cariOlustur(i, { unvan: 'Deneme', yetkili: { ad: 'Ayşe' } })
    expect(s).toEqual({ ok: true, cariId: CARI, kod: 'C-0009', yetkiliId: YETKILI })
    expect(rpc).toHaveBeenCalledWith('cari_yetkili_ile_olustur', { p_cari: { unvan: 'Deneme' }, p_yetkili: { ad: 'Ayşe' } })
  })
  it('geçersiz girdi RPC çağırmaz (dogrulama)', async () => {
    const { i, rpc } = istemci({ data: null, error: null })
    expect(await cariOlustur(i, { unvan: '' })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('hata kodları sabit koda çevrilir; ham ileti sızmaz', async () => {
    expect(await cariOlustur(istemci({ data: null, error: { code: '42501', message: 'gizli ayrıntı' } }).i, { unvan: 'A' })).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await cariOlustur(istemci({ data: null, error: { code: '22023', message: 'x' } }).i, { unvan: 'A' })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await cariOlustur(istemci({ data: null, error: { code: 'XX000', message: 'x' } }).i, { unvan: 'A' })).toEqual({ ok: false, kod: 'kayit-yapilamadi' })
    expect(await cariOlustur(istemci(new Error('ağ')).i, { unvan: 'A' })).toEqual({ ok: false, kod: 'ag' })
  })
  it('biçimsiz başarı yanıtı "kaydedilemedi" demez: doğrulanamadı (ag) anlamı döner', async () => {
    expect(await cariOlustur(istemci({ data: { cari_id: 'x', kod: 'C' }, error: null }).i, { unvan: 'A' })).toEqual({ ok: false, kod: 'ag' })
    expect(await cariOlustur(istemci({ data: null, error: null }).i, { unvan: 'A' })).toEqual({ ok: false, kod: 'ag' })
    expect(await cariOlustur(istemci({ data: [], error: null }).i, { unvan: 'A' })).toEqual({ ok: false, kod: 'ag' })
  })
  it('p_cari yalnız beyaz listedeki alanları taşır (tenant_id, kod, pasif gibi fazlalıklar gitmez)', async () => {
    const { i, rpc } = istemci({ data: { cari_id: CARI, kod: 'C-1', yetkili_id: null }, error: null })
    await cariOlustur(i, { unvan: 'A', tenant_id: '99999999-9999-4999-8999-999999999999', kod: 'C-777', pasif: true })
    expect(rpc).toHaveBeenCalledWith('cari_yetkili_ile_olustur', { p_cari: { unvan: 'A' }, p_yetkili: null })
  })
  it('yetkili kimliği yoksa null döner', async () => {
    const s = await cariOlustur(istemci({ data: { cari_id: CARI, kod: 'C-1', yetkili_id: null }, error: null }).i, { unvan: 'A' })
    expect(s).toEqual({ ok: true, cariId: CARI, kod: 'C-1', yetkiliId: null })
  })
})

describe('cariIstemcisiMi', () => {
  it('yalnız rpc işlevi taşıyan nesneyi kabul eder', () => {
    expect(cariIstemcisiMi({ rpc: () => undefined })).toBe(true)
    expect(cariIstemcisiMi({})).toBe(false)
    expect(cariIstemcisiMi(null)).toBe(false)
  })
})
