// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { COK_ISTEK, type PahaliEylemSinifi, pahaliEylemSiniriKur, SINIF_AYARLARI, type SinifAyari } from './pahali-eylem-siniri'

/** URN-437: kullanıcı anahtarlı kayan pencere + tek eşzamanlı pahalı eylem. Saat sahte, ağ ve depo yok. */
const KIRACI_A = '11111111-1111-4111-8111-111111111111'
const KIRACI_B = '22222222-2222-4222-8222-222222222222'
const AYAR: Readonly<Record<PahaliEylemSinifi, SinifAyari>> = {
  kimlik: { pencereMs: 1000, azami: 3 },
  'disa-aktar': { pencereMs: 1000, azami: 2 },
  'sayfa-oku': { pencereMs: 1000, azami: 4, kilitli: false },
}

function kur(anahtarTavani?: number) {
  const zaman = { t: 10_000 }
  const sinir = pahaliEylemSiniriKur({ sinifAyarlari: AYAR, saat: () => zaman.t, anahtarTavani })
  return { sinir, zaman }
}
const kim = (kiraciId: string | null, aktorId: string | null) => ({ kiraciId, aktorId })
const hemen = <T,>(v: T) => () => Promise.resolve(v)

/** Çözülene dek bitmeyen iş: kilidin tutulduğunu gösterir. */
function askida<T>() {
  let coz: (v: T) => void = () => undefined
  let reddet: (e: Error) => void = () => undefined
  const soz = new Promise<T>((res, rej) => {
    coz = res
    reddet = rej
  })
  return { soz, coz, reddet }
}

describe('sınır: kayan pencere', () => {
  it('azami dolunca ret ve iş ÇAĞRILMAZ; pencere geçince (sahte saat) yeniden izin', async () => {
    const { sinir, zaman } = kur()
    const is = vi.fn(hemen('x'))
    for (let i = 0; i < 3; i++) expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).toEqual({ durum: 'tamam', deger: 'x' })
    expect(is).toHaveBeenCalledTimes(3)
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).toEqual({ durum: 'cok-istek' })
    expect(is).toHaveBeenCalledTimes(3)
    zaman.t += 999
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).durum).toBe('cok-istek')
    zaman.t += 1 // ilk üç kabul tam 1000 ms önce: pencere dışı
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).durum).toBe('tamam')
    expect(is).toHaveBeenCalledTimes(4)
  })

  it('REDDEDİLEN istek sayaç tüketmez: ret yağmuru pencereyi uzatmaz', async () => {
    const { sinir, zaman } = kur()
    const is = hemen(1)
    for (let i = 0; i < 3; i++) await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)
    for (let i = 0; i < 50; i++) {
      zaman.t += 10
      expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).durum).toBe('cok-istek')
    }
    // ilk kabuller t=10000'deydi; şimdi t=10500: ret yağmuru hiçbir kayıt eklemedi, 500 ms sonra pencere açılır
    zaman.t = 11_000
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).durum).toBe('tamam')
  })

  it('başka kullanıcı ve başka kiracı etkilenmez; aynı aktör farklı kiracıda ayrı anahtardır', async () => {
    const { sinir } = kur()
    const is = hemen(1)
    for (let i = 0; i < 3; i++) await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).durum).toBe('cok-istek')
    expect((await sinir.calistir(kim(KIRACI_A, 'u2'), 'kimlik', is)).durum).toBe('tamam')
    expect((await sinir.calistir(kim(KIRACI_B, 'u1'), 'kimlik', is)).durum).toBe('tamam')
  })

  it('sınıflar ayrı kovadır ve kendi azamisini taşır', async () => {
    const { sinir } = kur()
    const is = hemen(1)
    for (let i = 0; i < 3; i++) await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'disa-aktar', is)).durum).toBe('tamam')
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'disa-aktar', is)).durum).toBe('tamam')
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'disa-aktar', is)).durum).toBe('cok-istek')
  })

  it('kimlik çözülemediyse (null kiracı ya da aktör) iş HİÇ çağrılmaz: kimlik-yok', async () => {
    const { sinir } = kur()
    const is = vi.fn(hemen('y'))
    for (let i = 0; i < 20; i++) expect(await sinir.calistir(kim(null, 'u1'), 'kimlik', is)).toEqual({ durum: 'kimlik-yok' })
    for (let i = 0; i < 20; i++) expect(await sinir.calistir(kim(KIRACI_A, null), 'kimlik', is)).toEqual({ durum: 'kimlik-yok' })
    expect(is).not.toHaveBeenCalled()
  })

  it('işe sınırın aldığı kimlik verilir (geri çağrı ikinci bir doğrulama yapmaz)', async () => {
    const { sinir } = kur()
    const is = vi.fn((k: { kiraciId: string; aktorId: string }) => Promise.resolve(k))
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).toEqual({ durum: 'tamam', deger: { kiraciId: KIRACI_A, aktorId: 'u1' } })
  })
})

