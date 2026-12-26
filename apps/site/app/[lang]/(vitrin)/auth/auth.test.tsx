import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { AUTH_ALANLARI, type AuthEylemi, type GirisDurumu, type KayitDurumu, type SifremiUnuttumDurumu, type SifreYenileDurumu } from '@/lib/yetki/auth-sozlesmesi'
import { epostaGecerliMi } from './_bilesen/auth-dogrulama'
import { authMetni } from './_bilesen/auth-metin'
import { GirisFormu, KayitFormu } from './_bilesen/giris-formlari'
import { SifreYenileAkisi } from './_bilesen/sifre-yenile-akisi'
import { googleAcikMi, kurtarmaIsaretiVarMi } from './_oturum-isaretleri'
import ForgotSayfasi from './forgot-password/page'
import GirisSayfasi from './login/page'
import KayitSayfasi from './register/page'
import SifreYenileSayfasi from './reset-password/page'

/**
 * STS-57: giriş, kayıt, şifremi unuttum, şifre yenile ekranları (şartname GS-1..GS-64). Uçlar henüz yok: gerçek eylem bağı
 * (`_eylem-baglama.ts`) dürüst yer tutucudur ve her gönderimde "şu an açılamıyor" der; başarı ve hata hâlleri sahte eylemle sınanır.
 * Beklenen metinler sözlükten DEĞİL elle yazılmış değerlerdir (çeviri bozulursa test görür).
 */

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))
const uc = vi.hoisted(() => ({ bagli: false }))
vi.mock('./_oturum-isaretleri', () => ({
  get KURTARMA_UCU_BAGLI() {
    return uc.bagli
  },
  googleAcikMi: vi.fn(() => false),
  kurtarmaIsaretiVarMi: vi.fn(async () => false),
  oturumVarMi: vi.fn(async () => false),
}))

// Yük altında axe'li testler 5 sn'yi aşabilir.
vi.setConfig({ testTimeout: 30_000 })

const googleAcik = vi.mocked(googleAcikMi)
const kurtarma = vi.mocked(kurtarmaIsaretiVarMi)
const DILLER: readonly Dil[] = ['tr', 'en']

beforeEach(() => {
  googleAcik.mockReturnValue(false)
  kurtarma.mockResolvedValue(false)
  uc.bagli = false
})
afterEach(cleanup)

const params = (lang: string) => ({ params: Promise.resolve({ lang }) })
async function girisCiz(lang: string, sorgu: { next?: string | string[]; hata?: string | string[] } = {}) {
  return render(await GirisSayfasi({ ...params(lang), searchParams: Promise.resolve(sorgu) }))
}
const gonder = async (form: HTMLElement) => {
  fireEvent.submit(form)
  await waitFor(() => expect(document.querySelector('[role="alert"], [role="status"]')).not.toBeNull())
}
const bicim = (f: HTMLElement | null) => f as HTMLFormElement
const yaz = (etiket: string, deger: string) => fireEvent.change(screen.getByLabelText(etiket), { target: { value: deger } })
/** Geçerli giriş alanları (istemci doğrulamasını geçer; gönderim sunucu eylemine gider). */
const girisDoldur = (lang: Dil = 'tr') => {
  const s = authMetni(lang)
  yaz(s['gr.eposta'], 'ali@ornek.com')
  yaz(s['gr.sifre'], 'Gizli-1234')
}
/** Geçerli kayıt alanları; `onay` KVKK kutusunu işaretler. */
const kayitDoldur = (onay = true) => {
  yaz('Ad soyad', 'Ali Veli')
  yaz('E-posta', 'ali@ornek.com')
  yaz('Şifre (en az 8 karakter)', 'Gizli-1234')
  const kutu = screen.getByRole('checkbox') as HTMLInputElement
  if (kutu.checked !== onay) fireEvent.click(kutu)
}
/** Gönderimi dener ve istemci doğrulamasının uyarısını bekler (eylem çağrılmamalı). */
const gonderUyar = async (form: HTMLElement) => {
  fireEvent.submit(form)
  await waitFor(() => expect(document.querySelector('[role="alert"]')).not.toBeNull())
}
const GIRIS_ADRESLERI = { uye: null, unuttum: null } as const
const KAYIT_ADRESLERI = { giris: null, takip: null, kvkk: null } as const

describe('adresler: rota tablosundan, iki dilde aynı klasör', () => {
  it('dört kimlik iki dilde /auth/... adresine çözülür', () => {
    expect(rotaAdresi('sabit', 'giris', 'tr')).toBe('/tr/auth/login')
    expect(rotaAdresi('sabit', 'giris', 'en')).toBe('/en/auth/login')
    expect(rotaAdresi('sabit', 'kayit', 'en')).toBe('/en/auth/register')
    expect(rotaAdresi('sabit', 'sifremi-unuttum', 'tr')).toBe('/tr/auth/forgot-password')
    expect(rotaAdresi('sabit', 'sifre-yenile', 'en')).toBe('/en/auth/reset-password')
  })
})

