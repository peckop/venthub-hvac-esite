// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** URN-435: Görseller SEÇİLİ dışa aktarma eylemi. Ağ yok: kapı, istemci, çağıran bilgisi ve okuma sahte; karar katmanı (`seciliDisaAktar`) gerçek koşar. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const gorselOku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/teklifler/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('@/lib/panel/gorseller/okuma', () => ({ seciliGorselleriOku: gorselOku, gorselKimlikleriOku: vi.fn() }))
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: vi.fn() }))

import { gorselSecilileriDisaAktar } from './kimlik-eylemi'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const BEN = '22222222-2222-4222-8222-222222222222'
const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const izEkle = vi.fn<(satir: Record<string, unknown>) => Promise<{ error: { code: string } | null }>>()

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  fabrika.mockReset()
  fabrika.mockImplementation(async () => ({ from: () => ({ insert: izEkle }) }))
  cagiran.mockReset()
  cagiran.mockResolvedValue({ oturumRolu: 'admin', kiraciId: KIRACI, benimId: BEN })
  izEkle.mockReset()
  izEkle.mockResolvedValue({ error: null })
  gorselOku.mockReset()
})

describe('gorselSecilileriDisaAktar', () => {
  it('kapı reddederse istemci kurulmaz, okuma ve iz yok', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(gorselSecilileriDisaAktar([uuid(1)], 'tr')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(gorselOku).not.toHaveBeenCalled()
    expect(izEkle).not.toHaveBeenCalled()
  })

  it('mutlu yol: kiracı belirteçten, dil okumaya gider, iz yazılınca satırlar döner', async () => {
    gorselOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }, { id: uuid(2) }, { id: uuid(3) }] })
    const s = await gorselSecilileriDisaAktar([uuid(1), uuid(2), uuid(3)], 'en')
    expect(s).toEqual({ ok: true, iz: 'yazildi', kayitlar: [{ id: uuid(1) }, { id: uuid(2) }, { id: uuid(3) }] })
    expect(gorselOku).toHaveBeenCalledWith(expect.anything(), KIRACI, [uuid(1), uuid(2), uuid(3)], 'en')
    expect(izEkle.mock.calls[0]?.[0]).toMatchObject({ actor: BEN, tenant_id: KIRACI, table_name: 'katalog_model_gorsel', action: 'CUSTOM', after: { satir: 3, secili: 3 } })
  })

  it('yetkisiz rol, bozuk kimlik ve sınır aşımı: ne okuma ne iz', async () => {
    cagiran.mockResolvedValue({ oturumRolu: 'viewer', kiraciId: KIRACI, benimId: BEN })
    expect(await gorselSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'yetkisiz' })
    cagiran.mockResolvedValue({ oturumRolu: 'admin', kiraciId: KIRACI, benimId: BEN })
    expect(await gorselSecilileriDisaAktar(['../x'], 'tr')).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(await gorselSecilileriDisaAktar(Array.from({ length: 10_001 }, (_, i) => uuid(i + 1)), 'tr')).toEqual({ ok: false, hata: 'cok-secim' })
    expect(gorselOku).not.toHaveBeenCalled()
    expect(izEkle).not.toHaveBeenCalled()
  })

  it('iz yazılamazsa dosya yok; okuma olculemedi ise okunamadi ve iz yok; istemci fırlatırsa sabit okunamadi', async () => {
    gorselOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    izEkle.mockResolvedValue({ error: { code: '42501' } })
    const s = await gorselSecilileriDisaAktar([uuid(1)], 'tr')
    expect(s).toEqual({ ok: false, hata: 'iz-yazilamadi' })
    expect(s).not.toHaveProperty('kayitlar')
    izEkle.mockReset()
    gorselOku.mockResolvedValue({ durum: 'olculemedi' })
    expect(await gorselSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
    expect(izEkle).not.toHaveBeenCalled()
    fabrika.mockRejectedValue(new Error('gizli'))
    expect(await gorselSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
  })
})
