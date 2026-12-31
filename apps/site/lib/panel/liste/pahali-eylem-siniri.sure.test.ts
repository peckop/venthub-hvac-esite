// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DISA_AKTAR_SURESI_MS, KILIT_SURESI_MS, type PahaliEylemSinifi, pahaliEylemSiniriKur, pahaliRet, SINIF_AYARLARI, type SinifAyari } from './pahali-eylem-siniri'

/** URN-439: kilit süre sınırı (AbortSignal), sahiplik jetonu ve süreç genelinde tek örnek. Zamanlayıcı enjekte edilir: gerçek bekleme yok. */
const KIRACI = '11111111-1111-4111-8111-111111111111'
const AYAR: Readonly<Record<PahaliEylemSinifi, SinifAyari>> = {
  kimlik: { pencereMs: 60_000, azami: 3, sureMs: 5000 },
  'disa-aktar': { pencereMs: 60_000, azami: 3, sureMs: 5000 },
  'sayfa-oku': { pencereMs: 60_000, azami: 3, kilitli: false },
}
const kim = { kiraciId: KIRACI, aktorId: 'u1' }

/** Elle ilerletilen zamanlayıcı: kurulan her zamanlayıcıyı ve iptallerini kaydeder. */
function sahteZamanlayici() {
  const bekleyen: { fn: () => void; ms: number; iptal: boolean }[] = []
  return {
    bekleyen,
    kur: (fn: () => void, ms: number) => {
      const kayit = { fn, ms, iptal: false }
      bekleyen.push(kayit)
      return () => {
        kayit.iptal = true
      }
    },
    /** Süresi dolan zamanlayıcıyı (iptal edilmediyse) tetikler. */
    dol: (i = 0) => {
      const k = bekleyen[i]
      if (k !== undefined && !k.iptal) k.fn()
    },
  }
}

function askida<T>() {
  let coz: (v: T) => void = () => undefined
  let reddet: (e: Error) => void = () => undefined
  const soz = new Promise<T>((res, rej) => {
    coz = res
    reddet = rej
  })
  return { soz, coz, reddet }
}

function kur() {
  const z = sahteZamanlayici()
  const sinir = pahaliEylemSiniriKur({ sinifAyarlari: AYAR, saat: () => 10_000, zamanlayici: z.kur })
  return { sinir, z }
}

