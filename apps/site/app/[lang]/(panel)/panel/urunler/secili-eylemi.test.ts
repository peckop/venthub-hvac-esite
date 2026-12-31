// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * URN-435: Ürünler ve Seriler SEÇİLİ dışa aktarma eylemleri. Ağ yok: kapı, Supabase istemcisi, çağıran bilgisi ve okuma katmanı sahte;
 * `seciliDisaAktar` (karar katmanı) GERÇEK koşar. İz INSERT'i `from('admin_audit_log').insert` ile yakalanır.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const urunOku = vi.hoisted(() => vi.fn())
const seriOku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/teklifler/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('@/lib/panel/urunler/secili-okuma', () => ({ seciliUrunDosyaSatirlari: urunOku }))
vi.mock('@/lib/panel/urunler/seri-okuma', () => ({ seciliSerileriOku: seriOku, seriKimlikleriOku: vi.fn() }))
vi.mock('@/lib/panel/urunler/okuma', () => ({ urunKimlikleriOku: vi.fn() }))

import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'

import { seriSecilileriDisaAktar, urunSecilileriDisaAktar } from './kimlik-eylemi'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const BEN = '22222222-2222-4222-8222-222222222222'
const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const sira: string[] = []
const izEkle = vi.fn<(satir: Record<string, unknown>) => Promise<{ error: { code: string } | null }>>()
/** Gerçek sorgu kurucusu gibi `.abortSignal(...)` kabul eder (URN-439): kendisini döndürür. */
const izSinyalli = (satir: Record<string, unknown>) => {
  const sonuc = izEkle(satir)
  return Object.assign(sonuc, { abortSignal: () => sonuc })
}

beforeEach(() => {
  pahaliEylemSiniri.sifirla()
  sira.length = 0
  kapi.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockReset()
  fabrika.mockImplementation(async () => {
    sira.push('istemci')
    return { from: (tablo: string) => ({ insert: (satir: Record<string, unknown>) => (tablo === 'admin_audit_log' ? izSinyalli(satir) : Promise.reject(new Error('beklenmeyen tablo'))) }) }
  })
  cagiran.mockReset()
  cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN })
  izEkle.mockReset()
  izEkle.mockResolvedValue({ error: null })
  urunOku.mockReset()
  seriOku.mockReset()
})

describe('urunSecilileriDisaAktar', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa istemci kurulmaz, okuma ve iz yok', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(urunSecilileriDisaAktar([uuid(1)], 'tr')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(urunOku).not.toHaveBeenCalled()
    expect(izEkle).not.toHaveBeenCalled()
  })

  it('mutlu yol: kiracı belirteçten (istemci kiracı veremez), önce okuma sonra iz, dil okumaya gider', async () => {
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }, { id: uuid(2) }] })
    const s = await urunSecilileriDisaAktar([uuid(1), uuid(2)], 'en')
    expect(s).toEqual({ ok: true, iz: 'yazildi', kayitlar: [{ id: uuid(1) }, { id: uuid(2) }] })
    expect(sira.slice(0, 2)).toEqual(['kapi', 'istemci'])
    expect(urunOku).toHaveBeenCalledWith(expect.anything(), KIRACI, [uuid(1), uuid(2)], 'en', expect.any(AbortSignal))
    expect(izEkle).toHaveBeenCalledTimes(1)
    expect(izEkle.mock.calls[0]?.[0]).toMatchObject({ actor: BEN, tenant_id: KIRACI, table_name: 'katalog_model', action: 'CUSTOM', after: { satir: 2, secili: 2 } })
  })

  it('bilinmeyen dil tr olur', async () => {
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    await urunSecilileriDisaAktar([uuid(1)], 'xx')
    expect(urunOku.mock.calls[0]?.[3]).toBe('tr')
  })

  it('yetkisiz rol: ne okuma ne iz; belirteçte kiracı yoksa da', async () => {
    cagiran.mockResolvedValue({ oturumRolu: 'sales', kiraciId: KIRACI, benimId: BEN })
    expect(await urunSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'yetkisiz' })
    cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: null, benimId: BEN })
    expect(await urunSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(urunOku).not.toHaveBeenCalled()
    expect(izEkle).not.toHaveBeenCalled()
  })

  it('kimlik biçimi bozuk ya da 10.000 üstü: ret, ne okuma ne iz', async () => {
    expect(await urunSecilileriDisaAktar(['x'], 'tr')).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(await urunSecilileriDisaAktar('hepsi', 'tr')).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(await urunSecilileriDisaAktar(Array.from({ length: 10_001 }, (_, i) => uuid(i + 1)), 'tr')).toEqual({ ok: false, hata: 'cok-secim' })
    expect(urunOku).not.toHaveBeenCalled()
    expect(izEkle).not.toHaveBeenCalled()
  })

  it('iz yazılamazsa dosya yok (kayıt dönmez); okuma olculemedi: okunamadi, iz yok', async () => {
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    izEkle.mockResolvedValue({ error: { code: '42501' } })
    const s = await urunSecilileriDisaAktar([uuid(1)], 'tr')
    expect(s).toEqual({ ok: false, hata: 'iz-yazilamadi' })
    expect(s).not.toHaveProperty('kayitlar')
    izEkle.mockReset()
    urunOku.mockResolvedValue({ durum: 'olculemedi' })
    expect(await urunSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
    expect(izEkle).not.toHaveBeenCalled()
  })

  it('istemci kurulamazsa sabit okunamadi (ham hata sızmaz)', async () => {
    fabrika.mockRejectedValue(new Error('gizli ayrıntı'))
    expect(await urunSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
  })
})

