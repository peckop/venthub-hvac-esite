import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'
import { AUTH_ALANLARI, type GirisDurumu, type KayitDurumu, type SifremiUnuttumDurumu, type SifreYenileDurumu } from '@/lib/yetki/auth-sozlesmesi'
import { authMetni } from './_bilesen/auth-metin'
import { GirisFormu } from './_bilesen/giris-formlari'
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

  it('v1 kapsamı: bayi başvurusu, kod kutusu, hesap seçimi, önizleme kodu ve "hesap türü otomatik" ipucu çizilmez', async () => {
    const { container } = await girisCiz('tr')
    expect(container.textContent).not.toMatch(/Bayi başvurusu|6 haneli|Hesap türü otomatik|Önizleme kodu|Hangi hesapla/i)
    expect(container.querySelectorAll('input[autocomplete="one-time-code"]')).toHaveLength(0)
    expect(container.querySelectorAll('ol li')).toHaveLength(1)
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
    await gonder(bicim(container.querySelector('form')))
    const uyari = screen.getByRole('alert')
    expect(uyari.textContent).toBe(lang === 'tr' ? 'Bu işlem şu an açılamıyor. Lütfen biraz sonra yeniden deneyin.' : 'This is not available right now. Please try again shortly.')
    expect((await axe(container)).violations).toEqual([])
  })

  it('giriş hatasında TEK ortak ileti: hesap yok, yanlış şifre ve kapalı hesap aynı metni gösterir (SAPMA 2)', async () => {
    const eylem = async (): Promise<GirisDurumu> => ({ durum: 'hata', kod: 'giris' })
    const { container } = render(
      <GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={{ uye: null, unuttum: null }} />,
    )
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
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={{ uye: null, unuttum: null }} />)
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe(metin)
    expect(screen.getByRole('alert').textContent).not.toMatch(/\d/)
  })

  it('alan değişince görünen hata kalkar; e-posta hata sonrası korunur', async () => {
    const eylem = async (): Promise<GirisDurumu> => ({ durum: 'hata', kod: 'giris' })
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={{ uye: null, unuttum: null }} />)
    const e = screen.getByLabelText('E-posta') as HTMLInputElement
    fireEvent.change(e, { target: { value: 'a@b.co' } })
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
    const sifre = screen.getByLabelText(s['gr.sifre']) as HTMLInputElement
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

  it('KVKK onay kutusu ve aydınlatma bağlantısı çizilmez; takip ve bayi kipleri yok', async () => {
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(container.querySelector('a[href*="kvkk"]')).toBeNull()
    expect(container.textContent).not.toMatch(/takip|Bayi başvurusu|KVKK|aydınlatma/i)
  })

  it('yer tutucu eylem: "şu an açılamıyor" ve sahte başarı ("doğrulama e-postası gönderildi") yok', async () => {
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toContain('şu an açılamıyor')
    expect(container.textContent).not.toContain('Doğrulama e-postası gönderildi')
  })

  it('sunucu kural ihlali: eksik kurallar yazıyla işaretlenir, ileti role=alert', async () => {
    const { KayitFormu } = await import('./_bilesen/giris-formlari')
    const eylem = async (): Promise<KayitDurumu> => ({ durum: 'hata', kod: 'sifre-kural', kurallar: ['buyuk', 'sembol'] })
    const { container } = render(<KayitFormu m={authMetni('tr')} eylem={eylem} adresler={{ giris: null }} />)
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('alert').textContent).toBe('Şifre kurala uymuyor. Eksik olanları tamamlayın.')
    const eksik = Array.from(container.querySelectorAll('li[data-kural="eksik"]')).map((l) => l.textContent)
    expect(eksik).toEqual(['En az bir büyük harf (eksik)', 'En az bir sembol (eksik)'])
    expect((await axe(container)).violations).toEqual([])
  })

  it('gönderildi: sabit ileti role=status, e-posta yazılmaz, form kalkar', async () => {
    const { KayitFormu } = await import('./_bilesen/giris-formlari')
    const eylem = async (): Promise<KayitDurumu> => ({ durum: 'gonderildi' })
    const { container } = render(<KayitFormu m={authMetni('tr')} eylem={eylem} adresler={{ giris: '/tr/auth/login' }} />)
    fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: 'gizli@ornek.com' } })
    await gonder(bicim(container.querySelector('form')))
    expect(screen.getByRole('status').textContent).toContain('Doğrulama e-postası gönderildi')
    expect(container.textContent).not.toContain('gizli@ornek.com')
    expect(container.querySelector('form')).toBeNull()
  })

  it('Google düğmesi koşullu (kayıtta da aynı)', async () => {
    render(await KayitSayfasi({ ...params('en'), searchParams: Promise.resolve({}) }))
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull()
    cleanup()
    googleAcik.mockReturnValue(true)
    render(await KayitSayfasi({ ...params('en'), searchParams: Promise.resolve({}) }))
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy()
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

  it('yer tutucu eylem "şu an açılamıyor" der; gönderildi hâlinde ileti hep aynıdır ve e-posta ekranda YOK (GS-13 düzeltmesi)', async () => {
    const { container } = render(await ForgotSayfasi(params('tr')))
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
    expect(sozluk('tr')['sy.yeni']).toBe('Yeni sayfa')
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

  it('kayıt eylemi gerçek uca bağlıysa formda onay kutusu (name=onay) ve KVKK bağlantısı olmalı; yer tutucuyken çizilmez', async () => {
    expect(AUTH_ALANLARI.onay).toBe('onay')
    const gercek = gercekUcMu(dosyaOku('_eylem-baglama.ts'))
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    const kutu = container.querySelector(`input[type="checkbox"][name="${AUTH_ALANLARI.onay}"]`)
    const kvkk = container.querySelector('a[href*="kvkk"]')
    if (gercek) {
      expect(kutu, 'kayıt gerçek uca bağlandı ama KVKK onay kutusu yok').not.toBeNull()
      expect(kvkk, 'kayıt gerçek uca bağlandı ama aydınlatma bağlantısı yok').not.toBeNull()
    } else {
      expect(kutu).toBeNull()
      expect(kvkk).toBeNull()
    }
  })
})

describe('şartname düzeltmeleri (OPS okuması)', () => {
  it('GS-41: kayıt kartında "Giriş yap · Kayıt ol" seçici: seçili kayıt (aria-current), "Giriş yap" giriş adresine bağlantı; hs.kayit-ac yok', async () => {
    const { container } = render(await KayitSayfasi({ ...params('tr'), searchParams: Promise.resolve({}) }))
    const secici = container.querySelector('nav.auth-secici') as HTMLElement
    expect(secici.querySelector('a')?.getAttribute('href')).toBe('/tr/auth/login')
    expect(secici.querySelector('a')?.textContent).toBe('Giriş yap')
    expect(secici.querySelector('[aria-current="page"]')?.textContent).toBe('Kayıt ol')
    expect(container.textContent).not.toContain('Hesap isteğe bağlıdır')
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

  it('GS-10/12: şifre alanına yazınca da hata kalkar (giriş ve kayıt)', async () => {
    const eylem = async (): Promise<GirisDurumu> => ({ durum: 'hata', kod: 'giris' })
    const { container } = render(<GirisFormu m={authMetni('tr')} eylem={eylem} next={null} baglantiHatasi={false} adresler={{ uye: null, unuttum: null }} />)
    await gonder(bicim(container.querySelector('form')))
    fireEvent.input(screen.getByLabelText('Şifre'), { target: { value: 'x' } })
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    cleanup()
    const { KayitFormu } = await import('./_bilesen/giris-formlari')
    const kayit = async (): Promise<KayitDurumu> => ({ durum: 'hata', kod: 'sifre-kural', kurallar: ['rakam'] })
    const k = render(<KayitFormu m={authMetni('tr')} eylem={kayit} adresler={{ giris: null }} />)
    await gonder(bicim(k.container.querySelector('form')))
    fireEvent.input(screen.getByLabelText('Şifre'), { target: { value: 'x' } })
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

  it('GS-13/57 ve GS-2: .auth-not muted renkte; .vh-auth yatay dolgusu 0, en çok 1100', () => {
    const css = dosyaOku('auth.css')
    expect(css).toMatch(/\.vh-auth \.auth-not \{[^}]*color: hsl\(var\(--text-muted\)\)/)
    const kok = css.match(/\.vh-auth \{[^}]*\}/)?.[0] ?? ''
    expect(kok).toContain('max-width: 1100px')
    expect(kok).toMatch(/padding: var\(--bosluk-8\) 0 var\(--bosluk-48\)/)
  })
})

describe('INV-YENI-SITE-SOZLUK-3 yan kapısı: istemci dosyalar sözlük modülünü içe almaz', () => {
  it.each(['_bilesen/auth-parcalar.tsx', '_bilesen/auth-serit.tsx', '_bilesen/giris-formlari.tsx', '_bilesen/sifre-yenile-akisi.tsx', '_bilesen/auth-tipler.ts'])(
    '%s auth-metin.ts, i18n ya da svg içe almaz',
    (g) => {
      expect(yorumsuz(dosyaOku(g))).not.toMatch(/auth-metin|@\/i18n|\.svg['"]/)
    },
  )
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
    fireEvent.change(screen.getByLabelText('Şifre'), { target: { value: 'Gizli-1234' } })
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