describe('süre sınırı: yanıtsız kalan işte kilit sonsuza dek tutulmaz', () => {
  it('süre dolunca sinyal iptal edilir, sonuç zaman-asimi, kilit bırakılır ve ikinci eylem kabul edilir', async () => {
    const { sinir, z } = kur()
    const a = askida<string>()
    let sinyal: AbortSignal | undefined
    const ilk = sinir.calistir(kim, 'kimlik', (_k, s) => {
      sinyal = s
      return a.soz
    })
    expect(sinyal?.aborted).toBe(false)
    // süre dolmadan ikinci eylem kilide takılır
    expect(await sinir.calistir(kim, 'kimlik', () => Promise.resolve('x'))).toEqual({ durum: 'cok-istek' })
    expect(z.bekleyen[0]?.ms).toBe(5000)
    z.dol()
    expect(await ilk).toEqual({ durum: 'zaman-asimi' })
    expect(sinyal?.aborted).toBe(true)
    // iş hâlâ askıda (yanıt hiç gelmedi) ama kilit açık
    expect(await sinir.calistir(kim, 'disa-aktar', () => Promise.resolve('yeni'))).toEqual({ durum: 'tamam', deger: 'yeni' })
  })

  it('geç dönen sonuç yok sayılır; geç ret işlenmemiş söz reddi üretmez', async () => {
    const { sinir, z } = kur()
    const a = askida<string>()
    const b = askida<string>()
    const ilk = sinir.calistir(kim, 'kimlik', () => a.soz)
    z.dol()
    expect(await ilk).toEqual({ durum: 'zaman-asimi' })
    a.coz('gec')
    const ikinci = sinir.calistir(kim, 'kimlik', () => b.soz)
    b.reddet(new Error('geç ret'))
    await expect(ikinci).rejects.toThrow('geç ret')
    const c = askida<string>()
    const ucuncu = sinir.calistir(kim, 'kimlik', () => c.soz)
    z.dol(2)
    expect(await ucuncu).toEqual({ durum: 'zaman-asimi' })
    c.reddet(new Error('süre dolduktan sonra gelen ret')) // yutulmalı
    await Promise.resolve()
    await Promise.resolve()
  })

  it('zaman aşımında sayaç GERİ VERİLMEZ (kabul edilmişti), kilit ise açılır', async () => {
    const { sinir, z } = kur()
    for (let i = 0; i < 3; i++) {
      const p = sinir.calistir(kim, 'kimlik', () => askida<string>().soz)
      z.dol(i)
      expect(await p).toEqual({ durum: 'zaman-asimi' })
    }
    // azami 3 doldu: kilit açık olsa da pencere dolu
    expect(await sinir.calistir(kim, 'kimlik', () => Promise.resolve('x'))).toEqual({ durum: 'cok-istek' })
  })

  it('normal biten işte zamanlayıcı İPTAL edilir (kaçak zamanlayıcı yok)', async () => {
    const { sinir, z } = kur()
    expect(await sinir.calistir(kim, 'kimlik', () => Promise.resolve(1))).toEqual({ durum: 'tamam', deger: 1 })
    expect(z.bekleyen).toHaveLength(1)
    expect(z.bekleyen[0]?.iptal).toBe(true)
    // iptal edilmiş zamanlayıcı sinyali tetiklemez
    z.dol()
  })

  it('fırlatan iş: hata iletilir, zamanlayıcı iptal edilir, kilit açılır', async () => {
    const { sinir, z } = kur()
    await expect(sinir.calistir(kim, 'kimlik', () => Promise.reject(new Error('x')))).rejects.toThrow('x')
    expect(z.bekleyen[0]?.iptal).toBe(true)
    expect((await sinir.calistir(kim, 'kimlik', () => Promise.resolve(0))).durum).toBe('tamam')
  })

  it('kilitsiz sınıfta (sayfa-oku) süre sınırı YOK: zamanlayıcı kurulmaz, sinyal iptal edilmez', async () => {
    const { sinir, z } = kur()
    let sinyal: AbortSignal | undefined
    expect(
      await sinir.calistir(kim, 'sayfa-oku', (_k, s) => {
        sinyal = s
        return Promise.resolve('o')
      }),
    ).toEqual({ durum: 'tamam', deger: 'o' })
    expect(z.bekleyen).toHaveLength(0)
    expect(sinyal?.aborted).toBe(false)
  })

  it('varsayılan ayar: kimlik 30 sn, dışa aktarma 60 sn süreli, sayfa-oku süresiz', () => {
    expect(KILIT_SURESI_MS).toBe(30_000)
    expect(DISA_AKTAR_SURESI_MS).toBe(60_000)
    expect(SINIF_AYARLARI.kimlik.sureMs).toBe(30_000)
    expect(SINIF_AYARLARI['disa-aktar'].sureMs).toBe(60_000)
    expect(SINIF_AYARLARI['sayfa-oku'].sureMs).toBeUndefined()
  })

  it('pahaliRet: zaman-asimi yeni kod AÇMAZ, mevcut okunamadi sabitine çevrilir', () => {
    expect(pahaliRet({ durum: 'zaman-asimi' })).toEqual({ ok: false, hata: 'okunamadi' })
  })
})

describe('süre sınırı: gerçek zamanlayıcı (sahte saat)', () => {
  afterEach(() => vi.useRealTimers())

  it('varsayılan zamanlayıcı setTimeout kullanır: süre ilerletilince zaman-asimi', async () => {
    vi.useFakeTimers()
    const sinir = pahaliEylemSiniriKur({ sinifAyarlari: AYAR })
    const p = sinir.calistir(kim, 'kimlik', () => askida<string>().soz)
    await vi.advanceTimersByTimeAsync(4999)
    let bitti = false
    void p.then(() => {
      bitti = true
    })
    await Promise.resolve()
    expect(bitti).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await p).toEqual({ durum: 'zaman-asimi' })
  })
})

