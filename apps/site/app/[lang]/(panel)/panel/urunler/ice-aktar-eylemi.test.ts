// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BUTCE_MS } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'

/** URN-409: içe aktarma yazma eylemi. Ağ yok, canlı veritabanı yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { iceAktarBaglamiOku, iceAktarYaz } from './ice-aktar-eylemi'

const OTURUM_KIRACISI = '11111111-1111-4111-8111-111111111111'
const SERI = '22222222-2222-4222-8222-222222222222'
const sira: string[] = []

function kur(kiraci: string | null, yazmaSonrasi?: () => void) {
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    sira.push(ad)
    void arg
    yazmaSonrasi?.()
    return { data: { id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', updated_at: '2026-12-26T10:00:00+00:00', islem: 'ekle' }, error: null }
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

const satir = { tur: 'yeni', satirNo: 2, kod: 'FAN-1', ad: 'Fan 1', seriId: SERI, teknik: {}, sitede: null }
const sonraki = (n: number) => ({ ...satir, satirNo: n, kod: `FAN-${n}` })

beforeEach(() => {
  kapi.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockReset()
  sira.length = 0
})

afterEach(() => {
  vi.useRealTimers()
})

describe('iceAktarYaz', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa Supabase istemcisi bile kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(iceAktarYaz([satir])).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('parça YAPISI bozuk (dizi değil, boş, çift satır no, çift kod): tümden girdi hatası, istemci kurulmaz', async () => {
    expect(await iceAktarYaz('x')).toEqual({ ok: false, hata: 'girdi' })
    expect(await iceAktarYaz([])).toEqual({ ok: false, hata: 'girdi' })
    expect(await iceAktarYaz([satir, { ...sonraki(3), satirNo: 2 }])).toEqual({ ok: false, hata: 'girdi' })
    expect(await iceAktarYaz([satir, { ...sonraki(3), kod: 'FAN-1' }])).toEqual({ ok: false, hata: 'girdi' })
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('yalnız geçersiz satır (bilinmeyen alan): RPC yok, istemci kurulmaz; satır "dogrulama" hata kaydıyla raporlanır', async () => {
    const sonuc = await iceAktarYaz([{ ...satir, kaynak: 'unopim' }])
    expect(sonuc).toEqual({
      ok: true,
      rapor: { eklenen: 0, guncellenen: 0, degismeyen: 0, hatalar: [{ satirNo: 2, kod: 'FAN-1', hata: 'dogrulama' }], atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [] },
    })
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('belirteçte kiracı yok: yetkisiz, RPC çağrılmaz', async () => {
    const rpc = kur(null)
    expect(await iceAktarYaz([satir])).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('kiracı OTURUM belirtecinden gelir (imzada yok); yazma sonrası rapor sabit şekil, sızıntı yok', async () => {
    const rpc = kur(OTURUM_KIRACISI)
    const tamam = await iceAktarYaz([satir])
    expect(tamam).toEqual({ ok: true, rapor: { eklenen: 1, guncellenen: 0, degismeyen: 0, hatalar: [], atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [2] } })
    expect(sira[0]).toBe('kapi')
    expect(rpc).toHaveBeenCalledWith('katalog_urun_ekle', expect.objectContaining({ p_tenant_id: OTURUM_KIRACISI }))
    expect(JSON.stringify(tamam)).not.toContain(OTURUM_KIRACISI)
  })

  it('yazma istemcisi yöntem (csv) ve çağrıya özgü oturum UUID başlıklarıyla kurulur; her çağrı yeni UUID', async () => {
    kur(OTURUM_KIRACISI)
    await iceAktarYaz([satir])
    await iceAktarYaz([satir])
    const [bir, iki] = fabrika.mock.calls.map((c) => c[0] as Record<string, string> | undefined)
    expect(bir?.['x-degisiklik-yontemi']).toBe('csv')
    expect(bir?.['x-degisiklik-oturumu']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(iki?.['x-degisiklik-oturumu']).not.toBe(bir?.['x-degisiklik-oturumu'])
  })

  it('istemcinin gönderdiği kiracı alanı satırı geçersiz kılar (yazılmaz) ama parçanın kalanı yazılır', async () => {
    const rpc = kur(OTURUM_KIRACISI)
    const sonuc = await iceAktarYaz([satir, { ...sonraki(3), tenantId: 'baska' }])
    expect(sonuc).toMatchObject({ ok: true, rapor: { eklenen: 1, hatalar: [{ satirNo: 3, kod: 'FAN-3', hata: 'dogrulama' }], yazilanSatirlar: [2] } })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(sonuc)).not.toContain('baska')
  })

  it('TEK uzun hücre 100 satırlık parçayı düşürmez: yalnız o satır hata alır, 99 satır yazılır', async () => {
    const rpc = kur(OTURUM_KIRACISI)
    const parca = Array.from({ length: 100 }, (_, i) => ({ ...satir, satirNo: i + 2, kod: `K-${i}`, ad: i === 41 ? 'a'.repeat(201) : `Model ${i}` }))
    const sonuc = await iceAktarYaz(parca)
    expect(sonuc).toMatchObject({ ok: true, rapor: { eklenen: 99, hatalar: [{ satirNo: 43, kod: 'K-41', hata: 'dogrulama' }] } })
    expect(rpc).toHaveBeenCalledTimes(99)
  })
})

describe('süre bütçesi (BUTCE_MS)', () => {
  const saatiKur = () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'))
  }

  it('bütçe dolunca eylem kendi durur: kalan satırlar DENENMEZ ve "yazilmadi" raporlanır; yazılan satırlar yazılı kalır', async () => {
    saatiKur()
    const rpc = kur(OTURUM_KIRACISI, () => vi.setSystemTime(Date.now() + BUTCE_MS + 1))
    const sonuc = await iceAktarYaz([satir, sonraki(3), sonraki(4)])
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(sonuc).toMatchObject({
      ok: true,
      rapor: {
        eklenen: 1,
        yazilanSatirlar: [2],
        hatalar: [{ satirNo: 3, kod: 'FAN-3', hata: 'yazilmadi' }, { satirNo: 4, kod: 'FAN-4', hata: 'yazilmadi' }],
      },
    })
  })

  it('bütçenin TAM sınırında durmaz (yalnız aşınca durur)', async () => {
    saatiKur()
    const rpc = kur(OTURUM_KIRACISI, () => vi.setSystemTime(Date.now() + BUTCE_MS))
    const sonuc = await iceAktarYaz([satir, sonraki(3)])
    expect(sonuc).toMatchObject({ ok: true, rapor: { eklenen: 2, hatalar: [] } })
    // birinci satırdan sonra geçen süre tam BUTCE_MS: ikinci satır yine yazılır, iki RPC beklenir
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('bütçe 45 saniyedir (platform zaman aşımından önce durmak için)', () => {
    expect(BUTCE_MS).toBe(45_000)
  })
})

describe('iceAktarBaglamiOku (URN-408)', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa Supabase istemcisi bile kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(iceAktarBaglamiOku()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('belirteçte kiracı yok: yetkisiz ve hiçbir okuma yok; kiracı imzada ve dönüşte yoktur', async () => {
    const rpc = kur(null)
    expect(await iceAktarBaglamiOku()).toEqual({ durum: 'yetkisiz' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('istemci kurulamazsa fırlatmaz: olculemedi', async () => {
    fabrika.mockRejectedValue(new Error('ag yok'))
    expect(await iceAktarBaglamiOku()).toEqual({ durum: 'olculemedi' })
  })
})
