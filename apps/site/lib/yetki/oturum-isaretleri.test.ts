// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const cerezListesi = vi.hoisted(() => ({ liste: [] as { name: string; value: string }[] }))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => cerezListesi.liste }) }))

import { isaretAnahtari, isaretTuketiminiSifirla, KURTARMA_CEREZ_ADI, kurtarmaIsaretiUret } from './kurtarma-isareti'
import {
  googleAcikHesapla,
  googleAcikMi,
  kurtarmaIsaretiHesapla,
  kurtarmaIsaretiVarMi,
  oturumVarHesapla,
  oturumVarMi,
} from './oturum-isaretleri'
import { KULLANICI, TEST_ISARET_ANAHTARI } from './test-destegi/auth-uclari'
import { oturumCerezleri, SUPABASE_URL } from './test-destegi/oturum'

const SIMDI = Date.now()
const oturum = () => oturumCerezleri({ exp: Math.floor(SIMDI / 1000) + 3600 })
const isaret = (anahtarHam = TEST_ISARET_ANAHTARI) =>
  kurtarmaIsaretiUret({ kullaniciKimligi: KULLANICI, anahtar: isaretAnahtari(anahtarHam), simdiMs: SIMDI }) ?? ''
const ortam = { supabaseUrl: SUPABASE_URL, anahtarHam: TEST_ISARET_ANAHTARI }

beforeEach(() => isaretTuketiminiSifirla())
afterEach(() => vi.unstubAllEnvs())

describe('googleAcikMi', () => {
  it('yalnız tam `1` açar; yok, boş, `true`, `0` KAPALI', () => {
    expect(googleAcikHesapla({})).toBe(false)
    for (const d of ['', 'true', '0', 'evet', ' 1']) expect(googleAcikHesapla({ AUTH_GOOGLE_ACIK: d })).toBe(false)
    expect(googleAcikHesapla({ AUTH_GOOGLE_ACIK: '1' })).toBe(true)
  })

  it('ortamdan okunur', () => {
    expect(googleAcikMi()).toBe(false)
    vi.stubEnv('AUTH_GOOGLE_ACIK', '1')
    expect(googleAcikMi()).toBe(true)
  })
})

describe('oturumVarMi', () => {
  it('okunabilir oturum çerezi varsa evet; yok ya da bozuksa hayır', () => {
    expect(oturumVarHesapla(oturum(), SUPABASE_URL)).toBe(true)
    expect(oturumVarHesapla([], SUPABASE_URL)).toBe(false)
    expect(oturumVarHesapla([{ name: 'sb-abcdefgh-auth-token', value: 'bozuk' }], SUPABASE_URL)).toBe(false)
    expect(oturumVarHesapla(oturum(), undefined)).toBe(false)
  })

  it('kabuk çerezleri ve ortamı bağlar', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL)
    cerezListesi.liste = oturum()
    expect(await oturumVarMi()).toBe(true)
    cerezListesi.liste = []
    expect(await oturumVarMi()).toBe(false)
  })
})

describe('kurtarmaIsaretiVarMi', () => {
  it('geçerli işaret + oturum çerezi: evet', () => {
    expect(kurtarmaIsaretiHesapla([...oturum(), { name: KURTARMA_CEREZ_ADI, value: isaret() }], ortam, SIMDI)).toBe(true)
  })

  it('işaret yok, oturum yok, süresi dolmuş, kurcalanmış ya da başka anahtarla imzalı: hayır', () => {
    const iyi = isaret()
    for (const cerezler of [
      oturum(),
      [{ name: KURTARMA_CEREZ_ADI, value: iyi }],
      [...oturum(), { name: KURTARMA_CEREZ_ADI, value: `${iyi}x` }],
      [...oturum(), { name: KURTARMA_CEREZ_ADI, value: isaret('baska-bir-test-anahtari-yalniz-ci-icin-9876543210') }],
    ]) {
      expect(kurtarmaIsaretiHesapla(cerezler, ortam, SIMDI)).toBe(false)
    }
    expect(kurtarmaIsaretiHesapla([...oturum(), { name: KURTARMA_CEREZ_ADI, value: iyi }], ortam, SIMDI + 3_600_000)).toBe(false)
  })

  it('anahtar yok ya da kısa: geçerli görünen işaret bile hayır (fail-closed)', () => {
    const cerezler = [...oturum(), { name: KURTARMA_CEREZ_ADI, value: isaret() }]
    for (const anahtarHam of [undefined, '', 'kisa']) expect(kurtarmaIsaretiHesapla(cerezler, { ...ortam, anahtarHam }, SIMDI)).toBe(false)
  })

  it('kabuk çerezleri ve ortamı bağlar', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL)
    vi.stubEnv('AUTH_ISARET_ANAHTARI', TEST_ISARET_ANAHTARI)
    cerezListesi.liste = [...oturumCerezleri({ exp: Math.floor(Date.now() / 1000) + 3600 }), { name: KURTARMA_CEREZ_ADI, value: kurtarmaIsaretiUret({ kullaniciKimligi: KULLANICI, anahtar: isaretAnahtari(TEST_ISARET_ANAHTARI), simdiMs: Date.now() }) ?? '' }]
    expect(await kurtarmaIsaretiVarMi()).toBe(true)
    vi.stubEnv('AUTH_ISARET_ANAHTARI', '')
    expect(await kurtarmaIsaretiVarMi()).toBe(false)
  })
})
