import { beforeEach, describe, expect, it } from 'vitest'

import {
  isaretAnahtari,
  isaretiTuket,
  isaretTuketiminiSifirla,
  KURTARMA_OMRU_SN,
  kurtarmaIsaretiDogrula,
  kurtarmaIsaretiUret,
} from './kurtarma-isareti'
import { KULLANICI, TEST_ISARET_ANAHTARI } from './test-destegi/auth-uclari'

const SIMDI = Date.UTC(2026, 11, 23, 12, 0, 0)
const anahtar = isaretAnahtari(TEST_ISARET_ANAHTARI)
const baskaAnahtar = isaretAnahtari('baska-bir-test-anahtari-yalniz-ci-icin-9876543210')

function uret(ek: { nonce?: string; omurSn?: number; kimlik?: string } = {}): string {
  const s = kurtarmaIsaretiUret({ kullaniciKimligi: ek.kimlik ?? KULLANICI, anahtar, simdiMs: SIMDI, ...(ek.nonce ? { nonce: ek.nonce } : null), ...(ek.omurSn ? { omurSn: ek.omurSn } : null) })
  if (s === null) throw new Error('işaret üretilemedi')
  return s
}

beforeEach(() => isaretTuketiminiSifirla())

describe('imza anahtarı (fail-closed)', () => {
  it('yok, boş ya da 32 bayttan kısa anahtar null verir; işaret üretilmez', () => {
    for (const ham of [undefined, '', 'k'.repeat(31)]) {
      expect(isaretAnahtari(ham)).toBeNull()
      expect(kurtarmaIsaretiUret({ kullaniciKimligi: KULLANICI, anahtar: isaretAnahtari(ham), simdiMs: SIMDI })).toBeNull()
    }
  })

  it('uzunluk BAYT olarak sayılır: 16 iki baytlık karakter = 32 bayt kabul, 15 karakter ret', () => {
    expect(isaretAnahtari('ş'.repeat(16))).not.toBeNull()
    expect(isaretAnahtari('ş'.repeat(15))).toBeNull()
    expect(isaretAnahtari('k'.repeat(32))).not.toBeNull()
  })

  it('anahtar yokken HER işaret geçersizdir (başka anahtarla üretilmiş geçerli işaret bile)', () => {
    expect(kurtarmaIsaretiDogrula(uret(), null, SIMDI)).toEqual({ gecerli: false, neden: 'anahtar' })
  })

  it('anahtar değeri işarette ve hata sonuçlarında görünmez', () => {
    const isaret = uret()
    expect(isaret).not.toContain(TEST_ISARET_ANAHTARI)
    expect(JSON.stringify(kurtarmaIsaretiDogrula(isaret, baskaAnahtar, SIMDI))).not.toContain(TEST_ISARET_ANAHTARI)
  })
})

