import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { HESAP_CEREZ_ADI, hesapIpucuUret } from '@/lib/yetki/hesap-cerezi'
import type { HesapOkumaSonucu } from '@/lib/yetki/hesap-okuma'
import { isaretAnahtari } from '@/lib/yetki/kurtarma-isareti'

/**
 * Hesap seçimi sayfası (ALT-471; şartname §3; prototip Giris.dc.html:31-32). Liste okuması ve çerez testten verilir; değerler SAHTEDİR.
 * Beklenen metinler sözlükten DEĞİL elle yazılmış değerlerdir (çeviri bozulursa test görür).
 */
class Yonlendirme extends Error {
  constructor(readonly hedef: string) {
    super(`NEXT_REDIRECT:${hedef}`)
  }
}
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (hedef: string) => {
    throw new Yonlendirme(hedef)
  },
}))
const durum = vi.hoisted(() => ({ okuma: { tur: 'hata' } as unknown, cerezler: new Map<string, string>() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (ad: string) => (durum.cerezler.has(ad) ? { name: ad, value: durum.cerezler.get(ad) } : undefined) }),
}))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: async () => ({}) }))
vi.mock('@/lib/yetki/hesap-okuma', () => ({ girisHesapListesi: async () => durum.okuma }))
vi.mock('./eylem', () => ({ hesapSec: vi.fn(async () => undefined) }))

import HesapSecRotasi from './page'

vi.setConfig({ testTimeout: 30_000 })

const HAM = 'test-hesap-ipucu-anahtari-yalniz-ci-icin-0123456789'
const KIMLIK = 'kimlik-ornek-1'
const PANEL = { tur: 'panel', cari: null, anahtar: 'panel' } as const
const KISISEL = { tur: 'kisisel', cari: null, anahtar: 'kisisel' } as const
const params = (lang: string) => ({ params: Promise.resolve({ lang }) })
const sayfa = async (lang = 'tr', sorgu: { next?: string; hata?: string } = {}) => render(await HesapSecRotasi({ ...params(lang), searchParams: Promise.resolve(sorgu) }))
const okuma = (o: HesapOkumaSonucu) => {
  durum.okuma = o
}
const iki: HesapOkumaSonucu = { tur: 'tamam', kimlikId: KIMLIK, eposta: 'kisi@example.test', hesaplar: [PANEL, KISISEL] }

