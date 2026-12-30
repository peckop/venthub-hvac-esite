import { describe, expect, it, vi } from 'vitest'

import { SORUMLU_EN_COK_TEKLIF, sorumluAta, sorumluDegistirebilirMi, sorumluHatasiniEsle, type SorumluIstemcisi, type YetkiIstemcisi } from './sorumlu-yazma'

const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'
const T3 = '33333333-3333-4333-8333-333333333333'
const K = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

type Yanit = { data: unknown; error: { code?: string | null; message?: string | null } | null }
const tamam = (): Yanit => ({ data: { degisti: true }, error: null })

function istemci(yanitlar: readonly (Yanit | 'firlat')[]): { c: SorumluIstemcisi; rpc: ReturnType<typeof vi.fn> } {
  let i = 0
  const rpc = vi.fn(async (_ad: string, _b: { p_quote: string; p_user: string | null }) => {
    const y = yanitlar[Math.min(i, yanitlar.length - 1)]
    i += 1
    if (y === 'firlat' || y === undefined) throw new Error('ag')
    return y
  })
  return { c: { rpc }, rpc }
}

describe('sorumluAta: girdi doğrulama (RPC\'ye gitmeden)', () => {
  it('UUID olmayan kullanıcı, boş/UUID olmayan/çok teklif listesi: dogrulama ve RPC çağrılmaz', async () => {
    const { c, rpc } = istemci([tamam()])
    expect(await sorumluAta(c, { teklifler: [T1], kullanici: 'x' })).toMatchObject({ ok: false, kod: 'dogrulama', atanan: 0 })
    expect(await sorumluAta(c, { teklifler: [T1], kullanici: null })).toMatchObject({ ok: false, kod: 'dogrulama' })
    expect(await sorumluAta(c, { teklifler: [], kullanici: K })).toMatchObject({ ok: false, kod: 'dogrulama' })
    expect(await sorumluAta(c, { teklifler: ['abc'], kullanici: K })).toMatchObject({ ok: false, kod: 'dogrulama' })
    expect(await sorumluAta(c, { teklifler: 'x', kullanici: K })).toMatchObject({ ok: false, kod: 'dogrulama' })
    const cok = Array.from({ length: SORUMLU_EN_COK_TEKLIF + 1 }, (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`)
    expect(await sorumluAta(c, { teklifler: cok, kullanici: K })).toMatchObject({ ok: false, kod: 'dogrulama' })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('sorumluAta: canlı imza ve sonuç', () => {
  it('her teklif için quote_sorumlu_ata(p_quote, p_user) çağrılır; yinelenen kimlik tek çağrı', async () => {
    const { c, rpc } = istemci([tamam()])
    const s = await sorumluAta(c, { teklifler: [T1, T2, T1], kullanici: K })
    expect(s).toEqual({ ok: true, atanan: 2 })
    expect(rpc.mock.calls).toEqual([
      ['quote_sorumlu_ata', { p_quote: T1, p_user: K }],
      ['quote_sorumlu_ata', { p_quote: T2, p_user: K }],
    ])
  })

  it('değişmeyen (idempotent) çağrı da başarıdır', async () => {
    const { c } = istemci([{ data: { degisti: false }, error: null }])
    expect(await sorumluAta(c, { teklifler: [T1], kullanici: K })).toEqual({ ok: true, atanan: 1 })
  })

  it('bozuk yanıt (veri yok) kayit-yapilamadi', async () => {
    const { c } = istemci([{ data: null, error: null }])
    expect(await sorumluAta(c, { teklifler: [T1], kullanici: K })).toMatchObject({ ok: false, kod: 'kayit-yapilamadi', hatali: [{ id: T1, kod: 'kayit-yapilamadi' }] })
  })
})

describe('sorumluAta: hata hâlleri', () => {
  it('yetkisiz (42501) ilk çağrıda döngüyü keser; kalan teklifler denenmez ama aynı kodla hatalı listesine girer', async () => {
    const { c, rpc } = istemci([{ data: null, error: { code: '42501', message: 'yetkisiz' } }])
    const s = await sorumluAta(c, { teklifler: [T1, T2, T3], kullanici: K })
    expect(s).toEqual({
      ok: false,
      atanan: 0,
      hatali: [
        { id: T1, kod: 'yetkisiz' },
        { id: T2, kod: 'yetkisiz' },
        { id: T3, kod: 'yetkisiz' },
      ],
      kod: 'yetkisiz',
    })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('hedef kullanıcı silinmiş/personel değil (P0422) döngüyü keser', async () => {
    const { c, rpc } = istemci([{ data: null, error: { code: 'P0422', message: 'hedef kullanici bu kiracinin personeli degil' } }])
    expect(await sorumluAta(c, { teklifler: [T1, T2], kullanici: K })).toMatchObject({
      ok: false,
      kod: 'hedef-gecersiz',
      hatali: [
        { id: T1, kod: 'hedef-gecersiz' },
        { id: T2, kod: 'hedef-gecersiz' },
      ],
    })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('bir kısmı atandıktan sonra kesilirse atanan korunur, denenmeyenler hatalıya girer (sayı eksik yazılmaz)', async () => {
    const { c, rpc } = istemci([tamam(), { data: null, error: { code: '42501', message: 'yetkisiz' } }])
    const s = await sorumluAta(c, { teklifler: [T1, T2, T3], kullanici: K })
    expect(s).toEqual({
      ok: false,
      atanan: 1,
      hatali: [
        { id: T2, kod: 'yetkisiz' },
        { id: T3, kod: 'yetkisiz' },
      ],
      kod: 'yetkisiz',
    })
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('silinmiş teklif (P0002) yalnız o teklifi hatalı yapar; ötekiler atanır (kısmi başarı)', async () => {
    const { c } = istemci([tamam(), { data: null, error: { code: 'P0002', message: 'teklif bulunamadi' } }, tamam()])
    const s = await sorumluAta(c, { teklifler: [T1, T2, T3], kullanici: K })
    expect(s).toEqual({ ok: false, atanan: 2, hatali: [{ id: T2, kod: 'teklif-yok' }], kod: 'teklif-yok' })
  })

  it('ağ kopması (kodsuz hata ya da fırlatma) ag; ham ileti sonuçta yoktur', async () => {
    const { c } = istemci([{ data: null, error: { code: '', message: 'SECRET sql detail' } }])
    const s = await sorumluAta(c, { teklifler: [T1], kullanici: K })
    expect(s).toMatchObject({ ok: false, kod: 'ag' })
    expect(JSON.stringify(s)).not.toContain('SECRET')
    const f = istemci(['firlat'])
    expect(await sorumluAta(f.c, { teklifler: [T1], kullanici: K })).toMatchObject({ ok: false, kod: 'ag' })
  })

  it('bilinmeyen kod ve 22023 kayit-yapilamadi', () => {
    expect(sorumluHatasiniEsle({ code: '22023', message: 'teklif zorunlu' })).toBe('kayit-yapilamadi')
    expect(sorumluHatasiniEsle({ code: 'XX000', message: 'x' })).toBe('kayit-yapilamadi')
    expect(sorumluHatasiniEsle(null)).toBe('ag')
  })
})

describe('sorumluDegistirebilirMi', () => {
  const sahte = (yanit: Yanit | 'firlat'): YetkiIstemcisi => ({
    rpc: async (ad, b) => {
      expect(ad).toBe('erp_yetki_alan_k')
      expect(b).toEqual({ p_alan: 'teklif', p_eylem: 'degistir' })
      if (yanit === 'firlat') throw new Error('x')
      return yanit
    },
  })

  it('yalnız true yanıtı açar; false, hata ve fırlatma kapalı', async () => {
    expect(await sorumluDegistirebilirMi(sahte({ data: true, error: null }))).toBe(true)
    expect(await sorumluDegistirebilirMi(sahte({ data: false, error: null }))).toBe(false)
    expect(await sorumluDegistirebilirMi(sahte({ data: null, error: { code: '42501' } }))).toBe(false)
    expect(await sorumluDegistirebilirMi(sahte('firlat'))).toBe(false)
  })
})