describe('kilit: aynı anda en çok 1 pahalı eylem', () => {
  it('ilk sürerken ikinci (sınıf farkı olsa da) reddedilir; ilk BAŞARIYLA bitince kilit açılır', async () => {
    const { sinir } = kur()
    const a = askida<string>()
    const ilk = sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', () => a.soz)
    const is2 = vi.fn(hemen('z'))
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is2)).toEqual({ durum: 'cok-istek' })
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'disa-aktar', is2)).toEqual({ durum: 'cok-istek' })
    expect(is2).not.toHaveBeenCalled()
    a.coz('bitti')
    expect(await ilk).toEqual({ durum: 'tamam', deger: 'bitti' })
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'disa-aktar', is2)).toEqual({ durum: 'tamam', deger: 'z' })
  })

  it('ilk HATAYLA (fırlatma) bitince de kilit açılır; hata çağırana iletilir', async () => {
    const { sinir } = kur()
    const a = askida<string>()
    const ilk = sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', () => a.soz)
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(1))).durum).toBe('cok-istek')
    a.reddet(new Error('iş patladı'))
    await expect(ilk).rejects.toThrow('iş patladı')
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen('ok'))).toEqual({ durum: 'tamam', deger: 'ok' })
  })

  it('eşzamanlılık kilidi kullanıcı başınadır: başka kullanıcı paralel çalışabilir', async () => {
    const { sinir } = kur()
    const a = askida<number>()
    const ilk = sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', () => a.soz)
    expect(await sinir.calistir(kim(KIRACI_A, 'u2'), 'kimlik', hemen(2))).toEqual({ durum: 'tamam', deger: 2 })
    expect(await sinir.calistir(kim(KIRACI_B, 'u1'), 'kimlik', hemen(3))).toEqual({ durum: 'tamam', deger: 3 })
    a.coz(1)
    await ilk
  })

  it('kilit reddi sayaç yemez: tam azami kadar kabul sonra hâlâ mümkündür', async () => {
    const { sinir } = kur()
    const a = askida<number>()
    const ilk = sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', () => a.soz) // 1 kabul
    for (let i = 0; i < 20; i++) expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(0))).durum).toBe('cok-istek')
    a.coz(1)
    await ilk
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(0))).durum).toBe('tamam') // 2. kabul
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(0))).durum).toBe('tamam') // 3. kabul
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(0))).durum).toBe('cok-istek') // 4.: pencere dolu
  })
})

describe('bellek üst sınırı ve sıfırlama', () => {
  it('anahtar sayısı tavanı aşınca en eski kayıt atılır (yeni kullanıcı yine kabul edilir)', async () => {
    const { sinir } = kur(3)
    const is = hemen(1)
    for (const u of ['u1', 'u2', 'u3', 'u4']) expect((await sinir.calistir(kim(KIRACI_A, u), 'kimlik', is)).durum).toBe('tamam')
    // u1 atıldı: sayacı sıfırlanmış sayılır (en kötü hâl bir kullanıcının kotasının yenilenmesi, bellek sınırlı kalır); u4 ise yerinde
    for (let i = 0; i < 2; i++) await sinir.calistir(kim(KIRACI_A, 'u4'), 'kimlik', is)
    expect((await sinir.calistir(kim(KIRACI_A, 'u4'), 'kimlik', is)).durum).toBe('cok-istek')
  })

  it('tahliye GERÇEK LRU: yakın zamanda kullanılan kayıt, daha önce eklenmiş olsa da atılmaz', async () => {
    const { sinir } = kur(3)
    const is = hemen(1)
    for (const u of ['u1', 'u2', 'u3']) await sinir.calistir(kim(KIRACI_A, u), 'kimlik', is)
    await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is) // u1 yeniden kullanıldı (2 kabul), sıra: u2 u3 u1
    await sinir.calistir(kim(KIRACI_A, 'u4'), 'kimlik', is) // tavan dolu: u1 DEĞİL u2 atılır
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).durum).toBe('tamam') // 3. kabul: sayaç korunmuş
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)).durum).toBe('cok-istek') // 4.: pencere dolu
  })

  it('tavan dolu ve kayıtların süresi geçmişse önce süpürülür (kimse atılmaz)', async () => {
    const { sinir, zaman } = kur(2)
    const is = hemen(1)
    for (let i = 0; i < 3; i++) await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', is)
    await sinir.calistir(kim(KIRACI_A, 'u2'), 'kimlik', is)
    zaman.t += 5000
    await sinir.calistir(kim(KIRACI_A, 'u3'), 'kimlik', is)
    for (let i = 0; i < 2; i++) await sinir.calistir(kim(KIRACI_A, 'u3'), 'kimlik', is)
    expect((await sinir.calistir(kim(KIRACI_A, 'u3'), 'kimlik', is)).durum).toBe('cok-istek')
  })

  it('sifirla sayaç ve kilidi siler', async () => {
    const { sinir } = kur()
    const a = askida<number>()
    void sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', () => a.soz)
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(0))).durum).toBe('cok-istek')
    sinir.sifirla()
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(0))).durum).toBe('tamam')
    a.coz(1)
  })
})