describe('sahiplik jetonu: eski eylemin geç finally gelmesi yeni sahibin kilidini silmez', () => {
  it('sifirla sonrası yeni sahip kilit alır; eski iş sonradan bitince yeni sahibin kilidi KORUNUR', async () => {
    const { sinir } = kur()
    const eski = askida<string>()
    const yeni = askida<string>()
    const e = sinir.calistir(kim, 'kimlik', () => eski.soz)
    sinir.sifirla() // kilit kümesi boşaldı (eski iş sürüyor)
    const y = sinir.calistir(kim, 'kimlik', () => yeni.soz)
    eski.coz('eski bitti')
    expect(await e).toEqual({ durum: 'tamam', deger: 'eski bitti' })
    // eski eylemin finally'si çalıştı; yeni sahibin kilidi hâlâ tutuluyor
    expect(await sinir.calistir(kim, 'kimlik', () => Promise.resolve('izinsiz'))).toEqual({ durum: 'cok-istek' })
    yeni.coz('yeni bitti')
    expect(await y).toEqual({ durum: 'tamam', deger: 'yeni bitti' })
    expect((await sinir.calistir(kim, 'kimlik', () => Promise.resolve('serbest'))).durum).toBe('tamam')
  })

  it('zaman aşımına uğrayan eski iş, kilidi alan yeni eylemin kilidini bozmaz', async () => {
    const { sinir, z } = kur()
    const eski = askida<string>()
    const yeni = askida<string>()
    const e = sinir.calistir(kim, 'kimlik', () => eski.soz)
    z.dol()
    expect(await e).toEqual({ durum: 'zaman-asimi' })
    const y = sinir.calistir(kim, 'kimlik', () => yeni.soz)
    eski.coz('çok geç') // eski iş şimdi biter: yeni sahibin kilidine dokunmaz
    await Promise.resolve()
    expect(await sinir.calistir(kim, 'kimlik', () => Promise.resolve('izinsiz'))).toEqual({ durum: 'cok-istek' })
    yeni.coz('tamam')
    expect(await y).toEqual({ durum: 'tamam', deger: 'tamam' })
  })
})

describe('süreç genelinde tek örnek (globalThis)', () => {
  it('modül yeniden içe alınınca (ayrı paket kopyası) AYNI örnek paylaşılır ve anahtar globalThis üzerindedir', async () => {
    vi.resetModules()
    const a = await import('./pahali-eylem-siniri')
    vi.resetModules()
    const b = await import('./pahali-eylem-siniri')
    expect(a).not.toBe(b) // gerçekten iki ayrı modül örneği
    expect(a.pahaliEylemSiniri).toBe(b.pahaliEylemSiniri)
    expect(Reflect.get(globalThis, Symbol.for('venthub.pahaliEylemSiniri'))).toBe(a.pahaliEylemSiniri)
    // ortak durum: bir modülde alınan kilit diğerinde görünür
    const tutulan = askida<string>()
    const uzun = a.pahaliEylemSiniri.calistir(kim, 'kimlik', () => tutulan.soz)
    expect(await b.pahaliEylemSiniri.calistir(kim, 'kimlik', () => Promise.resolve('x'))).toEqual({ durum: 'cok-istek' })
    tutulan.coz('b')
    await uzun
    a.pahaliEylemSiniri.sifirla()
  })

  it('globalThis üzerinde geçersiz bir değer varsa yenisi kurulur (bozuk değer örnek sayılmaz)', async () => {
    const anahtar = Symbol.for('venthub.pahaliEylemSiniri')
    const onceki: unknown = Reflect.get(globalThis, anahtar)
    Reflect.set(globalThis, anahtar, { calistir: 1 })
    try {
      vi.resetModules()
      const m = await import('./pahali-eylem-siniri')
      expect(typeof m.pahaliEylemSiniri.calistir).toBe('function')
      expect(m.ortakSiniriAl()).toBe(m.pahaliEylemSiniri)
    } finally {
      Reflect.set(globalThis, anahtar, onceki)
    }
  })
})
