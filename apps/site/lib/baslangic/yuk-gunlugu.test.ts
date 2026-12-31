import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SEYREK_ARALIK_MS, SIK_ARALIK_MS, SIK_SURE_MS, gercekBagimliliklar, yukGunluguBaslat, yukGunluguGerekli, type YukBagimliliklari, type YukOrnegi } from './yuk-gunlugu'

const ORNEK: YukOrnegi = { yuk1dk: 0.5, bosBellekMB: 900, olayGecikmeP99Ms: 3.2, olayGecikmeEnCokMs: 20, rssMB: 400, uptimeSn: 5 }

/** Sahte zamanlayıcı: her `zamanla` çağrısı kaydedilir, ilerlet(ms) vadesi gelenleri koşar. */
function sahte(): YukBagimliliklari & { ilerlet: (ms: number) => void; kurulan: number[]; ornekSayisi: () => number } {
  type Is = { is: () => void; ms: number; sonraki: number; iptal: boolean }
  const isler: Is[] = []
  const kurulan: number[] = []
  let simdi = 0
  let ornek = 0
  const b = {
    kurulan,
    ornekSayisi: () => ornek,
    ornekAl: (): YukOrnegi => {
      ornek += 1
      return ORNEK
    },
    zamanla: (is: () => void, ms: number) => {
      kurulan.push(ms)
      const kayit: Is = { is, ms, sonraki: simdi + ms, iptal: false }
      isler.push(kayit)
      return () => {
        kayit.iptal = true
      }
    },
    ilerlet: (ms: number) => {
      const hedef = simdi + ms
      for (;;) {
        const siradaki = isler.filter((i) => !i.iptal && i.sonraki <= hedef).sort((a, c) => a.sonraki - c.sonraki)[0]
        if (!siradaki) break
        simdi = siradaki.sonraki
        siradaki.sonraki += siradaki.ms
        siradaki.is()
      }
      simdi = hedef
    },
  }
  return b
}

let satirlar: Array<Record<string, unknown>>
beforeEach(() => {
  satirlar = []
  vi.spyOn(process.stderr, 'write').mockImplementation((p: string | Uint8Array) => {
    satirlar.push(JSON.parse(String(p)) as Record<string, unknown>)
    return true
  })
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('makine yükü günlüğü (ALT-494)', () => {
  it('ilk 3 dk 10 sn aralıkla, sonra 60 sn aralıkla yazar', () => {
    const b = sahte()
    yukGunluguBaslat(b)
    b.ilerlet(SIK_SURE_MS)
    expect(b.ornekSayisi()).toBe(SIK_SURE_MS / SIK_ARALIK_MS)
    expect(b.kurulan).toEqual([SIK_ARALIK_MS, SEYREK_ARALIK_MS])
    b.ilerlet(SEYREK_ARALIK_MS * 5)
    expect(b.ornekSayisi()).toBe(SIK_SURE_MS / SIK_ARALIK_MS + 5)
  })

  it('satır olay adı makine-yuku ve örnek alanlarını taşır, kişisel veri yok', () => {
    const b = sahte()
    yukGunluguBaslat(b)
    b.ilerlet(SIK_ARALIK_MS)
    expect(satirlar).toHaveLength(1)
    expect(satirlar[0]).toMatchObject({ olay: 'makine-yuku', seviye: 'bilgi', ...ORNEK })
  })

  it('dönen işlev günlüğü durdurur (sık aşamada da, seyrek aşamada da)', () => {
    const b = sahte()
    const dur = yukGunluguBaslat(b)
    b.ilerlet(SIK_ARALIK_MS * 2)
    dur()
    b.ilerlet(SIK_SURE_MS * 3)
    expect(b.ornekSayisi()).toBe(2)
    const b2 = sahte()
    const dur2 = yukGunluguBaslat(b2)
    b2.ilerlet(SIK_SURE_MS + SEYREK_ARALIK_MS)
    const once = b2.ornekSayisi()
    dur2()
    b2.ilerlet(SEYREK_ARALIK_MS * 10)
    expect(b2.ornekSayisi()).toBe(once)
  })

  it('örnek alma hata verirse uyarı yazar, zamanlayıcı sürer ve hata fırlatmaz', () => {
    const b = sahte()
    let say = 0
    b.ornekAl = () => {
      say += 1
      if (say === 1) throw new Error('okunamadı')
      return ORNEK
    }
    yukGunluguBaslat(b)
    expect(() => b.ilerlet(SIK_ARALIK_MS * 2)).not.toThrow()
    expect(satirlar.map((s) => s.olay)).toEqual(['makine-yuku-hata', 'makine-yuku'])
  })

  it('yalnız üretim sunucusunda; derleme, geliştirme ve kapatma anahtarı dışarıda', () => {
    expect(yukGunluguGerekli({ NODE_ENV: 'production' })).toBe(true)
    expect(yukGunluguGerekli({ NODE_ENV: 'production', NEXT_PHASE: 'phase-production-build' })).toBe(false)
    expect(yukGunluguGerekli({ NODE_ENV: 'development' })).toBe(false)
    expect(yukGunluguGerekli({ NODE_ENV: 'production', VENTHUB_YUK_GUNLUGU: '0' })).toBe(false)
  })

  it('gerçek örnek sonlu sayılar döner (loadavg, bellek, olay döngüsü)', () => {
    const o = gercekBagimliliklar().ornekAl()
    for (const v of Object.values(o)) expect(Number.isFinite(v)).toBe(true)
    expect(o.bosBellekMB).toBeGreaterThan(0)
    expect(o.rssMB).toBeGreaterThan(0)
  })
})
