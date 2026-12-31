import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import {
  BELLEK_OMRU_MS,
  EN_COK_GIRDI,
  TEKRAR_ARALIGI_MS,
  TEKRAR_SAYISI,
  YENILEME_HATA_BEKLEMESI_MS,
  fanVeriBellegiAnahtari,
  fanVeriBellegindenOku,
  fanVeriBellegiSifirla,
  fanVeriBelleginiDusur,
  type OkunmusFanVeri,
} from './fan-veri-bellegi'

const bekle = (): Promise<void> => new Promise((coz) => setTimeout(coz, 0))

describe('fan veri belleği (URN-436: süreç içi son-iyi-değer, zaman damgalı)', () => {
  let saat = 1_000_000
  const simdi = (): number => saat
  const uyku = vi.fn(async (ms: number) => {
    saat += ms
  })
  /** `ad` değerli, okunma anı = şimdiki saat (Next'in YENİ okuduğu değer). */
  const taze = (ad: string): OkunmusFanVeri => ({ veri: { ...FAN_FIKSTUR, dal: { ...FAN_FIKSTUR.dal, surum: ad } }, okunduMs: saat })
  /** Next'in eski girdiyi sunması: okunma anı geçmişte. */
  const eski = (ad: string, okunduMs: number): OkunmusFanVeri => ({ veri: { ...FAN_FIKSTUR, dal: { ...FAN_FIKSTUR.dal, surum: ad } }, okunduMs })
  const oku = (anahtar: string, yukle: () => Promise<OkunmusFanVeri>, ek: { yenile?: () => Promise<OkunmusFanVeri>; dogrudan?: () => Promise<OkunmusFanVeri>; bekle?: boolean } = {}) =>
    fanVeriBellegindenOku(anahtar, yukle, { simdi, uyku, ...ek })

  beforeEach(() => {
    saat = 1_000_000
    uyku.mockClear()
    fanVeriBellegiSifirla()
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  })
  afterEach(() => vi.restoreAllMocks())

  it('ilk okuma kurar, sonraki okumalar süreçten gelir (okuyucu bir kez koşar)', async () => {
    const yukle = vi.fn(async () => taze('a'))
    expect((await oku('tr', yukle)).dal.surum).toBe('a')
    saat += 4 * 60_000
    expect((await oku('tr', yukle)).dal.surum).toBe('a')
    expect(yukle).toHaveBeenCalledTimes(1)
  })

  it('eşzamanlı ilk okumalar tek uçuşa iner; diller ayrı girdidir', async () => {
    const yukle = vi.fn(async () => taze('a'))
    await Promise.all([oku('tr', yukle), oku('tr', yukle)])
    expect(yukle).toHaveBeenCalledTimes(1)
    await oku('en', yukle)
    expect(yukle).toHaveBeenCalledTimes(2)
  })

  it('ilk okuma düşerse fırlatır ve hiçbir şey saklanmaz (sonraki okuma yeniden dener)', async () => {
    const yukle = vi.fn<() => Promise<OkunmusFanVeri>>().mockRejectedValueOnce(new Error('db yok')).mockImplementationOnce(async () => taze('a'))
    await expect(oku('tr', yukle)).rejects.toThrow('db yok')
    expect((await oku('tr', yukle)).dal.surum).toBe('a')
  })

  describe("max profil (içerik): eski değer sunulur, arkada yenilenir", () => {
    it('webhook sonrası eski değer HEMEN döner, yenileme arkada koşar, sonraki okuma yenisini verir', async () => {
      let sira = 0
      const yukle = vi.fn(async () => taze(`s${++sira}`))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ simdi })
      saat += 10
      expect((await oku('tr', yukle)).dal.surum).toBe('s1')
      await bekle()
      expect((await oku('tr', yukle)).dal.surum).toBe('s2')
      expect(yukle).toHaveBeenCalledTimes(2)
    })

    it('Next ESKİ girdiyi sunarsa (max SWR) yenileme sonucu "taze" sayılmaz; sonraki okuma yeniden dener ve yeniyi alır', async () => {
      const ilkOkunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => eski('a', ilkOkunma))
        .mockImplementationOnce(async () => eski('a-yine-eski', ilkOkunma)) // Next bayat girdiyi sundu (arkada yenilemeyi başlattı)
        .mockImplementation(async () => taze('yeni')) // Next'in arkadaki yenilemesi yazıldı
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ simdi })
      saat += 10
      expect((await oku('tr', yukle)).dal.surum).toBe('a')
      await bekle()
      // yenileme eski girdiyi getirdi: hâlâ bayat, ama TEKRAR_ARALIGI_MS dolmadan yeniden denenmez
      expect((await oku('tr', yukle)).dal.surum).toBe('a-yine-eski')
      await bekle()
      expect(yukle).toHaveBeenCalledTimes(2)
      saat += TEKRAR_ARALIGI_MS
      expect((await oku('tr', yukle)).dal.surum).toBe('a-yine-eski')
      await bekle()
      expect((await oku('tr', yukle)).dal.surum).toBe('yeni')
    })

    it('düşürme-okuma yarışı: okuma sürerken gelen webhook, okuma o andan önce başladıysa değeri bayat bırakır', async () => {
      let bitir: (g: OkunmusFanVeri) => void = () => undefined
      let sira = 0
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(() => new Promise((coz) => (bitir = coz)))
        .mockImplementation(async () => taze(`y${++sira}`))
      const ilk = oku('tr', yukle)
      const okunma = saat
      saat += 5
      fanVeriBelleginiDusur({ simdi })
      saat += 5
      bitir(eski('eski', okunma))
      expect((await ilk).dal.surum).toBe('eski')
      expect((await oku('tr', yukle)).dal.surum).toBe('eski')
      await bekle()
      expect((await oku('tr', yukle)).dal.surum).toBe('y1')
    })

    it('yenileme düşerse eski değer korunur, uyarı yazılır, bekleme süresi dolana dek yeniden denenmez', async () => {
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockRejectedValueOnce(new Error('kesinti'))
        .mockImplementation(async () => taze('b'))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ simdi })
      saat += 10
      expect((await oku('tr', yukle)).dal.surum).toBe('a')
      await bekle()
      expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining('hesapla-fan-veri-seti-yenileme-hatasi'))
      expect((await oku('tr', yukle)).dal.surum).toBe('a')
      await bekle()
      expect(yukle).toHaveBeenCalledTimes(2)
      saat += YENILEME_HATA_BEKLEMESI_MS
      expect((await oku('tr', yukle)).dal.surum).toBe('a')
      await bekle()
      expect((await oku('tr', yukle)).dal.surum).toBe('b')
    })

    it('emniyet süresi dolunca eski değer sunulur ve arkada yenilenir', async () => {
      let sira = 0
      const yukle = vi.fn(async () => taze(`s${++sira}`))
      await oku('tr', yukle)
      saat += BELLEK_OMRU_MS
      expect((await oku('tr', yukle)).dal.surum).toBe('s1')
      await bekle()
      expect((await oku('tr', yukle)).dal.surum).toBe('s2')
    })

    it('yenileme sürerken gelen okumalar ikinci yenileme başlatmaz', async () => {
      let bitir: (g: OkunmusFanVeri) => void = () => undefined
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementationOnce(() => new Promise((coz) => (bitir = coz)))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ simdi })
      saat += 10
      await Promise.all([oku('tr', yukle), oku('tr', yukle), oku('tr', yukle)])
      expect(yukle).toHaveBeenCalledTimes(2)
      bitir(taze('b'))
      await bekle()
    })

    it('ısıtma isteği (bekle) bayat değeri beklemeden dönmez: yenilemeyi bekler, hâlâ bayatsa yeniden dener', async () => {
      const ilkOkunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => eski('a', ilkOkunma))
        .mockImplementationOnce(async () => eski('a', ilkOkunma))
        .mockImplementation(async () => taze('yeni'))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ simdi })
      saat += 10
      expect((await oku('tr', yukle, { bekle: true })).dal.surum).toBe('yeni')
      expect(yukle).toHaveBeenCalledTimes(3)
      expect(uyku).toHaveBeenCalledTimes(1)
    })
  })

  describe('anlik profil (yayın durumu): eski değer ASLA sunulmaz', () => {
    it('webhook sonrası okuma taze değeri bekler (bellekteki eski değer sunulmaz)', async () => {
      let sira = 0
      const yukle = vi.fn(async () => taze(`s${++sira}`))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 10
      expect((await oku('tr', yukle)).dal.surum).toBe('s2')
      expect(yukle).toHaveBeenCalledTimes(2)
    })

    it('etiket henüz işlenmedi: Next eski girdiyi sunarsa kabul edilmez, kısa aralıkla yeniden okunur', async () => {
      const ilkOkunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementationOnce(async () => eski('eski', ilkOkunma))
        .mockImplementation(async () => taze('yeni'))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 10
      expect((await oku('tr', yukle)).dal.surum).toBe('yeni')
      expect(uyku).toHaveBeenCalledWith(TEKRAR_ARALIGI_MS)
    })

    it('uçuştaki eski okuma anlik düşürmeden sonra SAKLANMAZ ve sunulmaz', async () => {
      let bitir: (g: OkunmusFanVeri) => void = () => undefined
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(() => new Promise((coz) => (bitir = coz)))
        .mockImplementation(async () => taze('yeni'))
      const ilk = oku('tr', yukle)
      const okunma = saat
      saat += 5
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 5
      const ikinci = oku('tr', yukle)
      bitir(eski('eski', okunma))
      await ilk
      expect((await ikinci).dal.surum).toBe('yeni')
      expect((await oku('tr', yukle)).dal.surum).toBe('yeni')
    })

    it('Next hep eski dönerse SON deneme önbelleği atlayıp doğrudan okur: eski değer ne sunulur ne uyarıyla verilir', async () => {
      const okunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementation(async () => eski('hep-eski', okunma))
      const dogrudan = vi.fn(async () => taze('dogrudan'))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 10
      expect((await oku('tr', yukle, { dogrudan })).dal.surum).toBe('dogrudan')
      expect(yukle).toHaveBeenCalledTimes(1 + (TEKRAR_SAYISI - 1))
      expect(dogrudan).toHaveBeenCalledTimes(1)
      expect(process.stderr.write).not.toHaveBeenCalledWith(expect.stringContaining('hesapla-fan-veri-seti-bayat-sunuldu'))
      // Doğrudan okunan değer saklanır: sonraki okuma ne Next'e ne doğrudan yola gider.
      expect((await oku('tr', yukle, { dogrudan })).dal.surum).toBe('dogrudan')
      expect(yukle).toHaveBeenCalledTimes(TEKRAR_SAYISI)
      expect(dogrudan).toHaveBeenCalledTimes(1)
    })

    it('doğrudan okumanın damgası anlik anının üstüne alınır (aynı milisaniyede okunsa da kabul edilir)', async () => {
      const okunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementation(async () => eski('hep-eski', okunma))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      const anlikAni = saat
      const dogrudan = vi.fn(async (): Promise<OkunmusFanVeri> => ({ ...taze('dogrudan'), okunduMs: anlikAni }))
      expect((await oku('tr', yukle, { dogrudan })).dal.surum).toBe('dogrudan')
      expect((await oku('tr', yukle, { dogrudan })).dal.surum).toBe('dogrudan')
      expect(dogrudan).toHaveBeenCalledTimes(1)
    })

    it('doğrudan okuma sürerken yeni anlik gelirse sonuç kabul edilmez: fırlatır, saklanmaz', async () => {
      const okunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementation(async () => eski('hep-eski', okunma))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 10
      const dogrudan = vi.fn(async (): Promise<OkunmusFanVeri> => {
        const g = taze('dogrudan')
        saat += 5
        fanVeriBelleginiDusur({ anlik: true, simdi })
        return g
      })
      await expect(oku('tr', yukle, { dogrudan })).rejects.toThrow('yeni anlik')
    })

    it('doğrudan okuma Next yolundaki uçuşa katılmaz (ayrı uçuş anahtarı)', async () => {
      const okunma = saat
      let eskiBitir: (g: OkunmusFanVeri) => void = () => undefined
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementationOnce(() => new Promise((coz) => (eskiBitir = coz)))
        .mockImplementation(async () => eski('hep-eski', okunma))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 10
      const dogrudan = vi.fn(async () => taze('dogrudan'))
      const sonuc = oku('tr', yukle, { dogrudan })
      await bekle()
      eskiBitir(eski('eski-ucus', okunma))
      expect((await sonuc).dal.surum).toBe('dogrudan')
    })

    it('doğrudan okuma da düşerse fırlatır: eski değer ASLA dönmez (uç 503 verir)', async () => {
      const okunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementation(async () => eski('hep-eski', okunma))
      const dogrudan = vi.fn<() => Promise<OkunmusFanVeri>>().mockRejectedValue(new Error('db yok'))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 10
      await expect(oku('tr', yukle, { dogrudan })).rejects.toThrow('db yok')
    })

    it('doğrudan okuma verilmemişse ve Next hep eskiyse fırlatır (eski değer verilmez)', async () => {
      const okunma = saat
      const yukle = vi.fn<() => Promise<OkunmusFanVeri>>()
        .mockImplementationOnce(async () => taze('a'))
        .mockImplementation(async () => eski('hep-eski', okunma))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ anlik: true, simdi })
      saat += 10
      await expect(oku('tr', yukle)).rejects.toThrow()
    })

    it('ısıtma yenilemesi beklerken anlik gelirse ve yenileme düşerse eski değer dönmez (taze okuma yapılır)', async () => {
      let sira = 0
      const yukle = vi.fn(async () => taze(`s${++sira}`))
      await oku('tr', yukle)
      saat += 10
      fanVeriBelleginiDusur({ simdi })
      saat += 10
      const yenile = vi.fn<() => Promise<OkunmusFanVeri>>().mockImplementation(async () => {
        saat += 5
        fanVeriBelleginiDusur({ anlik: true, simdi })
        saat += 5
        throw new Error('db yok')
      })
      expect((await oku('tr', yukle, { bekle: true, yenile })).dal.surum).toBe('s2')
      expect(yenile).toHaveBeenCalledTimes(1)
    })
  })

  it('anahtar kiracı + dil: başka kiracının ya da dilin değeri sızmaz', async () => {
    const a = vi.fn(async () => taze('kiraci-a'))
    const b = vi.fn(async () => taze('kiraci-b'))
    expect((await oku(fanVeriBellegiAnahtari('k1', 'tr'), a)).dal.surum).toBe('kiraci-a')
    expect((await oku(fanVeriBellegiAnahtari('k2', 'tr'), b)).dal.surum).toBe('kiraci-b')
    expect((await oku(fanVeriBellegiAnahtari('k1', 'tr'), b)).dal.surum).toBe('kiraci-a')
    expect(fanVeriBellegiAnahtari('k1', 'tr')).not.toBe(fanVeriBellegiAnahtari('k1', 'en'))
  })

  it('girdi sayısı sınırlı: sınır aşılınca en eski girdi atılır (yeniden okunur)', async () => {
    const yukle = vi.fn(async () => taze('a'))
    for (let i = 0; i < EN_COK_GIRDI + 1; i++) await oku(`k${i}`, yukle)
    expect(yukle).toHaveBeenCalledTimes(EN_COK_GIRDI + 1)
    await oku(`k${EN_COK_GIRDI}`, yukle)
    expect(yukle).toHaveBeenCalledTimes(EN_COK_GIRDI + 1)
    await oku('k0', yukle)
    expect(yukle).toHaveBeenCalledTimes(EN_COK_GIRDI + 2)
  })

  it("durum globalThis'te: sıfırlanmadıkça başka bir modül kopyası da aynı değeri görür", async () => {
    const yukle = vi.fn(async () => taze('a'))
    await oku('tr', yukle)
    vi.resetModules()
    const kopya = await import('./fan-veri-bellegi')
    await kopya.fanVeriBellegindenOku('tr', yukle, { simdi, uyku })
    expect(yukle).toHaveBeenCalledTimes(1)
  })
})