describe('giriş sayfası', () => {
  it.each(DILLER)('%s: tek h1, e-posta ve şifre etiketli, "Üye ol" ve "Şifremi unuttum" doğru adreste, axe 0', async (lang) => {
    const { container } = await girisCiz(lang)
    const s = authMetni(lang)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByLabelText(s['gr.eposta'])).toHaveProperty('type', 'email')
    expect(screen.getByLabelText(s['gr.sifre'])).toHaveProperty('type', 'password')
    expect(screen.getByRole('link', { name: s['gr.uye'] }).getAttribute('href')).toBe(rotaAdresi('sabit', 'kayit', lang))
    expect(screen.getByRole('link', { name: s['gr.unuttum'] }).getAttribute('href')).toBe(rotaAdresi('sabit', 'sifremi-unuttum', lang))
    expect((await axe(container)).violations).toEqual([])
  })

  it('metinler elle yazılmış değerlerle', async () => {
    await girisCiz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Giriş')
    expect(screen.getByRole('button', { name: 'Giriş Yap' })).toBeTruthy()
    cleanup()
    await girisCiz('en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sign in')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
  })

  it('v1 kapsamı: bayi başvurusu, kod kutusu ve önizleme kodu çizilmez; sol panel adımları ve "hesap türü otomatik" rozeti prototiple çizilir', async () => {
    const { container } = await girisCiz('tr')
    expect(container.textContent).not.toMatch(/Bayi başvurusu|Önizleme kodu/i)
    expect(container.querySelectorAll('input[autocomplete="one-time-code"]')).toHaveLength(0)
    expect(container.querySelectorAll('ol li')).toHaveLength(4)
    expect(container.querySelector('.auth-baslik-hat .auth-hap')?.textContent).toBe('Hesap türü otomatik')
    cleanup()
    const en = await girisCiz('en')
    expect(en.container.querySelector('.auth-baslik-hat .auth-hap')?.textContent).toBe('Account type automatic')
  })

  it.each([
    [
      'tr',
      [
        ['E-posta ve Şifre Girişi', 'E-posta adresinize göre bireysel, kurumsal, bayi ya da çalışan hesabınız otomatik bulunur.'],
        ['6 Haneli Uygulama Kodu', 'Çalışan girişinde doğrulama uygulamasındaki 6 haneli kod doğrulanır.'],
        ['Hesap Seçimi', 'Birden fazla bağlı profil varsa giriş sonrasında hangi hesapla devam edeceğinizi seçersiniz.'],
        ['Çalışma Ekranına Geçiş', 'Teklif, sipariş, stok ve cari ekranlar seçilen hesaba göre açılır.'],
      ],
    ],
    [
      'en',
      [
        ['Email and Password', 'Your personal, company, dealer or staff account is found automatically from your email.'],
        ['6-digit App Code', 'Staff sign-in verifies the 6-digit code from the authenticator app.'],
        ['Account Selection', 'If several profiles are linked, you choose which account to continue with.'],
        ['Go to Workspace', 'Quote, order, stock and account screens open for the selected account.'],
      ],
    ],
  ] as const)('%s: sol panel adımları prototipteki başlık ve açıklamayla (GS-6, OPS kararı): 1. adım etkin, ardından çalışma ekranına geçiş', async (lang, adimlar) => {
    const { container } = await girisCiz(lang)
    const li = Array.from(container.querySelectorAll('ol.auth-adimlar li'))
    expect(li.map((l) => [l.querySelector('.auth-adim-baslik')?.textContent, l.querySelector('.auth-adim-aciklama')?.textContent])).toEqual(adimlar.map((a) => [...a]))
    expect(li.map((l) => l.getAttribute('aria-current'))).toEqual(['step', null, null, null])
  })

  it('boş formda sunucu eylemi ÇAĞRILMAZ: "E-posta ve şifreyi girin." (TR) / "Enter your email and password." (EN), alanlar işaretlenir (OPS kararı 1)', async () => {
    const eylem = vi.fn<AuthEylemi<GirisDurumu>>(async () => ({ durum: 'hata', kod: 'sunucu' }))
    for (const [lang, metin] of [
      ['tr', 'E-posta ve şifreyi girin.'],
      ['en', 'Enter your email and password.'],
    ] as const) {
      const { container } = render(<GirisFormu m={authMetni(lang)} eylem={eylem} next={null} baglantiHatasi={false} adresler={GIRIS_ADRESLERI} />)
      await gonderUyar(bicim(container.querySelector('form')))
      expect(screen.getByRole('alert').textContent).toBe(metin)
      expect(container.querySelectorAll('input[aria-invalid="true"]')).toHaveLength(2)
      expect((await axe(container)).violations).toEqual([])
      cleanup()
    }
    expect(eylem).not.toHaveBeenCalled()
  })

  it('geçersiz e-posta ("E-posta adresi geçerli değil.") ve boş şifre istemcide durur; eylem çağrılmaz, geçerli alanlarla çağrılır', async () => {
    const eylem = vi.fn<AuthEylemi<GirisDurumu>>(async () => ({ durum: 'hata', kod: 'giris' }))
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={GIRIS_ADRESLERI} />)
    yaz('E-posta', 'bu-bir-eposta-degil')
    yaz('Şifre', 'Gizli-1234')
    await gonderUyar(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe('E-posta adresi geçerli değil.')
    yaz('E-posta', 'ali@ornek.com')
    yaz('Şifre', '')
    await gonderUyar(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe('E-posta ve şifreyi girin.')
    expect(eylem).not.toHaveBeenCalled()
    yaz('Şifre', 'Gizli-1234')
    fireEvent.submit(bicim(container.querySelector('form')))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('E-posta ya da şifre hatalı.'))
  })

  it('istemci hatası yazınca kalkar', async () => {
    const eylem = vi.fn<AuthEylemi<GirisDurumu>>(async () => ({ durum: 'bos' }))
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={GIRIS_ADRESLERI} />)
    await gonderUyar(bicim(container.querySelector('form')))
    yaz('E-posta', 'a')
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('yerleşim kaymaz (OPS kararı 1): şerit gövdenin DIŞINDA, çerçeve gövdenin içinde; hata kutusu kartın içinde çizilir', async () => {
    const { container } = await girisCiz('tr')
    const govde = container.querySelector('.auth-govde') as HTMLElement
    expect(govde.querySelector('nav[data-vh-konum]')).toBeNull()
    expect(container.querySelector('.vh-auth > nav[data-vh-konum], .vh-auth nav[data-vh-konum]')).not.toBeNull()
    expect(govde.querySelector('.auth-cerceve > .auth-marka')).not.toBeNull()
    await gonderUyar(bicim(container.querySelector('form')))
    expect(container.querySelector('.auth-kart [role="alert"]')).not.toBeNull()
  })

  it('form GET değil: tüm formlar eylem işlevine bağlı (action var), method get değil (JS kapalı POST ölçümü e2e işidir)', async () => {
    kurtarma.mockResolvedValue(true)
    uc.bagli = true
    const sayfalar = [
      await GirisSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }),
      await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }),
      await ForgotSayfasi(params('tr')),
      await SifreYenileSayfasi(params('tr')),
    ]
    for (const sayfa of sayfalar) {
      const { container } = render(sayfa)
      const f = bicim(container.querySelector('form'))
      expect(f, 'form yok').not.toBeNull()
      expect(f.getAttribute('action'), 'action yok').toBeTruthy()
      expect((f.getAttribute('method') ?? 'post').toLowerCase()).not.toBe('get')
      cleanup()
    }
  })

  it.each(DILLER)('%s: yer tutucu eylem "şu an açılamıyor" der (role=alert), sahte başarı ve yönlendirme yok', async (lang) => {
    const { container } = await girisCiz(lang)
    girisDoldur(lang)
    await gonder(bicim(container.querySelector('form')))
    const uyari = screen.getByRole('alert')
    expect(uyari.textContent).toBe(lang === 'tr' ? 'Bu işlem şu an açılamıyor. Lütfen biraz sonra yeniden deneyin.' : 'This is not available right now. Please try again shortly.')
    expect((await axe(container)).violations).toEqual([])
  })

  it('giriş hatasında TEK ortak ileti: hesap yok, yanlış şifre ve kapalı hesap aynı metni gösterir (SAPMA 2)', async () => {
    const eylem = async (): Promise<GirisDurumu> => ({ durum: 'hata', kod: 'giris' })
    const { container } = render(
      <GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={GIRIS_ADRESLERI} />,
    )
    girisDoldur()
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe('E-posta ya da şifre hatalı.')
    expect(container.textContent).not.toMatch(/kapalı|davet|bulunamadı|kayıtlı değil|closed|invitation/i)
  })

  it.each([
    ['bos', 'E-posta ve şifreyi girin.'],
    ['eposta', 'E-posta adresi geçerli değil.'],
    ['cok-deneme', 'Çok fazla deneme yapıldı. Daha sonra yeniden deneyin.'],
  ] as const)('hata kodu %s → ileti; dakika sayısı yok', async (kod, metin) => {
    const eylem = async (): Promise<GirisDurumu> => ({ durum: 'hata', kod })
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={GIRIS_ADRESLERI} />)
    girisDoldur()
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe(metin)
    expect(screen.getByRole('alert').textContent).not.toMatch(/\d/)
  })

  it('alan değişince görünen hata kalkar; e-posta hata sonrası korunur', async () => {
    const eylem = async (): Promise<GirisDurumu> => ({ durum: 'hata', kod: 'giris' })
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={GIRIS_ADRESLERI} />)
    const e = screen.getByLabelText('E-posta') as HTMLInputElement
    fireEvent.change(e, { target: { value: 'a@b.co' } })
    yaz('Şifre', 'Gizli-1234')
    await gonder(bicim(container.querySelector('form')))
    expect(e.value).toBe('a@b.co')
    fireEvent.change(e, { target: { value: 'a@b.com' } })
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('next: yalnız gizli alana konur (ham hâliyle); yoksa gizli alan yok', async () => {
    const { container } = await girisCiz('tr', { next: '/tr/hesap' })
    expect((container.querySelector('input[type="hidden"][name="next"]') as HTMLInputElement).value).toBe('/tr/hesap')
    cleanup()
    const bos = await girisCiz('tr')
    expect(bos.container.querySelector('input[name="next"]')).toBeNull()
  })

  it('?hata=bag: bağlantı iletisi ve yeni bağlantı bağlantısı; başka değer yok sayılır ve sayfaya yazılmaz', async () => {
    const { container } = await girisCiz('tr', { hata: 'bag' })
    expect(screen.getByRole('alert').textContent).toContain('Bağlantı geçersiz ya da süresi dolmuş.')
    expect(within(screen.getByRole('alert')).getByRole('link').getAttribute('href')).toBe('/tr/auth/forgot-password')
    expect((await axe(container)).violations).toEqual([])
    cleanup()
    const yabanci = await girisCiz('tr', { hata: '<img src=x onerror=alert(1)>' })
    expect(yabanci.container.querySelector('[role="alert"]')).toBeNull()
    expect(yabanci.container.innerHTML).not.toContain('onerror')
  })

  it('Google düğmesi yalnız googleAcikMi() true iken çizilir', async () => {
    await girisCiz('tr')
    expect(screen.queryByRole('button', { name: 'Google ile devam et' })).toBeNull()
    cleanup()
    googleAcik.mockReturnValue(true)
    const { container } = await girisCiz('tr', { next: '/tr/hesap' })
    expect(screen.getByRole('button', { name: 'Google ile devam et' })).toBeTruthy()
    expect(container.querySelectorAll('input[name="next"]')).toHaveLength(2)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('kayıt sayfası', () => {
  it.each(DILLER)('%s: ad, e-posta, şifre; şifre kuralı beş madde; Hesap aç ve Giriş yap geçişi; axe 0', async (lang) => {
    const { container } = render(await KayitSayfasi({ ...params(lang), searchParams: Promise.resolve({}) }))
    const s = authMetni(lang)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByLabelText(s['hs.ad'])).toHaveProperty('autocomplete', 'name')
    expect(screen.getByLabelText(s['gr.eposta'])).toHaveProperty('type', 'email')
    const sifre = screen.getByLabelText(s['hs.sifre8']) as HTMLInputElement
    expect(sifre.type).toBe('password')
    expect(sifre.autocomplete).toBe('new-password')
    const kural = document.getElementById(sifre.getAttribute('aria-describedby')?.split(' ')[0] ?? '')
    expect(kural?.querySelectorAll('li')).toHaveLength(5)
    expect(screen.getByRole('button', { name: s['hs.kayit-et'] })).toBeTruthy()
    expect(screen.getByRole('link', { name: s['hs.giris'] }).getAttribute('href')).toBe(rotaAdresi('sabit', 'giris', lang))
    expect((await axe(container)).violations).toEqual([])
  })

  it('şifre kuralı elle yazılmış metinle: en az 8 + küçük + büyük + rakam + sembol', async () => {
    render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      'En az 8 karakter',
      'En az bir küçük harf',
      'En az bir büyük harf',
      'En az bir rakam',
      'En az bir sembol',
    ])
  })

  it.each([
    ['tr', 'KVKK aydınlatma metnini', ' okudum.', '/tr/yasal/kvkk'],
    ['en', 'Privacy notice (KVKK)', ' — I have read it.', '/en/legal/privacy-notice'],
  ] as const)('%s: KVKK onay kutusu (name=onay, başta işaretsiz) ve aydınlatma bağlantısı HER durumda çizilir (SAPMA 3, OPS kararı); bayi kipi yok', async (lang, bag, son, adres) => {
    const { container } = render(await KayitSayfasi({ ...params(lang), searchParams: Promise.resolve({}) }))
    const kutu = screen.getByRole('checkbox') as HTMLInputElement
    expect(kutu.name).toBe(AUTH_ALANLARI.onay)
    expect(kutu.checked).toBe(false)
    const baglanti = screen.getByRole('link', { name: bag })
    expect(baglanti.getAttribute('href')).toBe(adres)
    expect(baglanti.getAttribute('target')).toBe('_blank')
    expect(baglanti.getAttribute('rel')).toContain('noopener')
    expect(kutu.closest('label')?.textContent).toBe(bag + son)
    expect(container.textContent).not.toMatch(/Bayi başvurusu|Dealer application/)
  })

  it('kayıt kartının prototipteki bütün parçaları: bölmeli seçici, "Hesap isteğe bağlıdır" cümlesi, "Şifre (en az 8 karakter)", "Hesap aç", "Sipariş ya da talep takibi →" (GS-40..48)', async () => {
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    expect(container.querySelector('nav.auth-secici')?.textContent).toBe('Giriş yapKayıt ol')
    expect(container.querySelector('.auth-ac')?.textContent).toBe('Hesap isteğe bağlıdır; üye olmadan da sipariş verilir ve teklif istenir.')
    expect(screen.getByLabelText('Şifre (en az 8 karakter)')).toHaveProperty('type', 'password')
    expect(screen.getByRole('button', { name: 'Hesap aç' })).toBeTruthy()
    const takip = screen.getByRole('link', { name: 'Sipariş ya da talep takibi →' })
    expect(takip.getAttribute('href')).toBe(rotaAdresi('sabit', 'hesap', 'tr'))
    expect(takip.closest('.auth-alt-orta')).not.toBeNull()
    // Sıra: alanlar, KVKK kutusu, düğme, alt bağlantı.
    const sira = (a: Element | null, b: Element | null) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    const kutu = container.querySelector('.auth-onay')
    const dugme = container.querySelector('button[type="submit"]')
    expect(sira(container.querySelector('#kt-sifre'), kutu) && sira(kutu, dugme) && sira(dugme, takip)).toBe(true)
  })

  it('şifre kural listesi ilk görünümü bozmaz: kapalı gelir, alan odaktayken ya da yazılırken açılır, boşken odak kaybında kapanır (GS-57)', async () => {
    render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    const liste = document.getElementById('kt-kural') as HTMLElement
    const sifre = screen.getByLabelText('Şifre (en az 8 karakter)') as HTMLInputElement
    expect(liste.getAttribute('data-acik')).toBe('0')
    expect(liste.querySelectorAll('li')).toHaveLength(5)
    fireEvent.focus(sifre)
    expect(liste.getAttribute('data-acik')).toBe('1')
    fireEvent.blur(sifre)
    expect(liste.getAttribute('data-acik')).toBe('0')
    fireEvent.focus(sifre)
    fireEvent.input(sifre, { target: { value: 'a' } })
    fireEvent.blur(sifre)
    expect(liste.getAttribute('data-acik')).toBe('1')
    fireEvent.input(sifre, { target: { value: '' } })
    expect(liste.getAttribute('data-acik')).toBe('0')
  })

  it('boş kayıt formunda sunucu eylemi ÇAĞRILMAZ: "Ad, geçerli e-posta ve en az 8 karakterlik şifre gerekli." (OPS kararı 1)', async () => {
    const eylem = vi.fn<AuthEylemi<KayitDurumu>>(async () => ({ durum: 'gonderildi' }))
    const { container } = render(<KayitFormu m={authMetni('tr')} eylem={eylem} adresler={KAYIT_ADRESLERI} />)
    await gonderUyar(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe('Ad, geçerli e-posta ve en az 8 karakterlik şifre gerekli.')
    expect(container.querySelectorAll('input[aria-invalid="true"]')).toHaveLength(3)
    expect(document.getElementById('kt-kural')?.getAttribute('data-acik')).toBe('0')
    // Kısa şifre, geçersiz e-posta ve boş ad ayrı ayrı aynı iletiyi verir.
    for (const [alan, deger] of [
      ['Şifre (en az 8 karakter)', 'Kisa-1'],
      ['E-posta', 'gecersiz'],
      ['Ad soyad', '   '],
    ] as const) {
      kayitDoldur()
      yaz(alan, deger)
      await gonderUyar(bicim(container.querySelector('form')))
      expect(screen.getByRole('alert').textContent).toBe('Ad, geçerli e-posta ve en az 8 karakterlik şifre gerekli.')
    }
    expect(eylem).not.toHaveBeenCalled()
  })

  it('KVKK kutusu işaretli değilse gönderim YOK: "Hesap açmak için KVKK onayını işaretleyin."; işaretleyince eylem onay=on ile çağrılır', async () => {
    const eylem = vi.fn<AuthEylemi<KayitDurumu>>(async () => ({ durum: 'gonderildi' }))
    const { container } = render(<KayitFormu m={authMetni('tr')} eylem={eylem} adresler={KAYIT_ADRESLERI} />)
    kayitDoldur(false)
    await gonderUyar(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe('Hesap açmak için KVKK onayını işaretleyin.')
    expect(screen.getByRole('checkbox').getAttribute('aria-invalid')).toBe('true')
    expect(eylem).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox'))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    fireEvent.submit(bicim(container.querySelector('form')))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
    const gonderilen = eylem.mock.calls[0]?.[1]
    expect(gonderilen?.get(AUTH_ALANLARI.onay)).toBe('on')
    expect(gonderilen?.get(AUTH_ALANLARI.eposta)).toBe('ali@ornek.com')
  })

  it('yer tutucu eylem: "şu an açılamıyor" ve sahte başarı ("doğrulama e-postası gönderildi") yok', async () => {
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    kayitDoldur()
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toContain('şu an açılamıyor')
    expect(container.textContent).not.toContain('Doğrulama e-postası gönderildi')
  })

  it('sunucu kural ihlali: eksik kurallar yazıyla işaretlenir, ileti role=alert', async () => {
    const eylem = async (): Promise<KayitDurumu> => ({ durum: 'hata', kod: 'sifre-kural', kurallar: ['buyuk', 'sembol'] })
    const { container } = render(<KayitFormu m={authMetni('tr')} eylem={eylem} adresler={KAYIT_ADRESLERI} />)
    kayitDoldur()
    await gonder(bicim(container.querySelector('form')))
    expect(document.getElementById('kt-kural')?.getAttribute('data-acik')).toBe('1')
    expect(screen.getByRole('alert').textContent).toBe('Şifre kurala uymuyor. Eksik olanları tamamlayın.')
    const eksik = Array.from(container.querySelectorAll('li[data-kural="eksik"]')).map((l) => l.textContent)
    expect(eksik).toEqual(['En az bir büyük harf (eksik)', 'En az bir sembol (eksik)'])
    expect((await axe(container)).violations).toEqual([])
  })

  it('gönderildi: sabit ileti role=status, e-posta yazılmaz, form kalkar', async () => {
    const eylem = async (): Promise<KayitDurumu> => ({ durum: 'gonderildi' })
    const { container } = render(<KayitFormu m={authMetni('tr')} eylem={eylem} adresler={{ ...KAYIT_ADRESLERI, giris: '/tr/auth/login' }} />)
    kayitDoldur()
    fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: 'gizli@ornek.com' } })
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('status').textContent).toContain('Doğrulama e-postası gönderildi')
    expect(container.textContent).not.toContain('gizli@ornek.com')
    expect(container.querySelector('form')).toBeNull()
  })

  it('Google düğmesi koşullu (kayıtta da aynı): kapalıyken form DEĞİL (basınca "Henüz açık değil", STS-132), açıkken gerçek form düğmesi', async () => {
    render(await KayitSayfasi({ ...params('en'), searchParams: Promise.resolve({}) }))
    const kapali = screen.getByRole('button', { name: 'Continue with Google' })
    expect(kapali.hasAttribute('data-google-kapali')).toBe(true)
    expect(kapali.closest('form')).toBeNull()
    cleanup()
    googleAcik.mockReturnValue(true)
    render(await KayitSayfasi({ ...params('en'), searchParams: Promise.resolve({}) }))
    const acik = screen.getByRole('button', { name: 'Continue with Google' })
    expect(acik.hasAttribute('data-google-kapali')).toBe(false)
    expect(acik.closest('form')).not.toBeNull()
  })
})