describe('işaret doğrulama', () => {
  it('geçerli işaret kullanıcı kimliğini, nonce ve bitişi verir', () => {
    const s = kurtarmaIsaretiDogrula(uret({ nonce: 'nonce-1' }), anahtar, SIMDI + 1_000)
    expect(s).toEqual({ gecerli: true, kullaniciKimligi: KULLANICI, nonce: 'nonce-1', bitisSn: Math.floor(SIMDI / 1000) + KURTARMA_OMRU_SN })
  })

  it('kurcalama: kimlik, bitiş, nonce ya da imzanın tek karakteri değişirse imza reddeder', () => {
    const [v, k, b, n, i] = uret().split('.') as [string, string, string, string, string]
    const baskaKimlik = Buffer.from('22222222-2222-4222-8222-222222222222').toString('base64url')
    const imzaDegisik = `${i.slice(0, -2)}${i.at(-2) === 'A' ? 'B' : 'A'}${i.slice(-1)}`
    expect(imzaDegisik).not.toBe(i)
    for (const kurcali of [
      [v, baskaKimlik, b, n, i],
      [v, k, String(Number(b) + 3600), n, i],
      [v, k, b, `${n}x`, i],
      [v, k, b, n, imzaDegisik],
      [v, k, b, n, i.slice(0, -4)],
      [v, k, b, n, ''],
    ]) {
      expect(kurtarmaIsaretiDogrula(kurcali.join('.'), anahtar, SIMDI).gecerli, kurcali.join('.')).toBe(false)
    }
  })

  it('kanonik olmayan imza yazımı reddedilir: son karakterin kullanılmayan 2 biti değişse de çözülen bayt aynıdır, işaret yine geçmez', () => {
    const ALFABE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
    const isaret = uret({ nonce: 'sabit-nonce' })
    const imza = isaret.slice(isaret.lastIndexOf('.') + 1)
    const onEk = isaret.slice(0, isaret.lastIndexOf('.') + 1)
    expect(imza).toHaveLength(43)
    const son = ALFABE.indexOf(imza.slice(-1))
    expect(son % 4, 'kanonik son karakterin alt 2 biti sıfırdır').toBe(0)
    expect(kurtarmaIsaretiDogrula(isaret, anahtar, SIMDI + 1_000).gecerli).toBe(true)
    // Dolgu eki de aynı baytlara çözülür; kanonik yazım tek geçerli biçimdir.
    expect(kurtarmaIsaretiDogrula(`${onEk}${imza}=`, anahtar, SIMDI + 1_000)).toEqual({ gecerli: false, neden: 'imza' })
    for (const ek of [1, 2, 3]) {
      const degisik = `${imza.slice(0, -1)}${ALFABE[son + ek]}`
      // Düzenek kendini ölçer: değişik yazım Node'da AYNI baytlara çözülür (açık yoksa bu test bir şey ölçmez).
      expect(Buffer.from(degisik, 'base64url').equals(Buffer.from(imza, 'base64url')), `${degisik} aynı bayt`).toBe(true)
      expect(kurtarmaIsaretiDogrula(`${onEk}${degisik}`, anahtar, SIMDI + 1_000)).toEqual({ gecerli: false, neden: 'imza' })
    }
  })

  it('başka anahtarla imzalanmış işaret reddedilir', () => {
    const baskaIsaret = kurtarmaIsaretiUret({ kullaniciKimligi: KULLANICI, anahtar: baskaAnahtar, simdiMs: SIMDI })
    expect(kurtarmaIsaretiDogrula(baskaIsaret ?? undefined, anahtar, SIMDI)).toEqual({ gecerli: false, neden: 'imza' })
  })

  it('biçim bozuklukları (boş, çok parça, yanlış sürüm, aşırı uzun) reddedilir', () => {
    const iyi = uret()
    for (const ham of [undefined, '', 'abc', `${iyi}.fazla`, iyi.replace(/^v1/, 'v2'), 'x'.repeat(600)]) {
      expect(kurtarmaIsaretiDogrula(ham, anahtar, SIMDI).gecerli).toBe(false)
    }
  })

  it('süre dolumu: bitiş anında ve sonrasında geçersiz, hemen öncesinde geçerli', () => {
    const isaret = uret()
    const bitisMs = (Math.floor(SIMDI / 1000) + KURTARMA_OMRU_SN) * 1000
    expect(kurtarmaIsaretiDogrula(isaret, anahtar, bitisMs - 1_000).gecerli).toBe(true)
    expect(kurtarmaIsaretiDogrula(isaret, anahtar, bitisMs)).toEqual({ gecerli: false, neden: 'sure' })
    expect(kurtarmaIsaretiDogrula(isaret, anahtar, bitisMs + 86_400_000)).toEqual({ gecerli: false, neden: 'sure' })
  })

  it('imzalı olsa bile ömür sınırının çok ötesinde bitiş taşıyan işaret reddedilir', () => {
    expect(kurtarmaIsaretiDogrula(uret({ omurSn: 86_400 }), anahtar, SIMDI)).toEqual({ gecerli: false, neden: 'sure' })
  })

  it('tek kullanımlık: tüketilen nonce ikinci kez geçerli sayılmaz; başka nonce etkilenmez', () => {
    const a = uret({ nonce: 'a' })
    const b = uret({ nonce: 'b' })
    const dogru = kurtarmaIsaretiDogrula(a, anahtar, SIMDI)
    if (!dogru.gecerli) throw new Error('beklenmedik')
    isaretiTuket(dogru.nonce, dogru.bitisSn, SIMDI)
    expect(kurtarmaIsaretiDogrula(a, anahtar, SIMDI)).toEqual({ gecerli: false, neden: 'kullanilmis' })
    expect(kurtarmaIsaretiDogrula(b, anahtar, SIMDI).gecerli).toBe(true)
  })
})