describe('seriSecilileriDisaAktar', () => {
  it('kapı ilk; kiracı belirteçten; tablo katalog_aile; iz yazılınca satırlar döner', async () => {
    seriOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(5) }] })
    const s = await seriSecilileriDisaAktar([uuid(5), uuid(6)])
    expect(s).toEqual({ ok: true, iz: 'yazildi', kayitlar: [{ id: uuid(5) }] })
    expect(sira.slice(0, 2)).toEqual(['kapi', 'istemci'])
    expect(seriOku).toHaveBeenCalledWith(expect.anything(), KIRACI, [uuid(5), uuid(6)], expect.any(AbortSignal))
    expect(izEkle.mock.calls[0]?.[0]).toMatchObject({ table_name: 'katalog_aile', tenant_id: KIRACI, after: { satir: 1, secili: 2 } })
  })

  it('kapı reddederse hiçbir şey çalışmaz; yetkisiz rol ve bozuk kimlik: ne okuma ne iz; iz yazılamazsa dosya yok', async () => {
    kapi.mockRejectedValueOnce(new Error('NEXT_NOT_FOUND'))
    await expect(seriSecilileriDisaAktar([uuid(1)])).rejects.toThrow('NEXT_NOT_FOUND')
    expect(seriOku).not.toHaveBeenCalled()
    cagiran.mockResolvedValue({ oturumRolu: null, kiraciId: KIRACI, benimId: BEN })
    expect(await seriSecilileriDisaAktar([uuid(1)])).toEqual({ ok: false, hata: 'yetkisiz' })
    cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN })
    expect(await seriSecilileriDisaAktar(['x'])).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(seriOku).not.toHaveBeenCalled()
    seriOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    izEkle.mockResolvedValue({ error: { code: '42501' } })
    expect(await seriSecilileriDisaAktar([uuid(1)])).toEqual({ ok: false, hata: 'iz-yazilamadi' })
  })
})