beforeEach(() => {
  durum.cerezler.clear()
  vi.stubEnv('AUTH_ISARET_ANAHTARI', HAM)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('hesap seçimi sayfası', () => {
  it('geçersiz dil: 404', async () => {
    await expect(sayfa('de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('oturumsuz erişim girişe döner (iki dilde)', async () => {
    okuma({ tur: 'oturumsuz' })
    await expect(sayfa('tr')).rejects.toMatchObject({ hedef: '/tr/auth/login' })
    await expect(sayfa('en')).rejects.toMatchObject({ hedef: '/en/auth/login' })
  })

  it('çok hesap (TR): başlık, adım ipucu, iki satır; ilk satır seçili ("Devam"), öbürü "Seç"; kişisel satırın adı e-posta', async () => {
    okuma(iki)
    await sayfa('tr')
    expect(screen.getByRole('heading', { name: 'Hangi hesapla devam edeceksin?' })).toBeTruthy()
    expect(screen.getByText('Adım 3')).toBeTruthy()
    const satirlar = screen.getAllByRole('listitem').filter((l) => l.classList.contains('auth-hesap-secenek'))
    expect(satirlar).toHaveLength(2)
    const [panel, kisisel] = satirlar as [HTMLElement, HTMLElement]
    expect(panel.getAttribute('data-aktif')).toBe('1')
    expect(within(panel).getByText('VentHub')).toBeTruthy()
    expect(within(panel).getByText('Çalışan paneli')).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Devam' }).getAttribute('value')).toBe('panel')
    expect(kisisel.getAttribute('data-aktif')).toBe('0')
    expect(within(kisisel).getByText('kisi@example.test')).toBeTruthy()
    expect(within(kisisel).getByText('Kişisel hesap')).toBeTruthy()
    expect(within(kisisel).getByRole('button', { name: 'Seç' }).getAttribute('value')).toBe('kisisel')
  })

  it('çok hesap (EN): İngilizce metinler', async () => {
    okuma(iki)
    await sayfa('en')
    expect(screen.getByRole('heading', { name: 'Which account do you want to continue with?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Select' })).toBeTruthy()
  })

  it('geçerli ipucu çerezi seçili satırı belirler (kişisel); başka kullanıcıya ait ya da bozuk ipucu yok sayılır (ilk satır)', async () => {
    okuma(iki)
    const gecerli = hesapIpucuUret({ kimlikId: KIMLIK, tur: 'kisisel', cari: null, anahtar: isaretAnahtari(HAM), simdiMs: Date.now() })
    expect(gecerli).not.toBeNull()
    durum.cerezler.set(HESAP_CEREZ_ADI, gecerli ?? '')
    await sayfa('tr')
    expect(screen.getByRole('button', { name: 'Devam' }).getAttribute('value')).toBe('kisisel')
    cleanup()

    const baskasi = hesapIpucuUret({ kimlikId: 'baska-kimlik', tur: 'kisisel', cari: null, anahtar: isaretAnahtari(HAM), simdiMs: Date.now() })
    durum.cerezler.set(HESAP_CEREZ_ADI, baskasi ?? '')
    await sayfa('tr')
    expect(screen.getByRole('button', { name: 'Devam' }).getAttribute('value')).toBe('panel')
    cleanup()

    durum.cerezler.set(HESAP_CEREZ_ADI, 'elle.yazilmis.panel')
    await sayfa('tr')
    expect(screen.getByRole('button', { name: 'Devam' }).getAttribute('value')).toBe('panel')
  })

  it('elle düzenlenmiş çerez yetki genişletmez: kişisel kullanıcıda çerez `panel` dese bile listede panel satırı yoktur', async () => {
    // Kişisel kullanıcı, çok hesap listesine ulaşamaz (tek hesap doğrudan hedefe gider); panel satırı yalnız sunucu listesinden gelir.
    okuma({ tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [KISISEL] })
    durum.cerezler.set(HESAP_CEREZ_ADI, hesapIpucuUret({ kimlikId: KIMLIK, tur: 'panel', cari: null, anahtar: isaretAnahtari(HAM), simdiMs: Date.now() }) ?? '')
    await expect(sayfa('tr')).rejects.toMatchObject({ hedef: '/tr/hesap' })
  })

  it('tek hesap kaldıysa doğrudan hedefe gider (panel: /tr/panel, kişisel: /tr/hesap); `next` süzgeçten geçer', async () => {
    okuma({ tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [PANEL] })
    await expect(sayfa('tr')).rejects.toMatchObject({ hedef: '/tr/panel' })
    okuma({ tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [KISISEL] })
    await expect(sayfa('en')).rejects.toMatchObject({ hedef: '/en/account' })
    await expect(sayfa('tr', { next: 'https://kotu.example' })).rejects.toMatchObject({ hedef: '/tr/hesap' })
  })

  it('liste okunamıyor: ortak sunucu hatası, liste ve form ÇİZİLMEZ, Hesabım bağlantısı YOK', async () => {
    okuma({ tur: 'hata' })
    const { container } = await sayfa('tr')
    expect(screen.getByRole('alert').textContent).toBe('Bu işlem şu an açılamıyor. Lütfen biraz sonra yeniden deneyin.')
    expect(container.querySelector('form')).toBeNull()
    expect(container.querySelector('a[href^="/tr/hesap"], a[href^="/en/account"], a[href*="/panel"]')).toBeNull()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('reddedilen seçimle dönüş (?hata=): hata görünür ve liste yine seçilebilir', async () => {
    okuma(iki)
    await sayfa('tr', { hata: 'gecersiz' })
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })

  it('`next` yalnız güvenliyse gizli alanda taşınır; dış adres taşınmaz', async () => {
    okuma(iki)
    const { container } = await sayfa('tr', { next: 'https://kotu.example' })
    expect(container.querySelector('input[name="next"]')).toBeNull()
    cleanup()
    // Varsayılandan farklı güvenli `next` bugün yok (süzgeç yalnız Hesabım'ı izinli sayar): gizli alan hiç çizilmez.
    const { container: ikinci } = await sayfa('tr', { next: '/tr/hesap' })
    expect(ikinci.querySelector('input[name="next"]')).toBeNull()
  })

  it('adım sütunu: 3. adım (Hesap Seçimi) etkin; axe 0', async () => {
    okuma(iki)
    const { container } = await sayfa('tr')
    const li = Array.from(container.querySelectorAll('ol.auth-adimlar li'))
    expect(li.map((l) => l.getAttribute('aria-current'))).toEqual([null, null, 'step', null])
    expect(li[2]?.querySelector('.auth-adim-baslik')?.textContent).toBe('Hesap Seçimi')
    expect((await axe(container)).violations).toEqual([])
  })

  it('her düğme formun içinde `hesap` adıyla gönderir (JS gerekmez); form sunucu eylemine bağlı', async () => {
    okuma(iki)
    const { container } = await sayfa('tr')
    const form = container.querySelector('form')
    expect(form).not.toBeNull()
    for (const d of Array.from(container.querySelectorAll('button'))) {
      expect(d.getAttribute('type')).toBe('submit')
      expect(d.getAttribute('name')).toBe('hesap')
      expect(form?.contains(d)).toBe(true)
    }
  })
})