describe('istemciye giden ret', () => {
  it('COK_ISTEK sabit şekildir ve ham ayrıntı ya da kimlik taşımaz', () => {
    expect(COK_ISTEK).toEqual({ ok: false, hata: 'cok-istek' })
    expect(JSON.stringify(COK_ISTEK)).not.toMatch(/[0-9a-f]{8}-/)
  })
})

describe('kilitsiz sınıf (sayfa-oku, URN-438): yalnız pencere sayacı, eşzamanlılık kilidi yok', () => {
  it('varsayılan ayar: kilitsiz, 60 sn pencerede 120 kabul; mevcut iki sınıf kilitli kalır', () => {
    expect(SINIF_AYARLARI['sayfa-oku']).toEqual({ pencereMs: 60_000, azami: 120, kilitli: false })
    expect(SINIF_AYARLARI.kimlik.kilitli).toBeUndefined()
    expect(SINIF_AYARLARI['disa-aktar'].kilitli).toBeUndefined()
  })

  it('azami dolunca ret ve iş ÇAĞRILMAZ; pencere geçince yeniden izin', async () => {
    const { sinir, zaman } = kur()
    const is = vi.fn(hemen('x'))
    for (let i = 0; i < 4; i++) expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', is)).toEqual({ durum: 'tamam', deger: 'x' })
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', is)).toEqual({ durum: 'cok-istek' })
    expect(is).toHaveBeenCalledTimes(4)
    zaman.t += 1000
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', is)).durum).toBe('tamam')
  })

  it('REDDEDİLEN istek sayaç tüketmez: ret yağmuru pencereyi uzatmaz', async () => {
    const { sinir, zaman } = kur()
    const is = hemen(1)
    for (let i = 0; i < 4; i++) await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', is)
    for (let i = 0; i < 50; i++) {
      zaman.t += 10
      expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', is)).durum).toBe('cok-istek')
    }
    zaman.t += 500 // ilk dört kabul 1000 ms'yi doldurdu; 50 ret pencereyi uzatmadı
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', is)).durum).toBe('tamam')
  })

  it('EŞ ZAMANLI iki çağrı ikisi de geçer (kilit yok); ikisi de sürerken bile', async () => {
    const { sinir } = kur()
    const a = askida<number>()
    const b = askida<number>()
    const p1 = sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', () => a.soz)
    const p2 = sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', () => b.soz)
    a.coz(1)
    b.coz(2)
    expect(await p1).toEqual({ durum: 'tamam', deger: 1 })
    expect(await p2).toEqual({ durum: 'tamam', deger: 2 })
  })

  it('kilitli sınıfla ÇAKIŞMAZ: kimlik kilidi tutulurken sayfa-oku geçer, sayfa-oku sürerken kimlik eylemi geçer (ayrı anahtar kümesi)', async () => {
    const { sinir } = kur()
    const kilitli = askida<number>()
    const sayfa = askida<number>()
    const k = sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', () => kilitli.soz)
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', hemen('okundu'))).toEqual({ durum: 'tamam', deger: 'okundu' })
    kilitli.coz(1)
    await k
    const s = sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', () => sayfa.soz)
    expect(await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen('kimlik'))).toEqual({ durum: 'tamam', deger: 'kimlik' })
    sayfa.coz(2)
    await s
  })

  it('kilitsiz okumalar kilitli sınıfın SAYACINI ve kilitli sınıf kilitsizin sayacını yemez', async () => {
    const { sinir } = kur()
    for (let i = 0; i < 4; i++) await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', hemen(0))
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', hemen(0))).durum).toBe('cok-istek')
    for (let i = 0; i < 3; i++) expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'kimlik', hemen(0))).durum).toBe('tamam')
  })

  it('kullanıcı anahtarlıdır: başka kullanıcının sayfa kotası ayrıdır; kimlik çözülemezse iş çağrılmaz', async () => {
    const { sinir } = kur()
    for (let i = 0; i < 4; i++) await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', hemen(0))
    expect((await sinir.calistir(kim(KIRACI_A, 'u2'), 'sayfa-oku', hemen(0))).durum).toBe('tamam')
    const is = vi.fn(hemen(0))
    expect(await sinir.calistir(kim(null, 'u1'), 'sayfa-oku', is)).toEqual({ durum: 'kimlik-yok' })
    expect(is).not.toHaveBeenCalled()
  })

  it('iş fırlatırsa hata iletilir ve sonraki çağrı engellenmez', async () => {
    const { sinir } = kur()
    await expect(sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', () => Promise.reject(new Error('x')))).rejects.toThrow('x')
    expect((await sinir.calistir(kim(KIRACI_A, 'u1'), 'sayfa-oku', hemen(0))).durum).toBe('tamam')
  })
})