describe('şifremi unuttum sayfası', () => {
  it.each(DILLER)('%s: e-posta formu, axe 0, giriş bağlantısı', async (lang) => {
    const { container } = render(await ForgotSayfasi(params(lang)))
    const s = authMetni(lang)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByLabelText(s['gr.eposta'])).toHaveProperty('type', 'email')
    expect(screen.getByRole('link', { name: s['sy.geri'] }).getAttribute('href')).toBe(rotaAdresi('sabit', 'giris', lang))
    expect((await axe(container)).violations).toEqual([])
  })

  it('boş e-postada sunucu eylemi ÇAĞRILMAZ: "E-posta adresi geçerli değil." (TR) / "Email address is not valid." (EN); yazınca kalkar (OPS kararı 1)', async () => {
    const { SifremiUnuttumFormu } = await import('./_bilesen/giris-formlari')
    const eylem = vi.fn<AuthEylemi<SifremiUnuttumDurumu>>(async () => ({ durum: 'gonderildi' }))
    for (const [lang, metin] of [
      ['tr', 'E-posta adresi geçerli değil.'],
      ['en', 'Email address is not valid.'],
    ] as const) {
      const { container } = render(<SifremiUnuttumFormu m={authMetni(lang)} eylem={eylem} adresler={{ giris: null }} />)
      await gonderUyar(bicim(container.querySelector('form')))
      expect(screen.getByRole('alert').textContent).toBe(metin)
      expect(container.querySelector('input[aria-invalid="true"]')).not.toBeNull()
      yaz(authMetni(lang)['gr.eposta'], 'gecersiz')
      await gonderUyar(bicim(container.querySelector('form')))
      expect(screen.getByRole('alert').textContent).toBe(metin)
      cleanup()
    }
    expect(eylem).not.toHaveBeenCalled()
  })

  it('yer tutucu eylem "şu an açılamıyor" der; gönderildi hâlinde ileti hep aynıdır ve e-posta ekranda YOK (GS-13 düzeltmesi)', async () => {
    const { container } = render(await ForgotSayfasi(params('tr')))
    yaz('E-posta', 'kisi@ornek.com')
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toContain('şu an açılamıyor')
    cleanup()
    const { SifremiUnuttumFormu } = await import('./_bilesen/giris-formlari')
    const eylem = async (): Promise<SifremiUnuttumDurumu> => ({ durum: 'gonderildi' })
    const r = render(<SifremiUnuttumFormu m={authMetni('tr')} eylem={eylem} adresler={{ giris: '/tr/auth/login' }} />)
    fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: 'kisi@ornek.com' } })
    await gonder(bicim(r.container.querySelector('form')))
    expect(screen.getByRole('status').textContent).toBe(
      'Bu e-posta adresiyle bir hesap varsa şifre yenileme bağlantısı gönderildi. Gelen kutunuzu ve istenmeyen klasörünü kontrol edin.',
    )
    expect(document.body.textContent).not.toContain('kisi@ornek.com')
    expect(document.body.innerHTML).not.toContain('kisi@ornek.com')
  })
})

