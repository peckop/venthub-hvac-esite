// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** TSR-260 PR2: sunucu eylemleri. Ağ yok, canlı veritabanı yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { ekleUrun, kaydetUrun, seriEkle } from './eylemler'

const OTURUM_KIRACISI = '11111111-1111-4111-8111-111111111111'
const ID = '33333333-3333-4333-8333-333333333333'
const SERI = '22222222-2222-4222-8222-222222222222'
const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const sira: string[] = []

function kur(kiraci: string | null) {
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    sira.push(ad)
    void arg
    if (ad === 'katalog_panel_model_liste')
      return { data: { toplam: 1, sayfa: 1, boyut: 200, satirlar: [{ id: ID, sku: 'FAN-1', ad_tr: 'Fan', durum: 'taslak', teklif_modu: false, gorsel_sayisi: 0, kaynak: 'unopim' }] }, error: null }
    if (ad === 'katalog_panel_model_oku') return { data: { id: ID, sku: 'FAN-1', ad_tr: 'Fan', durum: 'taslak', teklif_modu: false, kdv_orani: 20, kaynak: 'unopim', updated_at: DAMGA, teknik: {} }, error: null }
    return { data: { id: ID, sku: 'FAN-1', updated_at: '2026-12-25T10:00:00+00:00', islem: 'guncelle' }, error: null }
  })
  fabrika.mockResolvedValue({
    rpc,
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
    },
  })
  return rpc
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockReset()
  sira.length = 0
})

describe('kaydetUrun / ekleUrun', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa Supabase istemcisi bile kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(kaydetUrun('FAN-1', DAMGA, { durum: 'yayinda' })).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(ekleUrun({ sku: 'A-1' })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('kiracı kimliği YALNIZ oturumdan gelir; imzada kiracı yok, gövdedeki tenant_id reddedilir', async () => {
    const rpc = kur(OTURUM_KIRACISI)
    expect(kaydetUrun.length).toBe(3)
    expect(ekleUrun.length).toBe(1)
    const s = await kaydetUrun('FAN-1', DAMGA, { durum: 'yayinda' })
    expect(s).toEqual({ ok: true, islem: 'guncelle', sku: 'FAN-1', guncelleme: '2026-12-25T10:00:00+00:00' })
    expect(sira[0]).toBe('kapi')
    for (const [, arg] of rpc.mock.calls) {
      const kimlik = (arg as Record<string, unknown>).p_tenant_id ?? (arg as Record<string, unknown>).p_tenant
      expect(kimlik).toBe(OTURUM_KIRACISI)
    }
    const kotu = await kaydetUrun('FAN-1', DAMGA, { durum: 'yayinda', tenant_id: '99999999-9999-4999-8999-999999999999' })
    expect(kotu).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
  })

  it('belirteçte kiracı yoksa yetkisiz, hiçbir RPC çağrılmaz', async () => {
    const rpc = kur(null)
    expect(await kaydetUrun('FAN-1', DAMGA, { durum: 'yayinda' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(await ekleUrun({ sku: 'A-1', aile_id: SERI, ad_tr: 'Ad' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('ekleUrun: oturum kiracısıyla katalog_urun_ekle çağrılır', async () => {
    const rpc = kur(OTURUM_KIRACISI)
    await ekleUrun({ sku: 'a-1', aile_id: SERI, ad_tr: 'Ad' })
    const c = rpc.mock.calls.find(([ad]) => ad === 'katalog_urun_ekle')
    expect((c?.[1] as Record<string, unknown>).p_tenant_id).toBe(OTURUM_KIRACISI)
  })
})

/** URN-409: "+ Yeni seri" eylemi. Yeni DB yazan yol: kapı ilk iş, kiracı oturumdan, istemciden alınmaz. */
describe('seriEkle', () => {
  const TUR = '44444444-4444-4444-8444-444444444444'
  const MARKA = '55555555-5555-4555-8555-555555555555'
  const girdi = { ad_tr: 'Yeni Seri', kategori_id: TUR, marka_id: MARKA }

  function kurSeri(kiraci: string | null, yanit: Record<string, unknown> | { hata: string }) {
    const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
      sira.push(ad)
      void arg
      if ('hata' in yanit) return { data: null, error: { code: yanit.hata, message: 'ham ayrinti' } }
      return { data: yanit, error: null }
    })
    fabrika.mockResolvedValue({
      rpc,
      auth: {
        getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
        getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
      },
    })
    return rpc
  }

  const SERI_YANITI = { id: SERI, kod: 'yeni-seri', ad_tr: 'Yeni Seri', kategori_id: TUR, durum: 'taslak', updated_at: '2026-12-29T10:00:00+00:00', islem: 'ekle' }

  it('panelKapisi İLK iş: kapı 404 fırlatırsa Supabase istemcisi bile kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(seriEkle(girdi)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('imzada kiracı yok; katalog_seri_ekle oturum kiracısıyla çağrılır, gövdedeki tenant_id reddedilir', async () => {
    const rpc = kurSeri(OTURUM_KIRACISI, SERI_YANITI)
    expect(seriEkle.length).toBe(1)
    const s = await seriEkle(girdi)
    expect(s).toEqual({ ok: true, islem: 'ekle', id: SERI, kod: 'yeni-seri', ad: 'Yeni Seri', kategoriId: TUR, durum: 'taslak', guncelleme: '2026-12-29T10:00:00+00:00', markaId: null, markaIslem: null })
    expect(sira[0]).toBe('kapi')
    expect(rpc).toHaveBeenCalledTimes(1)
    const [ad, arg] = rpc.mock.calls[0] ?? []
    expect(ad).toBe('katalog_seri_ekle')
    expect((arg as Record<string, unknown>).p_tenant_id).toBe(OTURUM_KIRACISI)
    const kotu = await seriEkle({ ...girdi, tenant_id: '99999999-9999-4999-8999-999999999999' })
    expect(kotu).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('belirteçte kiracı yoksa yetkisiz, RPC çağrılmaz', async () => {
    const rpc = kurSeri(null, SERI_YANITI)
    expect(await seriEkle(girdi)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('islem=var: mevcut seri döner, ekleme olarak sayılmaz', async () => {
    kurSeri(OTURUM_KIRACISI, { ...SERI_YANITI, islem: 'var' })
    expect(await seriEkle(girdi)).toMatchObject({ ok: true, islem: 'var', id: SERI })
  })

  it('RPC hatası istemciye yalnız sabit kod olarak gider (ham ayrıntı sızmaz)', async () => {
    kurSeri(OTURUM_KIRACISI, { hata: '23514' })
    const s = await seriEkle(girdi)
    expect(s).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { tur: 'gecersiz' } } })
    expect(JSON.stringify(s)).not.toContain('ham ayrinti')
  })
})
