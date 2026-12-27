// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  HESAP_CEREZ_ADI,
  HESAP_CEREZ_SECENEKLERI,
  HESAP_IPUCU_OMRU_SN,
  hesapIpucuCerezeYaz,
  hesapIpucuDogrula,
  hesapIpucuUret,
  type HesapCerezYazici,
} from './hesap-cerezi'
import { isaretAnahtari, kurtarmaIsaretiUret } from './kurtarma-isareti'

/** Yardımcı ipucu çerezi (ALT-471; şartname §4). Anahtar ve kimlikler SAHTEDİR; zaman sahte (`simdiMs` parametresi). */
const HAM_ANAHTAR = 'test-hesap-ipucu-anahtari-yalniz-ci-icin-0123456789'
const ANAHTAR = isaretAnahtari(HAM_ANAHTAR)
const BASKA = isaretAnahtari('baska-bir-test-anahtari-yalniz-ci-icin-9876543210')
const KIMLIK = 'kimlik-ornek-1'
const T0 = 1_800_000_000_000

const uret = (ek: Partial<Parameters<typeof hesapIpucuUret>[0]> = {}): string => {
  const d = hesapIpucuUret({ kimlikId: KIMLIK, tur: 'panel', cari: null, anahtar: ANAHTAR, simdiMs: T0, ...ek })
  if (d === null) throw new Error('ipucu üretilemedi')
  return d
}

describe('özellikler', () => {
  it('çerez adı vh-hesap; HttpOnly, Secure, SameSite=Lax, yol /; ömür sınırlı', () => {
    expect(HESAP_CEREZ_ADI).toBe('vh-hesap')
    expect(HESAP_CEREZ_SECENEKLERI).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: HESAP_IPUCU_OMRU_SN })
    expect(HESAP_IPUCU_OMRU_SN).toBeGreaterThan(0)
    expect(HESAP_IPUCU_OMRU_SN).toBeLessThanOrEqual(86_400)
  })
})

describe('üretim ve doğrulama', () => {
  it('turlar gidiş dönüş: panel, kişisel, firma türleri (cari ile)', () => {
    expect(hesapIpucuDogrula(uret(), ANAHTAR, KIMLIK, T0)).toEqual({ tur: 'panel', cari: null })
    expect(hesapIpucuDogrula(uret({ tur: 'kisisel' }), ANAHTAR, KIMLIK, T0)).toEqual({ tur: 'kisisel', cari: null })
    expect(hesapIpucuDogrula(uret({ tur: 'bayi', cari: 'cari_ornek-1' }), ANAHTAR, KIMLIK, T0)).toEqual({ tur: 'bayi', cari: 'cari_ornek-1' })
  })

  it('anahtar yoksa ipucu ÜRETİLMEZ ve hiçbir ipucu geçerli sayılmaz', () => {
    expect(hesapIpucuUret({ kimlikId: KIMLIK, tur: 'panel', cari: null, anahtar: null, simdiMs: T0 })).toBeNull()
    expect(hesapIpucuDogrula(uret(), null, KIMLIK, T0)).toBeNull()
  })

  it('kısa anahtar (32 bayttan az) anahtar sayılmaz', () => {
    expect(isaretAnahtari('kisa')).toBeNull()
  })

  it('süre: ömür içinde geçerli, bitiş anında ve sonrasında geçersiz', () => {
    const d = uret()
    expect(hesapIpucuDogrula(d, ANAHTAR, KIMLIK, T0 + (HESAP_IPUCU_OMRU_SN - 1) * 1000)).not.toBeNull()
    expect(hesapIpucuDogrula(d, ANAHTAR, KIMLIK, T0 + HESAP_IPUCU_OMRU_SN * 1000)).toBeNull()
    expect(hesapIpucuDogrula(d, ANAHTAR, KIMLIK, T0 + (HESAP_IPUCU_OMRU_SN + 5) * 1000)).toBeNull()
  })

  it('başka kullanıcının ipucu bu kullanıcıda geçersiz (paylaşılan tarayıcıda seçim sızmaz)', () => {
    expect(hesapIpucuDogrula(uret(), ANAHTAR, 'kimlik-ornek-2', T0)).toBeNull()
    expect(hesapIpucuDogrula(uret(), ANAHTAR, '', T0)).toBeNull()
  })

  it('başka anahtarla imzalanmış ipucu geçersiz', () => {
    expect(hesapIpucuDogrula(uret({ anahtar: BASKA }), ANAHTAR, KIMLIK, T0)).toBeNull()
  })

  it('geçersiz cari biçimi üretimi reddeder (çerez yazılmaz)', () => {
    expect(hesapIpucuUret({ kimlikId: KIMLIK, tur: 'bayi', cari: 'a.b', anahtar: ANAHTAR, simdiMs: T0 })).toBeNull()
    expect(hesapIpucuUret({ kimlikId: KIMLIK, tur: 'bayi', cari: '', anahtar: ANAHTAR, simdiMs: T0 })).toBeNull()
    expect(hesapIpucuUret({ kimlikId: '', tur: 'panel', cari: null, anahtar: ANAHTAR, simdiMs: T0 })).toBeNull()
  })

  it('kurtarma işareti ipucu yerine geçemez (alan ayrımı): aynı anahtarla imzalı işaret geçersiz', () => {
    const isaret = kurtarmaIsaretiUret({ kullaniciKimligi: KIMLIK, anahtar: ANAHTAR, simdiMs: T0 })
    expect(isaret).not.toBeNull()
    expect(hesapIpucuDogrula(isaret ?? '', ANAHTAR, KIMLIK, T0)).toBeNull()
  })
})

