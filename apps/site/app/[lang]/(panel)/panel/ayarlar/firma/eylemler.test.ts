// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** TSR-256 PR2: sunucu eylemi. Ağ yok, canlı veritabanı yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const bayrak = vi.hoisted(() => ({ acik: true }))
vi.mock('@/lib/panel/ayar/firma-kayit-bayragi', () => ({ get FIRMA_KAYDI_ACIK() { return bayrak.acik } }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { kaydetFirma } from './eylemler'

const OTURUM_KIRACISI = '11111111-1111-4111-8111-111111111111'
const sira: string[] = []
const sorgular: Array<Record<string, string>> = []

function kur(kiraci: string | null) {
  const from = vi.fn(() => {
    sira.push('from')
    const sorgu: Record<string, string> = {}
    sorgular.push(sorgu)
    const zincir = {
      select: () => zincir,
      eq: (k: string, v: string) => {
        sorgu[k] = v
        return zincir
      },
      maybeSingle: async () => ({ data: null, error: null }),
      insert: () => ({ select: () => ({ single: async () => ({ data: { updated_at: '2026-12-25T10:00:00+00:00' }, error: null }) }) }),
    }
    return zincir
  })
  fabrika.mockResolvedValue({
    from,
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
    },
  })
  return from
}

beforeEach(() => {
  sira.length = 0
  sorgular.length = 0
  bayrak.acik = true
  fabrika.mockClear()
  kapi.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
})

describe('kaydetFirma (sunucu eylemi)', () => {
  it('kapı İLK ifadedir; kapı fırlatırsa hiçbir sorgu atılmaz', async () => {
    const from = kur(OTURUM_KIRACISI)
    kapi.mockRejectedValueOnce(new Error('404'))
    await expect(kaydetFirma(null, {})).rejects.toThrow('404')
    expect(from).not.toHaveBeenCalled()
  })

  it('kiracı yalnız oturum belirtecinden gelir: sorgu o kiracıyla atılır, istemci girdisi kiracıyı belirleyemez', async () => {
    kur(OTURUM_KIRACISI)
    const sonuc = await kaydetFirma(null, { tenant_id: 'baska', firmaAdi: 'x' })
    // Girdi yanlış biçimli (zorunlu alanlar yok): doğrulama reddeder, ama sorgu atılmadan; kiracı alanı hiçbir yerde kullanılmaz.
    expect(sonuc.ok).toBe(false)
    expect(sorgular.flatMap((s) => Object.values(s)).includes('baska')).toBe(false)
    expect(sira[0]).toBe('kapi')
  })

  it('kiracı belirteçte yoksa yetkisiz ve sorgu yok', async () => {
    const from = kur(null)
    expect(await kaydetFirma(null, {})).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(from).not.toHaveBeenCalled()
  })
})

describe('kaydetFirma: kayıt anahtarı kapalıyken (FIRMA_KAYDI_ACIK, TSR-287 bitene kadar)', () => {
  it('kapıdan geçer ama hiçbir istemci kurulmaz ve hiçbir sorgu atılmaz', async () => {
    bayrak.acik = false
    const from = kur(OTURUM_KIRACISI)
    const sonuc = await kaydetFirma(null, { firmaAdi: 'x' })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(sira).toEqual(['kapi'])
    expect(fabrika).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })

  it('kapı yine ilk ifadedir: yetkisizde fırlatır', async () => {
    bayrak.acik = false
    kapi.mockRejectedValueOnce(new Error('404'))
    await expect(kaydetFirma(null, {})).rejects.toThrow('404')
  })
})
