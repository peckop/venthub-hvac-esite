import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { HesapAdresi } from '@/lib/hesap/adres'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import { hata, type HesapHataKodu } from '@/lib/hesap/ortak'
import { hesapMetniDilden } from './dilden-metin'
import { HesapSayfasi, type HesapSayfasiProps } from './hesap-sayfasi'

/**
 * Hesabım sayfa gövdesi (STS-27): üç durum. (1) oturum yok: tek mesaj ve giriş bağlantısı, form ve liste YOK; (2) her bölüm kendi
 * okuma sonucuyla çizilir (biri okunamasa öteki çalışır); (3) başarı: iki bölüm. Her bölümün hatası ayrı ve anlamlıdır, ham hata
 * görünmez. Beklenen DAVRANIŞ elle yazılmıştır; metin sözlükten (`T` aynı sözlüğü okur).
 */

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

// Yük altında axe'li testler 5 sn'yi aşabilir: sahte flaky olmasın.
vi.setConfig({ testTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const ADRES: HesapAdresi = {
  id: 'a-1',
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: null,
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: null,
  country: 'TR',
  is_default_shipping: true,
  is_default_billing: false,
}

const PROFIL: HesapFaturaProfili = {
  id: 'p-1',
  profile_type: 'individual',
  first_name: 'Ayşe',
  last_name: 'Kaya',
  company_name: null,
  tax_number: '11111111111',
  tax_office: null,
  city: 'İstanbul',
  district: 'Kadıköy',
  address_line: 'Gül Sk. 1',
  country: 'TR',
  is_default: true,
}

const eylem = vi.fn(async () => ({ tur: 'tamam' as const }))
const EYLEMLER = {
  adresEylemleri: { kaydet: eylem, sil: eylem, varsayilanYap: eylem },
  faturaEylemleri: { kaydet: eylem, sil: eylem, varsayilanYap: eylem },
}

function props(ek: Partial<HesapSayfasiProps> = {}): HesapSayfasiProps {
  return {
    metin,
    adresler: { tur: 'tamam', adresler: [ADRES] },
    profiller: { tur: 'tamam', profiller: [PROFIL] },
    girisHref: '/tr/auth/login',
    hesapHref: '/tr/hesap',
    ...EYLEMLER,
    ...ek,
  }
}

const hataSonucu = (kod: HesapHataKodu) => hata(kod)

afterEach(cleanup)

describe('HesapSayfasi · başarı', () => {
  it('tek main (atla bağlantısının hedefi), tek h1, iki bölüm', () => {
    render(<HesapSayfasi {...props()} />)
    const main = screen.getByRole('main')
    expect(main.id).toBe('icerik')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: T('hs.baslik-giris') })).toBeTruthy()
    expect(within(main).getByRole('region', { name: 'Adreslerim (1)' })).toBeTruthy()
    expect(within(main).getByRole('region', { name: T('hf.fatura-b') })).toBeTruthy()
  })

  it('veriler bölümlere aktarılır: adres ve profil görünür; giriş mesajı yok', () => {
    render(<HesapSayfasi {...props()} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Ev' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Ayşe Kaya' })).toBeTruthy()
    expect(screen.queryByText(T('hesap.hata.oturum_yok'))).toBeNull()
  })

  it('boş listeler hata değildir: iki boş durum metni ve iki ekleme düğmesi', () => {
    render(<HesapSayfasi {...props({ adresler: { tur: 'tamam', adresler: [] }, profiller: { tur: 'tamam', profiller: [] } })} />)
    expect(screen.getByText(T('hs.adr-bos'))).toBeTruthy()
    expect(screen.getByText(T('hesap.fatura.bos'))).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: T('hs.k-adr-ekle') })).toBeTruthy()
    expect(screen.getByRole('button', { name: T('hesap.fatura.ekle') })).toBeTruthy()
  })

  it('axe: ihlal yok', async () => {
    const { container } = render(<HesapSayfasi {...props()} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('HesapSayfasi · oturum yok', () => {
  it.each([
    ['adres okuması oturum_yok', { adresler: hataSonucu('oturum_yok') }],
    ['fatura okuması oturum_yok', { profiller: hataSonucu('oturum_yok') }],
    ['ikisi de oturum_yok', { adresler: hataSonucu('oturum_yok'), profiller: hataSonucu('oturum_yok') }],
  ])('%s: tek mesaj ve giriş bağlantısı; bölüm, form ve liste YOK', (_ad, ek) => {
    render(<HesapSayfasi {...props(ek)} />)
    expect(screen.getByRole('heading', { level: 1, name: T('hs.baslik-giris') })).toBeTruthy()
    expect(screen.getByText(T('hesap.hata.oturum_yok'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('hs.giris') }).getAttribute('href')).toBe('/tr/auth/login')
    expect(screen.queryAllByRole('region')).toHaveLength(0)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(document.body.textContent).not.toContain('Gül Sk. 1')
  })

  it('giriş adresi rota tablosunda yoksa bağlantı çizilmez, mesaj yine görünür', () => {
    render(<HesapSayfasi {...props({ adresler: hataSonucu('oturum_yok'), girisHref: null })} />)
    expect(screen.getByText(T('hesap.hata.oturum_yok'))).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('axe: oturum yok durumunda ihlal yok', async () => {
    const { container } = render(<HesapSayfasi {...props({ adresler: hataSonucu('oturum_yok') })} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('HesapSayfasi · bölüm hataları bağımsızdır', () => {
  it('yalnız adres okunamadı: adres bölümünde uyarı ve tekrar dene; fatura bölümü normal çalışır', () => {
    render(<HesapSayfasi {...props({ adresler: hataSonucu('ag_hatasi') })} />)
    const adres = screen.getByRole('region', { name: 'Adreslerim (0)' })
    expect(within(adres).getByRole('alert').textContent).toBe(T('hesap.hata.ag'))
    expect(within(adres).getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap')
    const fatura = screen.getByRole('region', { name: T('hf.fatura-b') })
    expect(within(fatura).queryByRole('alert')).toBeNull()
    expect(within(fatura).getByRole('heading', { level: 3, name: 'Ayşe Kaya' })).toBeTruthy()
  })

  it('yalnız fatura okunamadı (yetki yok): fatura bölümünde uyarı; adres listesi görünür', () => {
    render(<HesapSayfasi {...props({ profiller: hataSonucu('yetki_yok') })} />)
    const fatura = screen.getByRole('region', { name: T('hf.fatura-b') })
    expect(within(fatura).getByRole('alert').textContent).toBe(T('hesap.hata.yetki_yok'))
    expect(screen.getByRole('heading', { level: 3, name: 'Ev' })).toBeTruthy()
  })

  it('ikisi de okunamadı (veri hatası): iki ayrı uyarı, ikisi de sözlük metni', () => {
    render(<HesapSayfasi {...props({ adresler: hataSonucu('veri_hatasi'), profiller: hataSonucu('veri_hatasi') })} />)
    const uyarilar = screen.getAllByRole('alert')
    expect(uyarilar).toHaveLength(2)
    for (const uyari of uyarilar) expect(uyari.textContent).toBe(T('hesap.hata.genel'))
  })

  it('"tekrar dene" adresi yoksa bağlantı çizilmez, uyarı yine görünür', () => {
    render(<HesapSayfasi {...props({ adresler: hataSonucu('ag_hatasi'), hesapHref: null })} />)
    expect(screen.getByRole('alert').textContent).toBe(T('hesap.hata.ag'))
    expect(screen.queryByRole('link', { name: T('ck.r-tekrar') })).toBeNull()
  })

  it('axe: bölüm hatalarında ihlal yok', async () => {
    const { container } = render(<HesapSayfasi {...props({ adresler: hataSonucu('ag_hatasi'), profiller: hataSonucu('veri_hatasi') })} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