describe('çerez ELLE DEĞİŞTİRİLİNCE yetki genişlemez: her oynama geçersiz olur', () => {
  const parcala = (d: string) => d.split('.')
  const birlestir = (p: string[]) => p.join('.')

  it('tür yükseltme (kişisel → panel) imzayı bozar', () => {
    const p = parcala(uret({ tur: 'kisisel' }))
    p[2] = 'panel'
    expect(hesapIpucuDogrula(birlestir(p), ANAHTAR, KIMLIK, T0)).toBeNull()
  })

  it('cari eklemek ya da değiştirmek imzayı bozar', () => {
    const p = parcala(uret({ tur: 'bayi', cari: 'cari-a' }))
    p[3] = Buffer.from('cari-b', 'utf8').toString('base64url')
    expect(hesapIpucuDogrula(birlestir(p), ANAHTAR, KIMLIK, T0)).toBeNull()
  })

  it('bitişi uzatmak imzayı bozar', () => {
    const p = parcala(uret())
    p[4] = String(Number(p[4]) + 999_999)
    expect(hesapIpucuDogrula(birlestir(p), ANAHTAR, KIMLIK, T0)).toBeNull()
  })

  it('kimliği başkasınınkiyle değiştirmek imzayı bozar', () => {
    const p = parcala(uret())
    p[1] = Buffer.from('kimlik-ornek-2', 'utf8').toString('base64url')
    expect(hesapIpucuDogrula(birlestir(p), ANAHTAR, 'kimlik-ornek-2', T0)).toBeNull()
  })

  it('imzayı atmak, kısaltmak, uzatmak ya da son karakterini değiştirmek geçersizdir', () => {
    const d = uret()
    const p = parcala(d)
    expect(hesapIpucuDogrula(birlestir(p.slice(0, 5)), ANAHTAR, KIMLIK, T0)).toBeNull()
    expect(hesapIpucuDogrula(`${d}x`, ANAHTAR, KIMLIK, T0)).toBeNull()
    expect(hesapIpucuDogrula(d.slice(0, -2), ANAHTAR, KIMLIK, T0)).toBeNull()
    const son = d.at(-1) === 'A' ? 'B' : 'A'
    expect(hesapIpucuDogrula(`${d.slice(0, -1)}${son}`, ANAHTAR, KIMLIK, T0)).toBeNull()
  })

  it.each([
    ['boş', ''],
    ['alansız', 'panel'],
    ['sürüm yok', 'v2.a.panel.-.1.x'],
    ['kısmi', 'v1.a.panel'],
    ['çok uzun', 'v'.repeat(600)],
  ])('bozuk biçim: %s', (_ad, deger) => {
    expect(hesapIpucuDogrula(deger, ANAHTAR, KIMLIK, T0)).toBeNull()
  })

  it('çerez yok (undefined) geçersizdir', () => {
    expect(hesapIpucuDogrula(undefined, ANAHTAR, KIMLIK, T0)).toBeNull()
  })
})

describe('hesapIpucuCerezeYaz', () => {
  function yazici() {
    const olaylar: { tur: 'set' | 'delete'; ad: string; deger?: string; secenek?: unknown }[] = []
    const y: HesapCerezYazici = {
      set: (ad, deger, secenek) => olaylar.push({ tur: 'set', ad, deger, secenek }),
      delete: (ad) => olaylar.push({ tur: 'delete', ad }),
    }
    return { y, olaylar }
  }
  const panel = { tur: 'panel', cari: null, anahtar: 'panel' } as const

  it('anahtar varken imzalı çerezi özelliklerle yazar; yazılan değer doğrulanır', () => {
    const { y, olaylar } = yazici()
    hesapIpucuCerezeYaz(y, HAM_ANAHTAR, KIMLIK, panel, T0)
    expect(olaylar).toHaveLength(1)
    expect(olaylar[0]).toMatchObject({ tur: 'set', ad: 'vh-hesap', secenek: HESAP_CEREZ_SECENEKLERI })
    expect(hesapIpucuDogrula(olaylar[0]?.deger, ANAHTAR, KIMLIK, T0)).toEqual({ tur: 'panel', cari: null })
  })

  it('hesap null ise çerez silinir', () => {
    const { y, olaylar } = yazici()
    hesapIpucuCerezeYaz(y, HAM_ANAHTAR, KIMLIK, null, T0)
    expect(olaylar).toEqual([{ tur: 'delete', ad: 'vh-hesap' }])
  })

  it('anahtar yoksa ya da kısaysa çerez YAZILMAZ ve bayat çerez silinir (ipucu yetki taşımaz, giriş etkilenmez)', () => {
    for (const ham of [undefined, 'kisa']) {
      const { y, olaylar } = yazici()
      hesapIpucuCerezeYaz(y, ham, KIMLIK, panel, T0)
      expect(olaylar).toEqual([{ tur: 'delete', ad: 'vh-hesap' }])
    }
  })
})
