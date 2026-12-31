import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import type { FanVeriSeti } from '@/lib/hesaplayici/fan-tipler'
import { BELLEK_OMRU_MS, EN_COK_GIRDI, YENILEME_HATA_BEKLEMESI_MS, fanVeriBellegiAnahtari, fanVeriBellegindenOku, fanVeriBellegiSifirla, fanVeriBelleginiDusur } from './fan-veri-bellegi'

const surum = (ad: string): FanVeriSeti => ({ ...FAN_FIKSTUR, dal: { ...FAN_FIKSTUR.dal, surum: ad } })
const bekle = (): Promise<void> => new Promise((coz) => setTimeout(coz, 0))

describe('fan veri belleği (URN-436: süreç içi son-iyi-değer)', () => {
  let saat = 1_000_000
  const simdi = (): number => saat
  beforeEach(() => {
    saat = 1_000_000
    fanVeriBellegiSifirla()
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  })
  afterEach(() => vi.restoreAllMocks())

  it('ilk okuma kurar, sonraki okumalar süreçten gelir (okuyucu bir kez koşar)', async () => {
    const yukle = vi.fn(async () => surum('a'))
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('a')
    saat += 4 * 60_000
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('a')
    expect(yukle).toHaveBeenCalledTimes(1)
  })

  it('eşzamanlı ilk okumalar tek uçuşa iner; diller ayrı girdidir', async () => {
    const yukle = vi.fn(async () => surum('a'))
    await Promise.all([fanVeriBellegindenOku('tr', yukle, { simdi }), fanVeriBellegindenOku('tr', yukle, { simdi })])
    expect(yukle).toHaveBeenCalledTimes(1)
    await fanVeriBellegindenOku('en', yukle, { simdi })
    expect(yukle).toHaveBeenCalledTimes(2)
  })

  it('ilk okuma düşerse fırlatır ve hiçbir şey saklanmaz (sonraki okuma yeniden dener)', async () => {
    const yukle = vi.fn<() => Promise<FanVeriSeti>>().mockRejectedValueOnce(new Error('db yok')).mockResolvedValueOnce(surum('a'))
    await expect(fanVeriBellegindenOku('tr', yukle, { simdi })).rejects.toThrow('db yok')
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('a')
  })

  it('webhook düşürünce eski değer HEMEN döner, yenileme arkada koşar, sonraki okuma yenisini verir', async () => {
    let sira = 0
    const yukle = vi.fn(async () => surum(`s${++sira}`))
    await fanVeriBellegindenOku('tr', yukle, { simdi })
    fanVeriBelleginiDusur()
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('s1')
    await bekle()
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('s2')
    expect(yukle).toHaveBeenCalledTimes(2)
  })

  it('arka plan yenilemesi `yenile` okuyucusunu kullanır; ilk okuma `yukle`yi', async () => {
    const yukle = vi.fn(async () => surum('ilk'))
    const yenile = vi.fn(async () => surum('yeni'))
    await fanVeriBellegindenOku('tr', yukle, { simdi, yenile })
    fanVeriBelleginiDusur()
    await fanVeriBellegindenOku('tr', yukle, { simdi, yenile })
    await bekle()
    expect(yukle).toHaveBeenCalledTimes(1)
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it('yenileme sürerken gelen okumalar ikinci yenileme başlatmaz', async () => {
    let bitir: (v: FanVeriSeti) => void = () => undefined
    const yukle = vi.fn<() => Promise<FanVeriSeti>>().mockResolvedValueOnce(surum('a')).mockImplementationOnce(() => new Promise((coz) => (bitir = coz)))
    await fanVeriBellegindenOku('tr', yukle, { simdi })
    fanVeriBelleginiDusur()
    await Promise.all([fanVeriBellegindenOku('tr', yukle, { simdi }), fanVeriBellegindenOku('tr', yukle, { simdi }), fanVeriBellegindenOku('tr', yukle, { simdi })])
    expect(yukle).toHaveBeenCalledTimes(2)
    bitir(surum('b'))
    await bekle()
  })

  it('yenileme düşerse eski değer korunur, uyarı yazılır, bekleme süresi dolana dek yeniden denenmez', async () => {
    const yukle = vi.fn<() => Promise<FanVeriSeti>>().mockResolvedValueOnce(surum('a')).mockRejectedValueOnce(new Error('kesinti')).mockResolvedValueOnce(surum('b'))
    await fanVeriBellegindenOku('tr', yukle, { simdi })
    fanVeriBelleginiDusur()
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('a')
    await bekle()
    expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining('hesapla-fan-veri-seti-yenileme-hatasi'))
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('a')
    await bekle()
    expect(yukle).toHaveBeenCalledTimes(2)
    saat += YENILEME_HATA_BEKLEMESI_MS
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('a')
    await bekle()
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('b')
  })

  it('okuma sürerken gelen webhook: kurulan değer bayat doğar ve sonraki okuma yeniler', async () => {
    let bitir: (v: FanVeriSeti) => void = () => undefined
    let sira = 0
    const yukle = vi.fn<() => Promise<FanVeriSeti>>().mockImplementationOnce(() => new Promise((coz) => (bitir = coz))).mockImplementation(async () => surum(`y${++sira}`))
    const ilk = fanVeriBellegindenOku('tr', yukle, { simdi })
    fanVeriBelleginiDusur()
    bitir(surum('eski'))
    expect((await ilk).dal.surum).toBe('eski')
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('eski')
    await bekle()
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('y1')
  })

  it('emniyet süresi dolunca eski değer sunulur ve arkada yenilenir', async () => {
    let sira = 0
    const yukle = vi.fn(async () => surum(`s${++sira}`))
    await fanVeriBellegindenOku('tr', yukle, { simdi })
    saat += BELLEK_OMRU_MS
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('s1')
    await bekle()
    expect((await fanVeriBellegindenOku('tr', yukle, { simdi })).dal.surum).toBe('s2')
  })

  it('anahtar kiracı + dil: başka kiracının ya da dilin değeri sızmaz', async () => {
    const a = vi.fn(async () => surum('kiraci-a'))
    const b = vi.fn(async () => surum('kiraci-b'))
    expect((await fanVeriBellegindenOku(fanVeriBellegiAnahtari('k1', 'tr'), a, { simdi })).dal.surum).toBe('kiraci-a')
    expect((await fanVeriBellegindenOku(fanVeriBellegiAnahtari('k2', 'tr'), b, { simdi })).dal.surum).toBe('kiraci-b')
    expect((await fanVeriBellegindenOku(fanVeriBellegiAnahtari('k1', 'tr'), b, { simdi })).dal.surum).toBe('kiraci-a')
    expect(fanVeriBellegiAnahtari('k1', 'tr')).not.toBe(fanVeriBellegiAnahtari('k1', 'en'))
  })

  it('girdi sayısı sınırlı: sınır aşılınca en eski girdi atılır (yeniden okunur)', async () => {
    const yukle = vi.fn(async () => surum('a'))
    for (let i = 0; i < EN_COK_GIRDI + 1; i++) await fanVeriBellegindenOku(`k${i}`, yukle, { simdi })
    expect(yukle).toHaveBeenCalledTimes(EN_COK_GIRDI + 1)
    await fanVeriBellegindenOku(`k${EN_COK_GIRDI}`, yukle, { simdi })
    expect(yukle).toHaveBeenCalledTimes(EN_COK_GIRDI + 1)
    await fanVeriBellegindenOku('k0', yukle, { simdi })
    expect(yukle).toHaveBeenCalledTimes(EN_COK_GIRDI + 2)
  })

  it('durum globalThis\'te: sıfırlanmadıkça başka bir modül kopyası da aynı değeri görür', async () => {
    const yukle = vi.fn(async () => surum('a'))
    await fanVeriBellegindenOku('tr', yukle, { simdi })
    vi.resetModules()
    const kopya = await import('./fan-veri-bellegi')
    await kopya.fanVeriBellegindenOku('tr', yukle, { simdi })
    expect(yukle).toHaveBeenCalledTimes(1)
  })
})
