import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRAIN_MS, KAPANIS_TAVAN_MS, kapaniyorMu, kapanisGerekli, kapanisiKur, kapanisiSifirla, type KapanisBagimliliklari } from './kapanis'

/**
 * Kapanış tarafı (ALT-497). Sınanan sözler: SIGTERM'de Next'in işleyicisi DRAIN_MS sonra çağrılır (önce değil), bu sürede sağlık
 * kapanıyor işaretlidir; toplam tavanı aşılmaz; ikinci SIGTERM etkisiz; Next işleyicisi yoksa doğrudan 143; tek kurulum.
 */
function kurulum(onceki: Array<(s: NodeJS.Signals) => void>) {
  let islec: ((s: NodeJS.Signals) => void) | undefined
  const zamanlayicilar: Array<{ is: () => void; ms: number; kosuldu: boolean }> = []
  const cikis = vi.fn()
  const b: KapanisBagimliliklari = {
    surec: {
      listeners: () => [...onceki],
      removeAllListeners: vi.fn(() => {
        onceki = []
      }),
      on: (is) => {
        islec = is
      },
      exit: cikis,
      uptime: () => 42.7,
    },
    zamanla: (is, ms) => {
      zamanlayicilar.push({ is, ms, kosuldu: false })
    },
  }
  return {
    b,
    cikis,
    sinyal: () => islec?.('SIGTERM'),
    ilerlet: (ms: number) => {
      for (const z of zamanlayicilar.filter((x) => !x.kosuldu && x.ms <= ms)) {
        z.kosuldu = true
        z.is()
      }
    },
    zamanlayicilar,
  }
}

beforeEach(() => {
  kapanisiSifirla()
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('kapanış drain (ALT-497)', () => {
  it('sabitler: drain Docker varsayılan durdurma süresinin (10 sn) içinde kalır, tavan drain\'den büyüktür', () => {
    expect(DRAIN_MS).toBe(5_000)
    expect(KAPANIS_TAVAN_MS).toBeGreaterThan(DRAIN_MS)
    expect(KAPANIS_TAVAN_MS).toBeLessThan(10_000)
  })

  it('SIGTERM: sağlık hemen kapanıyor olur, Next işleyicisi drain bitmeden ÇAĞRILMAZ, bitince çağrılır', () => {
    const next = vi.fn()
    const k = kurulum([next])
    kapanisiKur(k.b)
    expect(kapaniyorMu()).toBe(false)
    k.sinyal()
    expect(kapaniyorMu()).toBe(true)
    expect(next).not.toHaveBeenCalled()
    k.ilerlet(DRAIN_MS - 1)
    expect(next).not.toHaveBeenCalled()
    k.ilerlet(DRAIN_MS)
    expect(next).toHaveBeenCalledTimes(1)
    expect(next).toHaveBeenCalledWith('SIGTERM')
    expect(k.cikis).not.toHaveBeenCalled()
  })

  it('Next işleyicisi takılırsa tavanda zorla 143 ile çıkılır', () => {
    const k = kurulum([vi.fn()])
    kapanisiKur(k.b)
    k.sinyal()
    k.ilerlet(KAPANIS_TAVAN_MS)
    expect(k.cikis).toHaveBeenCalledWith(143)
  })

  it('Next işleyicisi bırakmamışsa drain sonunda doğrudan 143', () => {
    const k = kurulum([])
    kapanisiKur(k.b)
    k.sinyal()
    k.ilerlet(DRAIN_MS)
    expect(k.cikis).toHaveBeenCalledWith(143)
  })

  it('ikinci SIGTERM etkisizdir: işleyici ve zamanlayıcılar bir kez kurulur', () => {
    const next = vi.fn()
    const k = kurulum([next])
    kapanisiKur(k.b)
    k.sinyal()
    k.sinyal()
    expect(k.zamanlayicilar).toHaveLength(2)
    k.ilerlet(DRAIN_MS)
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('kurulum bir kez yapılır (ikinci kurulum eski işleyiciyi yeniden sarmaz)', () => {
    const k = kurulum([vi.fn()])
    kapanisiKur(k.b)
    kapanisiKur(k.b)
    expect(k.b.surec.removeAllListeners).toHaveBeenCalledTimes(1)
  })

  it('kurulum hata verirse fırlatmaz ve günlüğe yazar', () => {
    const k = kurulum([])
    k.b.surec.listeners = () => {
      throw new Error('yok')
    }
    expect(() => kapanisiKur(k.b)).not.toThrow()
    const yazilan = vi.mocked(process.stderr.write).mock.calls.map((c) => String(c[0])).join('')
    expect(yazilan).toContain('kapanis-kurulamadi')
  })

  it('yalnız üretim sunucusunda; derleme, geliştirme ve kapatma anahtarı dışarıda', () => {
    expect(kapanisGerekli({ NODE_ENV: 'production' })).toBe(true)
    expect(kapanisGerekli({ NODE_ENV: 'production', NEXT_PHASE: 'phase-production-build' })).toBe(false)
    expect(kapanisGerekli({ NODE_ENV: 'development' })).toBe(false)
    expect(kapanisGerekli({ NODE_ENV: 'production', VENTHUB_KAPANIS: '0' })).toBe(false)
  })
})
