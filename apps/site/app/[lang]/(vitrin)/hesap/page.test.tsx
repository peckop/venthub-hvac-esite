import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { hesapMetniDilden } from '@/components/hesap/dilden-metin'
import { agYaniti, basari, dbHatasi, sahteVeritabani } from '@/lib/hesap/test-destek'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import HesapRotasi, { dynamic, generateMetadata } from './page'

/**
 * Hesabım rotası (STS-27): `/[lang]/hesap`. Sayfa sunucuda oturumu çerezden okur, iki servisi çağırır, sonucu gövdeye verir.
 * Rota grubu (vitrin): müşteri sayfasıdır (panel kapısı rol ister, `user` rolü panelsizdir). Oturum yoksa 404 DEĞİL, giriş
 * yönlendirmeli mesaj çizilir. Sayfa her istekte çizilir (oturumlu, kişisel veri: statik önbelleğe girmez, noindex).
 * Servisler sahte istemciyle gerçek çalışır; beklenen DAVRANIŞ elle yazılmıştır.
 */

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: vi.fn() }))

// Yük altında axe'li testler 5 sn'yi aşabilir: sahte flaky olmasın.
vi.setConfig({ testTimeout: 30_000 })

const istemciFabrikasi = vi.mocked(supabaseSunucuIstemcisi)
const T = (anahtar: string, dil: 'tr' | 'en' = 'tr'): string => hesapMetniDilden(dil)[anahtar] ?? `⟦${anahtar}⟧`

const ADRES_SATIRI = {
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
const PROFIL_SATIRI = {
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

/** Tabloya göre yanıt: iki servis aynı anda çalıştığından çağrı sırasına değil tabloya bakılır. */
const tabloYaniti = (adresler: unknown, profiller: unknown) => (kayit: { tablo: string }) =>
  basari(kayit.tablo === 'user_addresses' ? adresler : profiller)

async function ciz(lang: string, sekme?: string | string[]) {
  const sayfa = await HesapRotasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sekme === undefined ? {} : { sekme }) })
  return render(sayfa)
}

beforeEach(() => {
  istemciFabrikasi.mockReset()
})
afterEach(cleanup)

