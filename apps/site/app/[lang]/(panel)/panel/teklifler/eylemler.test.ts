import { beforeEach, describe, expect, it, vi } from 'vitest'

import { teklifCsvIndir, teklifSorumluAdaylari, teklifSorumluAta, teklifTaslakAc, teklifUrunAra } from './eylemler'

/** Sunucu eylemi ince kabuktur: kapı ilk ifade, kimlik YALNIZ belirteçten, süzgeç HAM olarak servise gider (doğrulama `disa-aktar.ts`'tedir). */
const sira = vi.hoisted(() => [] as string[])
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemci = vi.hoisted(() => ({ ad: 'istemci' }))
const fabrika = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const disaAktar = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/teklifler/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('@/lib/panel/teklifler/disa-aktar', () => ({ teklifDisaAktar: disaAktar }))
const taslak = vi.hoisted(() => vi.fn())
const arama = vi.hoisted(() => vi.fn())
vi.mock('@/lib/panel/teklifler/taslak-yazma', () => ({ manuelTaslakAc: taslak }))
vi.mock('@/lib/panel/teklifler/urun-arama', () => ({ urunAra: arama }))

const KIM = { oturumRolu: 'super_admin', kiraciId: 'k-1', benimId: 'ben-1' }

beforeEach(() => {
  sira.length = 0
  for (const f of [kapi, fabrika, cagiran, disaAktar, taslak, arama]) f.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockImplementation(async () => {
    sira.push('istemci')
    return istemci
  })
  cagiran.mockResolvedValue(KIM)
  disaAktar.mockResolvedValue({ ok: true, dosyaAdi: 'teklifler.csv', icerik: 'x', satir: 1, kesildi: false })
})

describe('teklifCsvIndir', () => {
  it('kapı geçmezse hiçbir şey çalışmaz (süzgeç verilmiş olsa da)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifCsvIndir('tr', { q: 'x' })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(cagiran).not.toHaveBeenCalled()
    expect(disaAktar).not.toHaveBeenCalled()
  })

  it('kapı istemciden ÖNCE çağrılır', async () => {
    await teklifCsvIndir('tr')
    expect(sira).toEqual(['kapi', 'istemci'])
  })

  it('rol, kiracı ve aktör belirteçtendir; süzgeç yorumlanmadan, HAM olarak servise geçer (doğrulama serviste)', async () => {
    const ham = { hizli: 'acik', q: 'Müşteri', tenant_id: 'baska-kiraci' }
    await teklifCsvIndir('tr', ham)
    const istek = disaAktar.mock.calls[0]?.[1] as { oturumRolu: string; kiraciId: string; aktorId: string; dil: string; suzgec: unknown }
    expect(disaAktar.mock.calls[0]?.[0]).toBe(istemci)
    expect(istek).toMatchObject({ oturumRolu: 'super_admin', kiraciId: 'k-1', aktorId: 'ben-1', dil: 'tr' })
    expect(istek.suzgec).toBe(ham)
  })

  it('süzgeç verilmezse undefined gider; bilinmeyen dil varsayılana düşer', async () => {
    await teklifCsvIndir('xx')
    const istek = disaAktar.mock.calls[0]?.[1] as { suzgec: unknown; dil: string }
    expect(istek.suzgec).toBeUndefined()
    expect(istek.dil).toBe('tr')
  })
})

describe('teklifSorumluAta / teklifSorumluAdaylari', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifSorumluAta(['11111111-1111-4111-8111-111111111111'], 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(teklifSorumluAdaylari()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('geçersiz kimlik RPC\'ye gitmeden dogrulama döner (kapı önce, istemci sonra)', async () => {
    const s = await teklifSorumluAta(['x'], 'y')
    expect(s).toMatchObject({ ok: false, kod: 'dogrulama' })
    expect(sira).toEqual(['kapi', 'istemci'])
  })

  it('kiracı belirteçte yoksa aday okuması sorgu atmadan olculemedi döner', async () => {
    cagiran.mockResolvedValue({ oturumRolu: 'admin', kiraciId: null, benimId: 'ben-1' })
    expect(await teklifSorumluAdaylari()).toEqual({ durum: 'olculemedi' })
  })
})

describe('teklifTaslakAc (STS-169)', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifTaslakAc({})).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(taslak).not.toHaveBeenCalled()
  })

  it('kapı önce, istemci sonra; ham girdi çekirdeğe AYNEN gider ve dönüş aynen döner', async () => {
    taslak.mockResolvedValue({ ok: true, id: '33333333-3333-4333-8333-333333333333' })
    const ham = { contact_name: 'x', kiraci: 'saldirgan', sorumlu: 'baskasi' }
    expect(await teklifTaslakAc(ham)).toEqual({ ok: true, id: '33333333-3333-4333-8333-333333333333' })
    expect(sira).toEqual(['kapi', 'istemci'])
    expect(taslak).toHaveBeenCalledWith(istemci, ham)
    expect(cagiran).not.toHaveBeenCalled()
  })
})

describe('teklifUrunAra (STS-169)', () => {
  it('kapı geçmezse hiçbir şey çalışmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(teklifUrunAra('lineo')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(arama).not.toHaveBeenCalled()
  })

  it('kiracı yalnız belirteçten gelir; yazı ham gider', async () => {
    arama.mockResolvedValue({ ok: true, urunler: [] })
    expect(await teklifUrunAra('lineo')).toEqual({ ok: true, urunler: [] })
    expect(arama).toHaveBeenCalledWith(istemci, 'k-1', 'lineo')
  })
})
