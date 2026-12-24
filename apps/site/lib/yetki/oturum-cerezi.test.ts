// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  SDK_YENILEME_PAYI_SN,
  YENILEME_ESIGI_SN,
  belirtecBitisSn,
  cerezdekiOturum,
  oturumCerezAnahtari,
  yenilemeKarari,
} from './oturum-cerezi'
import { jwt, oturumCerezleri, ANAHTAR } from './test-destegi/oturum'

const SIMDI = 1_800_000_000

describe('oturumCerezAnahtari', () => {
  it('SDK varsayılanını Supabase adresinin ilk etiketinden türetir', () => {
    expect(oturumCerezAnahtari('https://abcdefgh.supabase.co')).toBe('sb-abcdefgh-auth-token')
    expect(oturumCerezAnahtari('http://127.0.0.1:54321')).toBe('sb-127-auth-token')
  })
  it('adres yoksa ya da bozuksa null', () => {
    expect(oturumCerezAnahtari(undefined)).toBeNull()
    expect(oturumCerezAnahtari('')).toBeNull()
    expect(oturumCerezAnahtari('adres degil')).toBeNull()
  })
})

describe('cerezdekiOturum', () => {
  it('base64url kodlu tek çerezi okur', () => {
    const o = cerezdekiOturum(oturumCerezleri({ exp: SIMDI + 600 }), ANAHTAR)
    expect(o?.yenilemeBelirteci).toBe('yenileme-1')
    expect(o && belirtecBitisSn(o.erisimBelirteci)).toBe(SIMDI + 600)
  })

  it('.0/.1 parçalarını sırayla birleştirir', () => {
    const o = cerezdekiOturum(oturumCerezleri({ exp: SIMDI + 600, parcali: true }), ANAHTAR)
    expect(o?.yenilemeBelirteci).toBe('yenileme-1')
  })

  it('eksik ilk parça, yalnız ikinci parça, bozuk değer ve yanlış anahtar null verir', () => {
    expect(cerezdekiOturum([{ name: `${ANAHTAR}.1`, value: 'x' }], ANAHTAR)).toBeNull()
    expect(cerezdekiOturum([{ name: ANAHTAR, value: 'base64-@@@' }], ANAHTAR)).toBeNull()
    expect(cerezdekiOturum([{ name: ANAHTAR, value: 'duz-metin' }], ANAHTAR)).toBeNull()
    expect(cerezdekiOturum([{ name: ANAHTAR, value: '[]' }], ANAHTAR)).toBeNull()
    expect(cerezdekiOturum(oturumCerezleri({ exp: SIMDI }), 'sb-baska-auth-token')).toBeNull()
  })

  it('JSON düz metin (base64 önekisiz) de okunur; belirteçler dize değilse null', () => {
    const duz = JSON.stringify({ access_token: jwt(SIMDI + 5), refresh_token: 'y' })
    expect(cerezdekiOturum([{ name: ANAHTAR, value: duz }], ANAHTAR)?.yenilemeBelirteci).toBe('y')
    expect(cerezdekiOturum([{ name: ANAHTAR, value: JSON.stringify({ access_token: 1, refresh_token: 'y' }) }], ANAHTAR)).toBeNull()
  })

  it('aşırı büyük değeri çözmez', () => {
    expect(cerezdekiOturum([{ name: ANAHTAR, value: 'base64-' + 'A'.repeat(70_000) }], ANAHTAR)).toBeNull()
  })
})

describe('belirtecBitisSn', () => {
  it('exp okur; sayı değilse ya da biçim bozuksa null', () => {
    expect(belirtecBitisSn(jwt(123))).toBe(123)
    expect(belirtecBitisSn('a.b')).toBeNull()
    expect(belirtecBitisSn('a.!!.c')).toBeNull()
    expect(belirtecBitisSn(`a.${Buffer.from('{"exp":"x"}').toString('base64url')}.c`)).toBeNull()
  })
})

describe('yenilemeKarari', () => {
  const karar = (kalanSn: number) => yenilemeKarari(oturumCerezleri({ exp: SIMDI + kalanSn }), ANAHTAR, SIMDI)

  it('çerez yoksa yok', () => {
    expect(yenilemeKarari([], ANAHTAR, SIMDI)).toEqual({ tur: 'yok' })
  })

  it('eşik ve üstü taze; eşiğin altı yenile', () => {
    expect(karar(YENILEME_ESIGI_SN).tur).toBe('taze')
    expect(karar(3600).tur).toBe('taze')
    expect(karar(YENILEME_ESIGI_SN - 1).tur).toBe('yenile')
    expect(karar(-500).tur).toBe('yenile')
  })

  it('SDK payı içindeyse sdkYenilerdi doğru (getSession yeter), payın dışındaysa yanlış (refreshSession zorlar)', () => {
    const iceride = karar(SDK_YENILEME_PAYI_SN)
    const disarida = karar(SDK_YENILEME_PAYI_SN + 1)
    expect(iceride.tur === 'yenile' && iceride.sdkYenilerdi).toBe(true)
    expect(disarida.tur === 'yenile' && disarida.sdkYenilerdi).toBe(false)
  })

  it('exp okunamazsa yenilemeye değer sayılır (oran sınırı sınırlar)', () => {
    const cerezler = oturumCerezleri({ erisim: 'bozuk-belirtec' })
    expect(yenilemeKarari(cerezler, ANAHTAR, SIMDI).tur).toBe('yenile')
  })

  it('JWT exp ile oturumun expires_at alanı çelişirse ERKEN olan geçerli (SDK expires_at\'a bakar: oran sınırı atlanamaz)', () => {
    const jwtIleride = yenilemeKarari(oturumCerezleri({ exp: SIMDI + 3600, sdkExp: SIMDI - 1000 }), ANAHTAR, SIMDI)
    expect(jwtIleride.tur).toBe('yenile')
    const alanIleride = yenilemeKarari(oturumCerezleri({ exp: SIMDI + 10, sdkExp: SIMDI + 3600 }), ANAHTAR, SIMDI)
    expect(alanIleride.tur).toBe('yenile')
    expect(yenilemeKarari(oturumCerezleri({ exp: SIMDI + 3600, sdkExp: SIMDI + 3500 }), ANAHTAR, SIMDI).tur).toBe('taze')
  })

  it('expires_at yoksa yalnız JWT exp; expires_at sayı değilse yenilemeye değer', () => {
    expect(yenilemeKarari(oturumCerezleri({ exp: SIMDI + 3600, sdkExp: 'yok' }), ANAHTAR, SIMDI).tur).toBe('taze')
    const bozuk = yenilemeKarari(oturumCerezleri({ exp: SIMDI + 3600, sdkExp: 'yarin' }), ANAHTAR, SIMDI)
    expect(bozuk.tur === 'yenile' && bozuk.sdkYenilerdi).toBe(true)
  })

  it('eşik SDK payından BÜYÜKTÜR (aksi halde Server Component yenilemeyi kendisi başlatır)', () => {
    expect(YENILEME_ESIGI_SN).toBeGreaterThan(SDK_YENILEME_PAYI_SN)
  })
})