describe('hesap rotası · başarı', () => {
  it('sekme yok: Genel bakış; kimlik oturum e-postasından, adres sayısı sunucuda okunan listeden', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
    expect(document.querySelector('[data-hesap-kimlik]')?.textContent).toContain('ayse@example.com')
    expect(screen.getByRole('navigation', { name: T('hs.menu') }).querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('?sekme=genel')
    expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=adresler"]')?.textContent).toContain('1')
  })

  it.each([
    ['bilinmeyen değer', 'bayi'],
    ['prototip anahtarı', 'constructor'],
    ['yol kaçırma', '../panel'],
    ['boş', ''],
  ])('%s: Genel bakış (onaylı karar B2)', async (_ad, sekme) => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
    await ciz('tr', sekme)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
  })

  it('sekme iki kez yazılırsa (dizi) ilk değer kullanılır', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: tabloYaniti([], []) }).istemci)
    await ciz('tr', ['adresler', 'bilgiler'])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Adreslerim')
  })

  it('adres ve fatura profili sunucuda okunur ve çizilir (TR): adresler ve bilgiler sekmeleri', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { unmount } = await ciz('tr', 'adresler')
    expect(screen.getByRole('heading', { level: 3, name: 'Ev' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Adreslerim (1)' })).toBeTruthy()
    unmount()
    await ciz('tr', 'bilgiler')
    expect(screen.getByRole('heading', { level: 3, name: 'Ayşe Kaya' })).toBeTruthy()
  })

  it('EN: metin İngilizce sözlükten gelir', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { unmount } = await ciz('en', 'adresler')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('My addresses')
    expect(screen.getByText(T('hs.adr-bos', 'en'))).toBeTruthy()
    unmount()
    await ciz('en', 'bilgiler')
    expect(screen.getByText(T('hesap.fatura.bos', 'en'))).toBeTruthy()
    expect(T('hs.adr-bos', 'en')).not.toBe(T('hs.adr-bos', 'tr'))
  })

  it('servisler açık kolon listesiyle okur: select(*) yok (sahte istemci yıldızda fırlatır)', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([], []) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr')
    expect(db.cagrilar.map((k) => k.tablo).sort()).toEqual(['user_addresses', 'user_invoice_profiles'])
    for (const kayit of db.cagrilar) expect(kayit.suzgecler).toContainEqual({ tur: 'eq', kolon: 'user_id', deger: 'u-1' })
  })

  it('axe: ihlal yok', async () => {
    const db = sahteVeritabani({ yanit: tabloYaniti([ADRES_SATIRI], [PROFIL_SATIRI]) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { container } = await ciz('tr')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('hesap rotası · oturum yok', () => {
  it('404 değil: mesaj ve rota tablosundan giriş bağlantısı; kişisel veri bölümü yok', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('tr')
    expect(screen.getByText(T('hesap.hata.oturum_yok'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('hs.giris') }).getAttribute('href')).toBe('/tr/auth/login')
    expect(screen.queryAllByRole('region')).toHaveLength(0)
    expect(db.cagrilar).toEqual([])
  })

  it('EN: giriş bağlantısı EN adresiyle', async () => {
    const db = sahteVeritabani({ kullanici: null })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    await ciz('en')
    expect(screen.getByRole('link', { name: T('hs.giris', 'en') }).getAttribute('href')).toBe('/en/auth/login')
  })

  it('axe: oturum yok durumunda ihlal yok', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ kullanici: null }).istemci)
    const { container } = await ciz('tr')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('hesap rotası · hata yolları (ağ yok, yetki yok, veri yok)', () => {
  it('ağ koptu: adres ve bilgiler sekmelerinde ağ metni ve tekrar dene bağlantısı; ham hata yok', async () => {
    const db = sahteVeritabani({ yanit: () => agYaniti() })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    for (const sekme of ['adresler', 'bilgiler']) {
      const { unmount } = await ciz('tr', sekme)
      const uyarilar = screen.getAllByRole('alert')
      expect(uyarilar).toHaveLength(1)
      expect(uyarilar[0]?.textContent).toBe(T('hesap.hata.ag'))
      expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap')
      expect(document.body.textContent).not.toContain('ECONNREFUSED')
      unmount()
    }
  })

  it('oturum sunucusuna ulaşılamadı: giriş mesajı DEĞİL ağ metni ("tekrar giriş yap" denmez)', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ oturumFirlat: true }).istemci)
    await ciz('tr', 'adresler')
    expect(screen.queryByText(T('hesap.hata.oturum_yok'))).toBeNull()
    expect(screen.getAllByRole('alert')[0]?.textContent).toBe(T('hesap.hata.ag'))
  })

  it('RLS reddi: yetki metni; yalnız adres tablosu reddedilirse fatura bölümü yine çalışır', async () => {
    const db = sahteVeritabani({ yanit: (k) => (k.tablo === 'user_addresses' ? dbHatasi('42501', 403) : basari([PROFIL_SATIRI])) })
    istemciFabrikasi.mockResolvedValue(db.istemci)
    const { unmount } = await ciz('tr', 'adresler')
    const adres = screen.getByRole('region', { name: 'Adreslerim (0)' })
    expect(within(adres).getByRole('alert').textContent).toBe(T('hesap.hata.yetki_yok'))
    unmount()
    await ciz('tr', 'bilgiler')
    expect(screen.getByRole('heading', { level: 3, name: 'Ayşe Kaya' })).toBeTruthy()
  })

  it('veri hatası: genel metin; PostgREST mesajı görünmez', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: () => dbHatasi('XX000', 500) }).istemci)
    await ciz('tr', 'adresler')
    for (const uyari of screen.getAllByRole('alert')) expect(uyari.textContent).toBe(T('hesap.hata.genel'))
    expect(document.body.textContent).not.toContain('XX000')
  })

  it('Genel bakışta okuma hatası uyarı çıkarmaz: sayı yerine tire (bölüm sekmesi tekrar dene sunar)', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani({ yanit: () => agYaniti() }).istemci)
    await ciz('tr')
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
    expect(document.querySelector('[data-hesap-ozet] a[href="?sekme=adresler"]')?.textContent).toContain('–')
  })
})

describe('hesap rotası · dil, meta ve çizim kipi', () => {
  it('geçersiz dil 404 verir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteVeritabani().istemci)
    await expect(HesapRotasi({ params: Promise.resolve({ lang: 'de' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('başlık sözlükten, kişisel sayfa dizine girmez (noindex, nofollow); geçersiz dilde boş meta', async () => {
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })).toEqual({
      title: T('hs.baslik-giris', 'tr'),
      robots: { index: false, follow: false },
    })
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'en' }) })).toMatchObject({ title: 'My account' })
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'de' }) })).toEqual({})
  })

  it('her istekte çizilir: oturumlu kişisel sayfa statik önbelleğe girmez', () => {
    expect(dynamic).toBe('force-dynamic')
  })
})
