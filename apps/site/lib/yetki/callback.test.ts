// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))

import { gunluk } from '@/lib/tazeleme/gunluk'

import { callbackIsle, type CallbackIstemcisi } from './callback'
import { isaretAnahtari, kurtarmaIsaretiDogrula } from './kurtarma-isareti'
import {
  cerezKavanozu,
  gotrueHatasi,
  istemciKur,
  KOK,
  KULLANICI,
  oturumYaniti,
  sahteAgKur,
  TEST_ISARET_ANAHTARI,
} from './test-destegi/auth-uclari'

/**
 * Gerçek SDK + sahte `fetch` + bellek içi çerez kavanozu: `redirectType === 'recovery'` kararı SDK'nın gerçek PKCE doğrulayıcı
 * çerezinden gelir (taklitle ölçülmez). Anahtar değeri çıktıya basılmaz.
 */
const SIMDI = Date.now()

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** Tarayıcıda akışı başlatır: doğrulayıcı çerezi kavanoza yazılır (kurtarma ya da Google). */
async function akisiBaslat(tur: 'kurtarma' | 'google') {
  const kavanoz = cerezKavanozu()
  const istemci = istemciKur(kavanoz)
  sahteAgKur(() => Response.json({}))
  if (tur === 'kurtarma') await istemci.auth.resetPasswordForEmail('ci@example.test', { redirectTo: `${KOK}/auth/callback` })
  else await istemci.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${KOK}/auth/callback`, skipBrowserRedirect: true } })
  return kavanoz
}

async function calistir(sorgu: string, kavanoz: ReturnType<typeof cerezKavanozu>, yanit: () => Response = oturumYaniti, anahtarHam: string | null = TEST_ISARET_ANAHTARI) {
  const ag = sahteAgKur(() => yanit())
  const istemci = istemciKur(kavanoz)
  const sonuc = await callbackIsle({ sorgu: new URLSearchParams(sorgu), istemci, isaretAnahtariHam: anahtarHam ?? undefined, simdiMs: SIMDI })
  return { sonuc, ag }
}

describe('callback: başarı', () => {
  it('kurtarma değişimi: işaret üretilir, kullanıcıya bağlıdır, hedef şifre-yenile sayfasıdır; oturum çerezi yazılır', async () => {
    const kavanoz = await akisiBaslat('kurtarma')
    const { sonuc, ag } = await calistir('code=kod-1&dil=en', kavanoz)
    expect(sonuc.tur).toBe('kurtarma')
    expect(sonuc.hedef).toBe('/en/auth/reset-password')
    const dogrulama = kurtarmaIsaretiDogrula(sonuc.isaret?.deger, isaretAnahtari(TEST_ISARET_ANAHTARI), SIMDI)
    expect(dogrulama).toMatchObject({ gecerli: true, kullaniciKimligi: KULLANICI })
    expect(ag.cagrilar.some((c) => c.adres.includes('/token?grant_type=pkce'))).toBe(true)
    expect(kavanoz.liste.some((c) => c.name.startsWith('sb-abcdefgh-auth-token') && !c.name.includes('code-verifier'))).toBe(true)
  })

  it('kurtarmada `next` yok sayılır: hedef sabittir', async () => {
    const kavanoz = await akisiBaslat('kurtarma')
    const { sonuc } = await calistir(`code=k&next=${encodeURIComponent('https://kotu.example')}`, kavanoz)
    expect(sonuc.hedef).toBe('/tr/auth/reset-password')
  })

  it('kurtarma kararı adresten gelmez: `type=recovery` eklemek sıradan girişi kurtarma yapmaz', async () => {
    const kavanoz = await akisiBaslat('google')
    const { sonuc } = await calistir('code=k&type=recovery&redirectType=recovery', kavanoz)
    expect(sonuc.tur).toBe('giris')
    expect(sonuc.isaret).toBeUndefined()
  })

  it('sıradan giriş (Google): işaret yok; `next` guvenliHedef ile doğrulanır, hesap sayfasına gider', async () => {
    const kavanoz = await akisiBaslat('google')
    const { sonuc } = await calistir(`code=k&next=${encodeURIComponent('/tr/hesap')}`, kavanoz)
    expect(sonuc).toEqual({ tur: 'giris', hedef: '/tr/hesap' })
  })

  it('anahtar yok ya da 32 bayttan kısa: kurtarma işareti ÜRETİLMEZ (oturum yine kurulur, şifre-yenile kapalı kalır)', async () => {
    for (const ham of [null, '', 'kisa-anahtar']) {
      const kavanoz = await akisiBaslat('kurtarma')
      const { sonuc } = await calistir('code=k', kavanoz, oturumYaniti, ham)
      expect(sonuc.tur).toBe('kurtarma')
      expect(sonuc.isaret).toBeUndefined()
      // Sessiz değil: sebep günlüğe düşer (sır içermez).
      expect(vi.mocked(gunluk).mock.calls.at(-1)).toEqual(['uyari', 'auth-callback-isaret-uretilemedi'])
    }
  })
})

describe('callback: next açık yönlendirme denemeleri', () => {
  const kotuler = ['https://kotu.example/tr/hesap', '//kotu.example', '/\\kotu.example', 'javascript:alert(1)', '/tr/hesap?x=1', '/en/hesap', '/tr/auth/login', '/tr/hesap%2f..%2f', '/tr/hesap\r\nSet-Cookie: a=b']

  it.each(kotuler)('%s varsayılan hesap sayfasına düşer', async (kotu) => {
    const kavanoz = await akisiBaslat('google')
    const { sonuc } = await calistir(`code=k&next=${encodeURIComponent(kotu)}`, kavanoz)
    expect(sonuc.hedef).toBe('/tr/hesap')
  })

  it('İngilizce girişte varsayılan hedef İngilizce hesap adresidir', async () => {
    const kavanoz = await akisiBaslat('google')
    const { sonuc } = await calistir('code=k&dil=en&next=https://kotu.example', kavanoz)
    expect(sonuc.hedef).toBe('/en/account')
  })
})

describe('callback: hata → girişe ?hata=bag (başka değer yazılmaz)', () => {
  const GIRIS = { tr: '/tr/auth/login?hata=bag', en: '/en/auth/login?hata=bag' }

  it('kod yok, boş, aşırı uzun ya da sağlayıcı `error` taşıyor: GoTrue çağrılmaz', async () => {
    for (const sorgu of ['', 'code=', `code=${'k'.repeat(3000)}`, 'error=access_denied', 'code=k&error_code=otp_expired', 'error_description=gizli%20metin']) {
      const kavanoz = await akisiBaslat('kurtarma')
      const { sonuc, ag } = await calistir(sorgu, kavanoz)
      expect(sonuc).toEqual({ tur: 'hata', hedef: GIRIS.tr })
      expect(ag.cagrilar).toEqual([])
    }
  })

  it('geçersiz ya da kullanılmış kod (GoTrue 4xx): hata; hedef ham hata metnini ya da kodu taşımaz', async () => {
    const kavanoz = await akisiBaslat('kurtarma')
    const { sonuc } = await calistir('code=kullanilmis&dil=en', kavanoz, () => gotrueHatasi(400, 'flow_state_not_found'))
    expect(sonuc).toEqual({ tur: 'hata', hedef: GIRIS.en })
    expect(sonuc.hedef).not.toContain('flow_state')
    expect(sonuc.hedef).not.toContain('kullanilmis')
    expect(sonuc.isaret).toBeUndefined()
  })

  it('doğrulayıcı çerezi yok (başka tarayıcıda açılan bağlantı): hata', async () => {
    const { sonuc } = await calistir('code=k', cerezKavanozu())
    expect(sonuc).toEqual({ tur: 'hata', hedef: GIRIS.tr })
  })

  it('ağ hatası ve istisna: hata; istemci yok (ortam/sınır): hata', async () => {
    const kavanoz = await akisiBaslat('kurtarma')
    const { sonuc } = await calistir('code=k', kavanoz, () => {
      throw new Error('ag')
    })
    expect(sonuc.tur).toBe('hata')
    const patlayan: CallbackIstemcisi = { auth: { exchangeCodeForSession: () => Promise.reject(new Error('gizli-ayrinti')) } }
    expect(await callbackIsle({ sorgu: new URLSearchParams('code=k'), istemci: patlayan, isaretAnahtariHam: TEST_ISARET_ANAHTARI, simdiMs: SIMDI })).toEqual({ tur: 'hata', hedef: GIRIS.tr })
    expect(await callbackIsle({ sorgu: new URLSearchParams('code=k'), istemci: null, isaretAnahtariHam: TEST_ISARET_ANAHTARI, simdiMs: SIMDI })).toEqual({ tur: 'hata', hedef: GIRIS.tr })
  })

  it('oturumsuz başarı yanıtı hata sayılır; dil değeri yalnız en/tr olur', async () => {
    const bos: CallbackIstemcisi = { auth: { exchangeCodeForSession: async () => ({ data: { user: null, session: null }, error: null }) } }
    expect(await callbackIsle({ sorgu: new URLSearchParams('code=k&dil=%3Cscript%3E'), istemci: bos, isaretAnahtariHam: undefined, simdiMs: SIMDI })).toEqual({ tur: 'hata', hedef: GIRIS.tr })
  })
})