describe('şifre yenile sayfası: üç hâl', () => {
  it.each(DILLER)('%s: kurtarma ucu bağlı DEĞİL (yer tutucu) → "şu an açılamıyor", "süresi dolmuş" DEMEZ, form hiç çizilmez, axe 0', async (lang) => {
    const { container } = render(await SifreYenileSayfasi(params(lang)))
    expect(container.querySelector('form')).toBeNull()
    expect(container.querySelector('input[type="password"]')).toBeNull()
    expect(screen.getByRole('alert').textContent).toBe(lang === 'tr' ? 'Bu işlem şu an açılamıyor. Lütfen biraz sonra yeniden deneyin.' : 'This is not available right now. Please try again shortly.')
    expect(container.textContent).not.toMatch(/süresi dolmuş|has expired/i)
    expect((await axe(container)).violations).toEqual([])
  })

  it.each(DILLER)('%s: uç bağlı ama kurtarma işareti yok → süresi dolmuş hâli, form hiç çizilmez, yeni bağlantı ve yardım bağlantıları, axe 0', async (lang) => {
    uc.bagli = true
    const { container } = render(await SifreYenileSayfasi(params(lang)))
    const s = authMetni(lang)
    expect(container.querySelector('form')).toBeNull()
    expect(container.querySelector('input[type="password"]')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(s['sy.suresi-b'])
    expect(screen.getByRole('alert').textContent).toBe(s['sy.suresi-a'])
    expect(screen.getByRole('link', { name: s['sy.yeni-bag'] }).getAttribute('href')).toBe(rotaAdresi('sabit', 'sifremi-unuttum', lang))
    expect(screen.getByRole('link', { name: s['sy.destek'] }).getAttribute('href')).toBe(rotaAdresi('sabit', 'destek', lang))
    expect((await axe(container)).violations).toEqual([])
  })

  it('kurtarma işareti var → form: "Yeni şifre" etiketi ("Yeni sayfa" DEĞİL), tekrar alanı, kural listesi, yer tutucu eylem "şu an açılamıyor"', async () => {
    kurtarma.mockResolvedValue(true)
    uc.bagli = true
    const { container } = render(await SifreYenileSayfasi(params('tr')))
    expect(sozluk('tr')['sy.yeni']).toBe('Yeni şifre')
    const yeni = screen.getByLabelText('Yeni şifre', { selector: 'input' }) as HTMLInputElement
    expect(yeni.type).toBe('password')
    expect(yeni.autocomplete).toBe('new-password')
    expect(screen.getByLabelText('Yeni şifre (tekrar)')).toHaveProperty('type', 'password')
    expect(container.textContent).not.toContain('Yeni sayfa')
    expect(container.querySelectorAll('ul li')).toHaveLength(5)
    expect((await axe(container)).violations).toEqual([])
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toContain('şu an açılamıyor')
  })

  const akis = (eylem: () => Promise<SifreYenileDurumu>, formAcik = true) => (
    <SifreYenileAkisi
      m={authMetni('tr')}
      eylem={eylem}
      formAcik={formAcik}
      ucBagli
      logoSrc="/logo.svg"
      adresler={{ anasayfa: '/tr', giris: '/tr/auth/login', unuttum: '/tr/auth/forgot-password', destek: '/tr/destek' }}
    />
  )

  it('başarı: "Şifreniz değiştirildi" role=status + "Girişe git"; form kalkar; 3. adım etkin', async () => {
    const { container } = render(akis(async () => ({ durum: 'basari' })))
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('status').textContent).toContain('Şifreniz değiştirildi')
    expect(screen.getByRole('link', { name: 'Girişe git' }).getAttribute('href')).toBe('/tr/auth/login')
    expect(container.querySelector('form')).toBeNull()
    expect(container.querySelector('li[aria-current="step"]')?.textContent).toContain('Giriş')
    expect((await axe(container)).violations).toEqual([])
  })

  it('eylem "suresi" dönerse süresi dolmuş hâline geçer ve form kalkar', async () => {
    const { container } = render(akis(async () => ({ durum: 'hata', kod: 'suresi' })))
    await gonder(bicim(container.querySelector('form')))
    expect(container.querySelector('form')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bağlantının süresi dolmuş')
  })

  it.each([
    [{ durum: 'hata', kod: 'kisa' }, 'Şifre en az 8 karakter olmalı.'],
    [{ durum: 'hata', kod: 'ayni' }, 'İki şifre aynı değil.'],
    [{ durum: 'hata', kod: 'cok-deneme' }, 'Çok fazla deneme yapıldı. Daha sonra yeniden deneyin.'],
  ] as const)('hata %j → ileti role=alert', async (durum, metin) => {
    const { container } = render(akis(async () => durum))
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe(metin)
  })

  it('kural ihlali: eksik kurallar yazıyla işaretlenir', async () => {
    const { container } = render(akis(async () => ({ durum: 'hata', kod: 'kural', kurallar: ['rakam'] })))
    await gonder(bicim(container.querySelector('form')))
    expect(Array.from(container.querySelectorAll('li[data-kural="eksik"]')).map((l) => l.textContent)).toEqual(['En az bir rakam (eksik)'])
  })
})

const AUTH_YOLU = path.dirname(fileURLToPath(import.meta.url))
const dosyaOku = (g: string) => readFileSync(path.join(AUTH_YOLU, g), 'utf8')
const yorumsuz = (k: string) => k.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/** Kayıt eylemi yer tutucu mu, gerçek uca mı bağlı: `./eylemler` ya da supabase içe alma, `signUp` ya da `.auth.` çağrısı gerçek uç sayılır. */
const gercekUcMu = (kaynak: string): boolean =>
  /\bfrom\s+['"][^'"]*(?:eylemler|supabase)[^'"]*['"]|\bsignUp\b|\.auth\./i.test(yorumsuz(kaynak))

describe('KVKK bekçisi: kayıt gerçek uca bağlanınca onay kutusu ve onay kaydı ZORUNLU', () => {
  it('dedektör çapaları: yer tutucu gerçek uç sayılmaz; eylemler/supabase içe alma ve signUp sayılır', () => {
    expect(gercekUcMu("'use server'\nexport async function kayitEylemi() { return { durum: 'hata', kod: 'sunucu' } }")).toBe(false)
    expect(gercekUcMu("// ./eylemler henüz yok\nexport async function kayitEylemi() { return 1 }")).toBe(false)
    expect(gercekUcMu("import { kayit } from './eylemler'")).toBe(true)
    expect(gercekUcMu("import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'")).toBe(true)
    expect(gercekUcMu('await supabase.auth.signUp({})')).toBe(true)
  })

  it('KVKK onay kutusu (name=onay) ve aydınlatma bağlantısı yer tutucu eylemde de, gerçek uca bağlanınca da HER durumda çizilir (STS-64: karar gereği her durumda; STS-57 yalnız gerçek uçta zorunluydu)', async () => {
    expect(AUTH_ALANLARI.onay).toBe('onay')
    const gercek = gercekUcMu(dosyaOku('_eylem-baglama.ts'))
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    const kutu = container.querySelector(`input[type="checkbox"][name="${AUTH_ALANLARI.onay}"]`)
    const kvkk = container.querySelector('a[href*="kvkk"]')
    expect(kutu, gercek ? 'kayıt gerçek uca bağlandı ama KVKK onay kutusu yok' : 'KVKK onay kutusu yok').not.toBeNull()
    expect(kvkk, gercek ? 'kayıt gerçek uca bağlandı ama aydınlatma bağlantısı yok' : 'aydınlatma bağlantısı yok').not.toBeNull()
  })
})

describe('şartname düzeltmeleri (OPS okuması)', () => {
  it('GS-41: kayıt kartında "Giriş yap · Kayıt ol" seçici: seçili kayıt (aria-current), "Giriş yap" giriş adresine bağlantı; "Hesap isteğe bağlıdır" cümlesi seçicinin hemen altında (GS-40)', async () => {
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    const secici = container.querySelector('nav.auth-secici') as HTMLElement
    expect(secici.querySelector('a')?.getAttribute('href')).toBe('/tr/auth/login')
    expect(secici.querySelector('a')?.textContent).toBe('Giriş yap')
    expect(secici.querySelector('[aria-current="page"]')?.textContent).toBe('Kayıt ol')
    expect(secici.nextElementSibling?.className).toBe('auth-ac')
    expect(container.textContent).toContain('Hesap isteğe bağlıdır')
  })

  it('GS-42: kayıt kartı sırası başlık, seçici, Google + ayraç, alanlar; girişte başlık, Google + ayraç, alanlar', async () => {
    googleAcik.mockReturnValue(true)
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    const sira = (a: Element | null, b: Element | null) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    const h1 = container.querySelector('h1')
    const secici = container.querySelector('.auth-secici')
    const google = container.querySelector('[data-google]')
    const ayrac = container.querySelector('.auth-ayrac')
    const ilkAlan = container.querySelector('#kt-ad')
    expect(sira(h1, secici) && sira(secici, google) && sira(google, ayrac) && sira(ayrac, ilkAlan)).toBe(true)
    cleanup()
    const g = await girisCiz('tr')
    expect(sira(g.container.querySelector('h1'), g.container.querySelector('[data-google]'))).toBe(true)
    expect(sira(g.container.querySelector('.auth-ayrac'), g.container.querySelector('#gr-eposta'))).toBe(true)
  })

  it.each([
    ['tr', 'Google ile devam et', 'ya da e-posta ile', 'Henüz açık değil'],
    ['en', 'Continue with Google', 'or with email', 'Not available yet'],
  ] as const)(
    'STS-132 (%s): sağlayıcı KAPALIyken kayıtta düğme ve ayırıcı çizilir (seçici, düğme, ayırıcı, alanlar sırasıyla); basınca yalnız "Henüz açık değil" der, ağ/eylem yok, sahte başarı yok',
    async (lang, dugmeAdi, ayracMetni, ileti) => {
      const ag = vi.fn()
      vi.stubGlobal('fetch', ag)
      try {
        const { container } = render(await KayitSayfasi({ ...params(lang), searchParams: Promise.resolve({}) }))
        const dugme = screen.getByRole('button', { name: dugmeAdi }) as HTMLButtonElement
        expect(dugme.type).toBe('button')
        expect(dugme.closest('form')).toBeNull()
        expect(container.querySelector('.auth-ayrac')?.textContent).toBe(ayracMetni)
        const sira = (a: Element | null, b: Element | null) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
        expect(sira(container.querySelector('h1'), container.querySelector('.auth-secici')) && sira(container.querySelector('.auth-secici'), dugme)).toBe(true)
        expect(sira(dugme, container.querySelector('.auth-ayrac')) && sira(container.querySelector('.auth-ayrac'), container.querySelector('#kt-ad'))).toBe(true)
        expect(container.querySelector('[data-google-kapali-ileti]')).toBeNull()
        fireEvent.click(dugme)
        expect(screen.getByRole('status').textContent).toBe(ileti)
        expect(dugme.getAttribute('aria-describedby')).toBe(screen.getByRole('status').id)
        expect(container.querySelector('[role="alert"]')).toBeNull()
        expect(ag).not.toHaveBeenCalled()
        expect((await axe(container)).violations).toEqual([])
      } finally {
        vi.unstubAllGlobals()
      }
    },
  )

  it('STS-132: giriş sayfasında prototipte Google düğmesi yok; sağlayıcı kapalıyken çizilmez, kayıttaki kapalı düğme girişe sızmaz', async () => {
    const { container } = await girisCiz('tr')
    expect(container.querySelector('[data-google]')).toBeNull()
    expect(container.querySelector('.auth-ayrac')).toBeNull()
  })

  it('STS-132: sağlayıcı AÇIKken kayıtta gerçek düğme çizilir, kapalı düğme çizilmez', async () => {
    googleAcik.mockReturnValue(true)
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    expect(container.querySelector('[data-google]:not([data-google-kapali])')?.closest('form')).not.toBeNull()
    expect(container.querySelector('[data-google-kapali]')).toBeNull()
  })

  it('GS-10/12: şifre alanına yazınca da hata kalkar (giriş ve kayıt)', async () => {
    const eylem = async (): Promise<GirisDurumu> => ({ durum: 'hata', kod: 'giris' })
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={GIRIS_ADRESLERI} />)
    girisDoldur()
    await gonder(bicim(container.querySelector('form')))
    fireEvent.input(screen.getByLabelText('Şifre'), { target: { value: 'x' } })
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    cleanup()
    const kayit = async (): Promise<KayitDurumu> => ({ durum: 'hata', kod: 'sifre-kural', kurallar: ['rakam'] })
    const k = render(<KayitFormu m={authMetni('tr')} eylem={kayit} adresler={KAYIT_ADRESLERI} />)
    kayitDoldur()
    await gonder(bicim(k.container.querySelector('form')))
    fireEvent.input(screen.getByLabelText('Şifre (en az 8 karakter)'), { target: { value: 'x' } })
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('GS-1/52: kırıntı kabuk şeridinden (data-vh-konum, Konum), özel .auth-kirinti yok', async () => {
    const { container } = await girisCiz('tr')
    const konum = container.querySelector('nav[data-vh-konum]') as HTMLElement
    expect(konum.getAttribute('aria-label')).toBe('Konum')
    expect(konum.textContent).toMatch(/Anasayfa\s*›\s*Giriş$/)
    expect(konum.querySelector('a')?.getAttribute('href')).toBe('/tr')
    expect(container.querySelector('.auth-kirinti')).toBeNull()
    expect(dosyaOku('auth.css')).not.toContain('auth-kirinti')
  })

  it('GS-13/57: .auth-not muted renkte', () => {
    expect(dosyaOku('auth.css')).toMatch(/\.vh-auth \.auth-not \{[^}]*color: hsl\(var\(--text-muted\)\)/)
  })
})

/** Kabul 23 Aralık (STS-64): 1366 ve 375 ölçü iddiaları CSS'te sayı olarak durur (jsdom yerleşim ölçmez; canlı ölçüm ayrı iştir). */
describe('yerleşim ölçüleri: CSS (STS-64, kabul 3f1517bbb)', () => {
  const css = () => dosyaOku('auth.css')
  const kural = (secici: string) => css().match(new RegExp(`${secici.replace(/[.[\]()'=*+]/g, '\\$&')} \\{[^}]*\\}`))?.[0] ?? ''

  it('sayfa kabı gövdeden önce: 1100 gövde ortalı, üstte 28 boşluk; şerit gövdenin dışında (x40 / telefonda gövde x17), üst dolgu yok (şerit y157)', () => {
    const kok = kural('.vh-auth')
    expect(kok).not.toContain('max-width')
    // STS-132: masaüstü alt dolgu 48 + kabuğun 40'ı (prototipte alt bilgi içerik kabının 40 altında); telefon ≤860 aşağıdaki sorguda 24.
    expect(kok).toMatch(/padding-block: 0 calc\(var\(--bosluk-48\) \+ var\(--bosluk-40\)\)/)
    expect(kok).toMatch(/padding-inline: max\(var\(--space-page\), calc\(\(100% - var\(--icerik-max\)\) \/ 2\)\)/)
    const govde = kural('.vh-auth .auth-govde')
    expect(govde).toContain('max-width: 1100px')
    expect(govde).toMatch(/margin: var\(--bosluk-28\) auto 0/)
    expect(css()).toMatch(/@media \(max-width: 767px\) \{\s*\.vh-auth \{\s*padding-inline: var\(--bosluk-16\);/)
  })

  it('telefon: panel y+10 (üst dolgu 12+10), gövde şeride bitişik; sütunlar tek', () => {
    const tel = css().slice(css().indexOf('@media (max-width: 860px)'))
    expect(tel).toMatch(/\.vh-auth \{\s*padding-top: calc\(var\(--bosluk-12\) \+ var\(--bosluk-10\)\);/)
    expect(tel).toMatch(/\.vh-auth \.auth-govde \{\s*margin-top: 0;/)
    expect(tel).toMatch(/grid-template-columns: minmax\(0, 1fr\)/)
  })

  it('kabuk yüksekliği prototipteki gibi sabit 487 (+2 çerçeve = 489); hata kutusu gelince kart yeniden ortalanıp kaymaz (kart üstten sabit)', () => {
    const kok = kural('.vh-auth')
    expect(kok).toContain('--auth-cerceve-yuk: 487px;')
    expect(kok).toContain('--auth-kart-bos-yuk: 310px;')
    expect(kok).toContain('--auth-kart-ust: calc((var(--auth-cerceve-yuk) - var(--auth-kart-bos-yuk)) / 2);')
    expect(kural('.vh-auth .auth-marka')).toContain('min-height: var(--auth-cerceve-yuk)')
    expect(kural('.vh-auth .auth-alan')).toContain('min-height: var(--auth-cerceve-yuk)')
    expect(css()).toMatch(/@media \(min-width: 861px\) \{\s*\.vh-auth \.auth-cerceve \.auth-alan \{\s*align-items: flex-start;\s*padding-top: var\(--auth-kart-ust\);/)
  })

  it('kayıt: bölmeli seçici 193×36 (basma alanı 44 korunur), kart dolgusu 20 (alanlar 398), "Hesap aç" 48, kural listesi kapalıyken çizilmez', () => {
    const kok = kural('.vh-auth')
    expect(kok).toContain('--auth-secici-gen: 193px;')
    expect(kok).toContain('--auth-secici-yuk: 36px;')
    // STS-66: 193 her DÜĞMENİN ölçüsü (toplam 386 + 3×4 = 398; 375'te kart 344 → düğme 166). Kap 100%, dolgu ve aralık 4, düğme yüksekliği 36 (kap 44).
    const secici = kural('.vh-auth .auth-secici')
    expect(secici).toContain('grid-template-columns: repeat(2, minmax(0, var(--auth-secici-gen)))')
    expect(secici).toContain('width: 100%')
    expect(secici).toContain('gap: var(--bosluk-4)')
    expect(secici).toContain('padding: var(--bosluk-4)')
    expect(kural('.vh-auth .auth-secici-oge')).toContain('min-height: var(--auth-secici-yuk)')
    expect(kural('.vh-auth .auth-secici a.auth-secici-oge::after')).toContain('inset: -4px 0')
    expect(kural(".vh-auth [data-tek='1'] .auth-form")).toContain('padding: var(--bosluk-20);')
    expect(kural(".vh-auth [data-tek='1'] .auth-dugme-ana")).toContain('min-height: var(--bosluk-48)')
    expect(kural(".vh-auth .auth-kural[data-acik='0']")).toContain('display: none')
    expect(kural(".vh-auth .auth-alan-grup:focus-within + .auth-kural[data-acik='0']")).toContain('display: block')
  })

  it('kayıt başlığı 24 px / 800 (kutu 398×26) ve segmentin üstünde 12 px aşağıda; telefonda 18 px (kutu 20); giriş başlığı 16 kalır (STS-66)', () => {
    expect(kural(".vh-auth [data-tek='1'] .auth-baslik-hat")).toContain('padding-top: var(--bosluk-12)')
    const baslik = kural(".vh-auth [data-tek='1'] .auth-baslik")
    expect(baslik).toContain('flex: 1')
    expect(baslik).toContain('font-size: 24px')
    expect(baslik).toContain('font-weight: 800')
    expect(baslik).toContain('line-height: 26px')
    expect(kural('.vh-auth .auth-baslik')).toContain('font-size: 16px')
    const tel = css().slice(css().indexOf('@media (max-width: 860px)'))
    expect(tel).toMatch(/\.vh-auth \[data-tek='1'\] \.auth-baslik \{\s*font-size: 18px;\s*line-height: 20px;/)
  })

  it('kayıt 375: kart kabuğa tam (kap, çerçeve ve form dolgusu 0) ve alanlar 344, düğme 44; 1366 dolgusu 20 ve düğme 48 kalır (STS-66)', () => {
    const tel = css().slice(css().indexOf('@media (max-width: 860px)'))
    expect(tel).toMatch(/\.vh-auth \.auth-alan-tek \{\s*padding: 0;/)
    expect(tel).toMatch(/\.vh-auth \[data-tek='1'\] \.auth-kart \{\s*border: 0;\s*border-radius: 0;\s*background-color: transparent;/)
    expect(tel).toMatch(/\.vh-auth \[data-tek='1'\] \.auth-form \{\s*padding: 0;/)
    expect(tel).toMatch(/\.vh-auth \[data-tek='1'\] \.auth-dugme-ana \{\s*min-height: var\(--hedef-min, 44px\);/)
    const masaustu = css().slice(0, css().indexOf('@media (max-width: 767px)'))
    expect(masaustu).toMatch(/\[data-tek='1'\] \.auth-form \{\s*padding: var\(--bosluk-20\);/)
    expect(masaustu).toMatch(/\[data-tek='1'\] \.auth-dugme-ana \{\s*min-height: var\(--bosluk-48\)/)
  })

  it('auth kaynaklarında keyfi Tailwind değeri (w-[...]) yok; ölçüler CSS değişkeni ya da token', () => {
    for (const g of ['_bilesen/auth-parcalar.tsx', '_bilesen/giris-formlari.tsx', 'login/page.tsx', 'register/page.tsx', 'forgot-password/page.tsx']) {
      expect(yorumsuz(dosyaOku(g)), g).not.toMatch(/className="[^"]*\b[a-z-]+-\[[^\]]+\]/)
    }
  })
})

describe('INV-YENI-SITE-SOZLUK-3 yan kapısı: istemci dosyalar sözlük modülünü içe almaz', () => {
  it.each(['_bilesen/auth-parcalar.tsx', '_bilesen/auth-serit.tsx', '_bilesen/giris-formlari.tsx', '_bilesen/sifre-yenile-akisi.tsx', '_bilesen/auth-tipler.ts', '_bilesen/auth-dogrulama.ts'])(
    '%s auth-metin.ts, i18n ya da svg içe almaz',
    (g) => {
      expect(yorumsuz(dosyaOku(g))).not.toMatch(/auth-metin|@\/i18n|\.svg['"]/)
    },
  )
})

describe('istemci e-posta doğrulaması: uzunluk sınırı (güvenlik okuması, düzenli ifade kötü girdide yorulmaz)', () => {
  it('254 karakteri aşan e-posta biçim denetimine girmeden reddedilir; sınırdaki geçerli adres kabul edilir', () => {
    const uzunYerel = `${'a'.repeat(244)}@b.co`
    expect(uzunYerel.length).toBe(249)
    expect(epostaGecerliMi(uzunYerel)).toBe(true)
    expect(epostaGecerliMi(`${'a'.repeat(260)}@b.co`)).toBe(false)
    expect(epostaGecerliMi(`a@${'.'.repeat(100000)}@`)).toBe(false)
  })
})

describe('tarayıcı depolaması ve gizli veri', () => {
  const AUTH_DIZINI = path.dirname(fileURLToPath(import.meta.url))
  const kaynaklar = () =>
    readdirSync(AUTH_DIZINI, { recursive: true, encoding: 'utf8' })
      .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad))
      .map((ad) => [ad, readFileSync(path.join(AUTH_DIZINI, ad), 'utf8')] as const)

  it('hiçbir auth kaynağında localStorage, sessionStorage, console ya da belge çerezi yazımı yok', () => {
    const liste = kaynaklar()
    expect(liste.length).toBeGreaterThan(8)
    for (const [ad, kod] of liste) expect(kod, ad).not.toMatch(/localStorage|sessionStorage|console\.|document\.cookie/)
  })

  it('çalışma anında da depolamaya dokunulmaz: giriş gönderimi boyunca Storage çağrılmaz', async () => {
    const aralik = vi.spyOn(Storage.prototype, 'setItem')
    const oku = vi.spyOn(Storage.prototype, 'getItem')
    const { container } = await girisCiz('tr')
    girisDoldur()
    await gonder(bicim(container.querySelector('form')))
    expect(aralik).not.toHaveBeenCalled()
    expect(oku).not.toHaveBeenCalled()
    aralik.mockRestore()
    oku.mockRestore()
  })

  it('her sayfa force-dynamic ve noindex', async () => {
    const sayfalar = await Promise.all([import('./login/page'), import('./register/page'), import('./forgot-password/page'), import('./reset-password/page')])
    for (const s of sayfalar) {
      expect(s.dynamic).toBe('force-dynamic')
      expect(await s.generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })).toMatchObject({ robots: { index: false, follow: false } })
    }
  })

  it('geçersiz dil 404', async () => {
    await expect(GirisSayfasi({ ...params('de') })).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(SifreYenileSayfasi(params('de'))).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