/** URN-437: kullanıcı anahtarlı sınır ve tek eşzamanlı eylem. Ret: okuma YOK, iz YOK, ham ayrıntı ve kiracı kimliği YOK. */
describe('pahalı eylem sınırı (URN-437)', () => {
  it('11. dışa aktarma reddedilir: cok-istek, ne okuma ne iz', async () => {
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    for (let i = 0; i < 10; i++) expect((await urunSecilileriDisaAktar([uuid(1)], 'tr')).ok).toBe(true)
    const s = await urunSecilileriDisaAktar([uuid(1)], 'tr')
    expect(s).toEqual({ ok: false, hata: 'cok-istek' })
    expect(JSON.stringify(s)).not.toMatch(new RegExp(`${KIRACI}|${BEN}`))
    expect(urunOku).toHaveBeenCalledTimes(10)
    expect(izEkle).toHaveBeenCalledTimes(10)
    expect(await seriSecilileriDisaAktar([uuid(1)])).toEqual({ ok: false, hata: 'cok-istek' }) // aynı kullanıcı kovası
    expect(seriOku).not.toHaveBeenCalled()
  })

  it('geçersiz/çok seçim kotadan yemez ve kilit almaz: 25 geçersiz istek sonrası geçerli istek geçer; yürüyen eylem varken ret gecersiz-secim kalır', async () => {
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    for (let i = 0; i < 25; i++) expect(await urunSecilileriDisaAktar(['x'], 'tr')).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(await seriSecilileriDisaAktar(Array.from({ length: 10_001 }, (_, i) => uuid(i + 1)))).toEqual({ ok: false, hata: 'cok-secim' })
    expect((await urunSecilileriDisaAktar([uuid(1)], 'tr')).ok).toBe(true)
    for (let i = 0; i < 9; i++) expect((await urunSecilileriDisaAktar([uuid(1)], 'tr')).ok).toBe(true) // 10 kabul: kota hâlâ 25 geçersizden etkilenmedi
    let bitir: (v: { durum: 'tamam'; kayitlar: { id: string }[] }) => void = () => undefined
    pahaliEylemSiniri.sifirla()
    urunOku.mockImplementationOnce(() => new Promise((res) => { bitir = res }))
    const ilk = urunSecilileriDisaAktar([uuid(1)], 'tr')
    await vi.waitFor(() => expect(urunOku).toHaveBeenCalledTimes(11)) // 10 önceki kabul + yürüyen eylem
    expect(await urunSecilileriDisaAktar(['x'], 'tr')).toEqual({ ok: false, hata: 'gecersiz-secim' })
    bitir({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    await ilk
  })

  it('başka kullanıcı ve başka kiracı etkilenmez', async () => {
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    for (let i = 0; i < 10; i++) await urunSecilileriDisaAktar([uuid(1)], 'tr')
    cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: uuid(900) })
    expect((await urunSecilileriDisaAktar([uuid(1)], 'tr')).ok).toBe(true)
    cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: uuid(901), benimId: BEN })
    expect((await urunSecilileriDisaAktar([uuid(1)], 'tr')).ok).toBe(true)
  })

  it('paralel ikinci dışa aktarma reddedilir (okuma ve iz bir kez); ilk bitince kilit açılır', async () => {
    let bitir: (v: { durum: 'tamam'; kayitlar: { id: string }[] }) => void = () => undefined
    urunOku.mockImplementationOnce(() => new Promise((res) => { bitir = res }))
    const ilk = urunSecilileriDisaAktar([uuid(1)], 'tr')
    await vi.waitFor(() => expect(urunOku).toHaveBeenCalledTimes(1))
    expect(await urunSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'cok-istek' })
    expect(await seriSecilileriDisaAktar([uuid(1)])).toEqual({ ok: false, hata: 'cok-istek' })
    expect(urunOku).toHaveBeenCalledTimes(1)
    expect(seriOku).not.toHaveBeenCalled()
    expect(izEkle).not.toHaveBeenCalled()
    bitir({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    expect((await ilk).ok).toBe(true)
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    expect((await urunSecilileriDisaAktar([uuid(1)], 'tr')).ok).toBe(true)
  })

  it('ilk eylem HATA (okuma fırlatır) ya da iz hatasıyla bitse de kilit açılır', async () => {
    let patla: (e: Error) => void = () => undefined
    urunOku.mockImplementationOnce(() => new Promise((_res, rej) => { patla = rej }))
    const ilk = urunSecilileriDisaAktar([uuid(1)], 'tr')
    await vi.waitFor(() => expect(urunOku).toHaveBeenCalledTimes(1))
    expect(await urunSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'cok-istek' })
    patla(new Error('gizli ayrıntı'))
    expect(await ilk).toEqual({ ok: false, hata: 'okunamadi' })
    urunOku.mockResolvedValue({ durum: 'tamam', kayitlar: [{ id: uuid(1) }] })
    izEkle.mockResolvedValueOnce({ error: { code: '42501' } })
    expect(await urunSecilileriDisaAktar([uuid(1)], 'tr')).toEqual({ ok: false, hata: 'iz-yazilamadi' })
    expect((await urunSecilileriDisaAktar([uuid(1)], 'tr')).ok).toBe(true)
  })
})
