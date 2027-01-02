import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import type { HesapAdresi } from '@/lib/hesap/adres'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import { hata, type HesapHataKodu } from '@/lib/hesap/ortak'

import { hesapMetniDilden } from './dilden-metin'
import { HesapSayfasi, type HesapSayfasiProps } from './hesap-sayfasi'
import { HESAP_SEKMELERI, type HesapSekmesi } from './sekmeler'

/**
 * Hesabım sayfa gövdesi (STS-27, TSR-199 HT-1..8): yedi sekmeli kabuk. (1) oturum yok: tek mesaj ve giriş bağlantısı, menü, form ve liste
 * YOK; (2) her bölüm kendi okuma sonucuyla çizilir (biri okunamasa öteki çalışır); (3) başarı: kimlik kartı, yedi sekme, seçili sekmenin
 * gövdesi, h1 sekmeye göre. Beklenen DAVRANIŞ şartnameden elle yazılmıştır; metin sözlükten (`T` aynı sözlüğü okur).
 */

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

// Yük altında axe'li testler 5 sn'yi aşabilir: sahte flaky olmasın.
vi.setConfig({ testTimeout: 30_000 })
configure({ asyncUtilTimeout: 30_000 })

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
  adresEylemleri: { kaydet: eylem, sil: eylem },
  faturaEylemleri: { kaydet: eylem, sil: eylem, varsayilanYap: eylem },
  izinEylemleri: { ver: eylem, geriAl: eylem },
}

function props(ek: Partial<HesapSayfasiProps> = {}): HesapSayfasiProps {
  return {
    metin,
    sekme: 'genel',
    kullanici: { ad: null, eposta: 'ayse@example.com' },
    adresler: { tur: 'tamam', adresler: [ADRES] },
    profiller: { tur: 'tamam', profiller: [PROFIL] },
    iadeler: { tur: 'tamam', iadeler: [] },
    siparisler: { tur: 'tamam', siparisler: [], toplam: 0 },
    talepler: { tur: 'tamam', talepler: [], toplam: 0 },
    girisHref: '/tr/auth/login',
    hesapHref: '/tr/hesap',
    cikisHref: null,
    anasayfaHref: '/tr',
    dil: 'tr',
    urunlerHref: '/tr/urunler',
    teklifIsteHref: '/tr/teklif-iste',
    destekHref: '/tr/destek',
    ...EYLEMLER,
    ...ek,
  }
}

const hataSonucu = (kod: HesapHataKodu) => hata(kod)

afterEach(cleanup)

describe('HesapSayfasi · kabuk', () => {
  it('tek main (atla bağlantısının hedefi), tek h1, kırıntı Anasayfa › Hesabım', () => {
    render(<HesapSayfasi {...props()} />)
    const main = screen.getByRole('main')
    expect(main.id).toBe('icerik')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const kirinti = within(main).getByRole('navigation', { name: T('pn.konum') })
    expect(within(kirinti).getByRole('link', { name: T('tx.e_anasayfa') }).getAttribute('href')).toBe('/tr')
    expect(within(kirinti).getByText(T('hs.baslik-giris'))).toBeTruthy()
  })

  it('yedi sekme şartnamedeki sırada; seçili olan aria-current=page, ötekiler değil', () => {
    render(<HesapSayfasi {...props({ sekme: 'adresler' })} />)
    const menu = screen.getByRole('navigation', { name: T('hs.menu') })
    const baglantilar = within(menu).getAllByRole('link').filter((a) => (a.getAttribute('href') ?? '').startsWith('?sekme='))
    expect(baglantilar.map((a) => a.getAttribute('href'))).toEqual(HESAP_SEKMELERI.map((kod) => `?sekme=${kod}`))
    expect(baglantilar.map((a) => a.getAttribute('aria-current'))).toEqual(HESAP_SEKMELERI.map((kod) => (kod === 'adresler' ? 'page' : null)))
  })

  it('menü yazıları: sayı yer tutucusu etikette kalmaz, sayı ayrı rozettir; sıfır da yazılır', () => {
    render(<HesapSayfasi {...props()} />)
    const menu = screen.getByRole('navigation', { name: T('hs.menu') })
    expect(menu.textContent).not.toContain('{n}')
    const siparis = within(menu).getByRole('link', { name: /Siparişlerim/ })
    expect(siparis.textContent).toBe('Siparişlerim0')
    expect(within(menu).getByRole('link', { name: /Gönderdiğim talepler/ }).textContent).toBe('Gönderdiğim talepler0')
    expect(within(menu).getByRole('link', { name: /İade ve servis/ }).textContent).toBe('İade ve servis0')
    expect(within(menu).getByRole('link', { name: /Adreslerim/ }).textContent).toBe('Adreslerim1')
    expect(within(menu).getByRole('link', { name: /Genel bakış/ }).textContent).toBe('Genel bakış')
    expect(within(menu).getByRole('link', { name: /Bilgilerim/ }).textContent).toBe('Bilgilerim')
  })

  it('kimlik kartı: ad varsa rozet baş harfleri (görünmez etiket), ad ve e-posta', () => {
    render(<HesapSayfasi {...props({ kullanici: { ad: 'Ayşe Kaya', eposta: 'ayse@example.com' } })} />)
    const aside = document.querySelector('[data-hesap-kimlik]') as HTMLElement
    expect(within(aside).getByText('AK').getAttribute('aria-hidden')).toBe('true')
    expect(within(aside).getByText('Ayşe Kaya')).toBeTruthy()
    expect(within(aside).getByText('ayse@example.com')).toBeTruthy()
  })

  it('HT-2 (tek baş harf kuralı, STS-143): üç kelimede ilk ve SON kelimenin harfi, tek kelimede ilk iki harf', () => {
    const rozet = (ad: string): string => {
      const { unmount } = render(<HesapSayfasi {...props({ kullanici: { ad, eposta: 'ayse@example.com' } })} />)
      const aside = document.querySelector('[data-hesap-kimlik]') as HTMLElement
      const harf = aside.querySelector('[aria-hidden="true"]')?.textContent ?? ''
      unmount()
      return harf
    }
    expect(rozet('Ayşe Nur Kaya')).toBe('AK')
    expect(rozet('Ayşe')).toBe('AY')
  })

  it('HT-2 (prototip ad0): ad yoksa kimlik kartında ad yerine e-postanın yerel kısmı, altında e-posta; rozet aria-hidden ve tek harf', () => {
    render(<HesapSayfasi {...props()} />)
    const aside = document.querySelector('[data-hesap-kimlik]') as HTMLElement
    expect(within(aside).getByText('ayse@example.com')).toBeTruthy()
    expect(aside.querySelector('[data-hesap-ad]')?.textContent).toBe('ayse')
    const harf = aside.querySelector('[data-hesap-harf]') as HTMLElement
    expect(harf.getAttribute('aria-hidden')).toBe('true')
    expect(harf.textContent?.toLowerCase()).toBe('a')
  })

  it('HT-2: ad da e-posta da yoksa rozet ve satır çizilmez', () => {
    render(<HesapSayfasi {...props({ kullanici: { ad: null, eposta: null } })} />)
    const aside = document.querySelector('[data-hesap-kimlik]') as HTMLElement
    expect(aside.querySelector('[aria-hidden="true"]')).toBeNull()
  })

  it('HT-4: çıkış adresi yokken düğme ÇİZİLİR ve tıklanınca dürüst ileti verir; sayfa değişmez, bağlantı yok', () => {
    render(<HesapSayfasi {...props()} />)
    const dugme = screen.getByRole('button', { name: T('hs.cikis') })
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(dugme)
    expect(screen.getByRole('status').textContent).toBe(T('hesap.cikis.kullanilamaz'))
    expect(screen.queryByRole('link', { name: T('hs.cikis') })).toBeNull()
  })

  it('STS-58 (prototip Hesap.dc aside): "Çıkış yap" aynı menü kartının içinde, nav dışında ayrı çizgili blokta; navdan hemen sonra gelir', () => {
    render(<HesapSayfasi {...props()} />)
    const dugme = screen.getByRole('button', { name: T('hs.cikis') })
    const nav = screen.getByRole('navigation', { name: T('hs.menu') })
    expect(nav.contains(dugme)).toBe(false)
    const menu = document.querySelector('[data-hesap-menu]') as HTMLElement
    expect(menu.contains(dugme)).toBe(true)
    const cikisBlogu = dugme.closest('[data-hesap-cikis]') as HTMLElement
    expect(cikisBlogu).toBeTruthy()
    expect(nav.nextElementSibling).toBe(cikisBlogu)
  })

  it('HT-4: çıkış adresi verilince oturum kapatma POST formudur (GET bağlantısı değil)', () => {
    render(<HesapSayfasi {...props({ cikisHref: '/auth/signout' })} />)
    const dugme = screen.getByRole('button', { name: T('hs.cikis') })
    const form = dugme.closest('form') as HTMLFormElement
    expect(form.getAttribute('method')?.toLowerCase()).toBe('post')
    expect(form.getAttribute('action')).toBe('/auth/signout')
    expect(dugme.getAttribute('type')).toBe('submit')
  })

  it('Yönetim paneli (STS-142): adres verilince Bilgilerim\'in hemen altında, aynı sekmede açılan düz bağlantıdır (target yok)', () => {
    render(<HesapSayfasi {...props({ yonetimHref: '/tr/panel' })} />)
    const menu = screen.getByRole('navigation', { name: T('hs.menu') })
    const yonetim = within(menu).getByRole('link', { name: T('hs.yonetim-paneli') })
    expect(T('hs.yonetim-paneli')).toBe('Yönetim paneli')
    expect(yonetim.getAttribute('href')).toBe('/tr/panel')
    expect(yonetim.hasAttribute('target')).toBe(false)
    expect(yonetim.hasAttribute('rel')).toBe(false)
    const baglantilar = within(menu).getAllByRole('link')
    const bilgilerim = within(menu).getByRole('link', { name: new RegExp(T('hs.bilgilerim')) })
    expect(baglantilar[baglantilar.indexOf(bilgilerim) + 1]).toBe(yonetim)
    expect(baglantilar[baglantilar.length - 1]).toBe(yonetim)
    expect(yonetim.hasAttribute('aria-current')).toBe(false)
  })

  it('Yönetim paneli (STS-142): adres yoksa ya da null ise satır DOM\'da hiç yoktur (müşteri)', () => {
    for (const ek of [{}, { yonetimHref: null }] as const) {
      const { unmount, container } = render(<HesapSayfasi {...props(ek)} />)
      expect(screen.queryByText(T('hs.yonetim-paneli'))).toBeNull()
      expect(container.querySelector('[data-hesap-yonetim]')).toBeNull()
      expect(container.innerHTML).not.toContain('/panel')
      unmount()
    }
  })

  it('Yönetim paneli (STS-142): EN etiketi "Admin panel"', () => {
    const en = hesapMetniDilden('en')
    render(<HesapSayfasi {...props({ metin: en, dil: 'en', yonetimHref: '/en/panel' })} />)
    expect(screen.getByRole('link', { name: 'Admin panel' }).getAttribute('href')).toBe('/en/panel')
  })

  it('HT-4: ?cikis=hata uyarı, ?cikis=giris bilgi iletisi gösterir; yoksa ileti yok', () => {
    const { unmount } = render(<HesapSayfasi {...props({ cikisDurumu: 'hata' })} />)
    expect(screen.getByText(T('hesap.cikis.hata'))).toBeTruthy()
    unmount()
    // Oturum AÇIKKEN ?cikis=giris yanlış güven verir ("Oturumunuz kapatıldı"): gösterilmez (güvenlik okuması, STS-58).
    const ikinci = render(<HesapSayfasi {...props({ cikisDurumu: 'giris' })} />)
    expect(screen.queryByText(T('hesap.cikis.giris'))).toBeNull()
    ikinci.unmount()
    render(<HesapSayfasi {...props()} />)
    expect(screen.queryByText(T('hesap.cikis.hata'))).toBeNull()
    expect(screen.queryByText(T('hesap.cikis.giris'))).toBeNull()
  })

  it('HT-4: oturum yokken de ?cikis= iletisi görünür (giriş bağlantısıyla birlikte)', () => {
    render(<HesapSayfasi {...props({ adresler: hataSonucu('oturum_yok'), cikisDurumu: 'giris' })} />)
    expect(screen.getByText(T('hesap.cikis.giris'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('hs.giris') })).toBeTruthy()
  })

  it('HT-3: iade okunamazsa İade ve servis rozeti "0" değil "–" ve okunamadı ipucu taşır; adres rozeti çalışmaya devam eder', () => {
    render(<HesapSayfasi {...props({ iadeler: hataSonucu('ag_hatasi') })} />)
    const menu = screen.getByRole('navigation', { name: T('hs.menu') })
    const iade = within(menu).getByRole('link', { name: /İade ve servis/ })
    expect(iade.textContent).toContain('–')
    expect(iade.textContent).not.toContain('0')
    expect(within(iade).getByRole('img', { name: T('hesap.sayi.okunamadi') })).toBeTruthy()
    expect(within(menu).getByRole('link', { name: /Adreslerim/ }).textContent).toBe('Adreslerim1')
  })

  it('HT-3/HT-6: adresler okunamazsa menü rozeti ve Genel bakış kartı "–" ve okunamadı ipucu verir (0 yazılmaz)', () => {
    render(<HesapSayfasi {...props({ adresler: hataSonucu('veri_hatasi') })} />)
    const menu = screen.getByRole('navigation', { name: T('hs.menu') })
    const adresRozeti = within(menu).getByRole('link', { name: /Adreslerim/ })
    expect(adresRozeti.textContent).toContain('–')
    expect(within(adresRozeti).getByRole('img', { name: T('hesap.sayi.okunamadi') })).toBeTruthy()
    const kart = document.querySelector('[data-hesap-ozet] a[href="?sekme=adresler"]') as HTMLElement
    expect(kart.textContent).toContain('–')
    expect(kart.textContent).toContain(T('hesap.sayi.okunamadi'))
    expect(kart.textContent).not.toMatch(/0/)
  })

  it('HT-6: adres sayısı okunduysa kartta sayı vardır ve okunamadı ipucu yoktur', () => {
    render(<HesapSayfasi {...props()} />)
    const kart = document.querySelector('[data-hesap-ozet] a[href="?sekme=adresler"]') as HTMLElement
    expect(kart.textContent).toContain('1')
    expect(kart.textContent).not.toContain(T('hesap.sayi.okunamadi'))
  })
})

describe('HesapSayfasi · h1 sekmeye göre (onaylı karar 3)', () => {
  it.each(["Ay$&şe", "Ay$'şe", 'Ay$`şe', 'Ay$$şe', '{ad}'])('ad özel değiştirme dizisi taşısa da harfi harfine yazılır: %s', (ad) => {
    render(<HesapSayfasi {...props({ kullanici: { ad, eposta: 'ayse@example.com' } })} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`Merhaba, ${ad}`)
  })

  it('Genel bakış: "Merhaba, {ad}"; ad yoksa e-postanın @ öncesi', () => {
    render(<HesapSayfasi {...props()} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
  })

  it('Genel bakış: ad varsa ad', () => {
    render(<HesapSayfasi {...props({ kullanici: { ad: 'Ayşe Kaya', eposta: 'ayse@example.com' } })} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, Ayşe Kaya')
  })

  it.each([
    ['teklif', 'Teklif listeniz'],
    ['siparisler', 'Siparişlerim'],
    ['adresler', 'Adreslerim'],
    ['bilgiler', 'Bilgilerim'],
  ] as const)('%s sekmesi: h1 sekme adı', (sekme, baslik) => {
    render(<HesapSayfasi {...props({ sekme })} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(baslik)
    expect(document.body.textContent).not.toContain('Merhaba')
  })

  // Prototip (ALT-392, Hesap.dc A3/A4): Gönderdiğim talepler ve İade ve servis h1'i de karşılamadır; sekme adı h1 olmaz.
  it.each(['talepler', 'iade-servis'] as const)('%s sekmesi: h1 "Merhaba, {ad}" (prototip A3/A4); ad yoksa e-postanın @ öncesi', (sekme) => {
    const { unmount } = render(<HesapSayfasi {...props({ sekme })} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, ayse')
    unmount()
    render(<HesapSayfasi {...props({ sekme, kullanici: { ad: 'Ayşe Kaya', eposta: 'ayse@example.com' } })} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, Ayşe Kaya')
  })

  it('iade-servis sekmesinde "İade ve Servis" kart başlığıdır (h2, h1 değil)', () => {
    render(<HesapSayfasi {...props({ sekme: 'iade-servis' })} />)
    expect(screen.getByRole('heading', { level: 2, name: T('isv.baslik') })).toBeTruthy()
  })
})

describe('HesapSayfasi · Genel bakış (HT-5, HT-6, HT-7)', () => {
  it('alt metin ve üç sayı kartı sekme bağlantısıdır; sipariş yoksa "Son siparişiniz" bölümü çizilmez', () => {
    render(<HesapSayfasi {...props()} />)
    const main = screen.getByRole('main')
    expect(within(main).getByText(T('hs.merhaba-alt'))).toBeTruthy()
    const ozet = main.querySelector('[data-hesap-ozet]') as HTMLElement
    const adres = within(ozet).getByRole('link', { name: new RegExp(T('hs.ozet-adr')) })
    expect(adres.getAttribute('href')).toBe('?sekme=adresler')
    expect(adres.textContent).toContain('1')
    const siparis = within(ozet).getByRole('link', { name: new RegExp(T('hs.ozet-sip')) })
    expect(siparis.getAttribute('href')).toBe('?sekme=siparisler')
    expect(siparis.textContent).toContain('0')
    expect(within(ozet).getByRole('link', { name: new RegExp(T('hs.ozet-teklif')) }).getAttribute('href')).toBe('?sekme=teklif')
    expect(screen.queryByText(T('hs.son'))).toBeNull()
  })

  it('adres okunamadıysa kartta sayı yerine tire (yanlış "0" yazılmaz)', () => {
    render(<HesapSayfasi {...props({ adresler: hataSonucu('ag_hatasi') })} />)
    const adres = document.querySelector('[data-hesap-ozet] a[href="?sekme=adresler"]')
    expect(adres?.textContent).toContain('–')
    expect(adres?.textContent).not.toContain('0')
  })
})

describe('HesapSayfasi · Adreslerim ve Bilgilerim', () => {
  it('adresler sekmesi: yalnız adres defteri; veri aktarılır, giriş mesajı yok', () => {
    render(<HesapSayfasi {...props({ sekme: 'adresler' })} />)
    const main = screen.getByRole('main')
    expect(within(main).getByRole('region', { name: 'Adreslerim' })).toBeTruthy()
    expect(within(main).queryByRole('region', { name: T('hf.fatura-b') })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Ev' })).toBeTruthy()
    expect(screen.queryByText(T('hesap.hata.oturum_yok'))).toBeNull()
  })

  it('bilgiler sekmesi: salt okunur ad ve e-posta + fatura bilgisi; adres defteri yok', () => {
    render(<HesapSayfasi {...props({ sekme: 'bilgiler', kullanici: { ad: 'Ayşe Kaya', eposta: 'ayse@example.com' } })} />)
    const main = screen.getByRole('main')
    expect(within(main).getByRole('region', { name: T('hf.fatura-b') })).toBeTruthy()
    expect(within(main).queryByRole('region', { name: 'Adreslerim' })).toBeNull()
    const kimlik = main.querySelector('[data-ic-kart]') as HTMLElement // DS SpecGrid kartı (prototip bilgi)
    expect(within(kimlik).getByText(T('hs.ad'))).toBeTruthy()
    expect(within(kimlik).getByText(T('hs.eposta'))).toBeTruthy()
    expect(within(kimlik).queryAllByRole('textbox')).toHaveLength(0)
  })

  it('bilgiler sekmesi: E-posta önce, Ad soyad sonra (prototip A7 satır 2-3)', () => {
    render(<HesapSayfasi {...props({ sekme: 'bilgiler', kullanici: { ad: 'Ayşe Kaya', eposta: 'ayse@example.com' } })} />)
    const kimlik = screen.getByRole('main').querySelector('[data-ic-kart]') as HTMLElement
    const etiketler = Array.from(kimlik.querySelectorAll('dt')).map((e) => e.textContent)
    expect(etiketler).toEqual([T('hs.eposta'), T('hs.ad')])
    const degerler = Array.from(kimlik.querySelectorAll('dd')).map((e) => e.textContent)
    expect(degerler).toEqual(['ayse@example.com', 'Ayşe Kaya'])
  })

  it('bilgiler sekmesinde ad yoksa "Ad soyad" satırı çizilmez, e-posta satırı kalır', () => {
    render(<HesapSayfasi {...props({ sekme: 'bilgiler' })} />)
    const kimlik = screen.getByRole('main').querySelector('[data-ic-kart]') as HTMLElement
    expect(within(kimlik).queryByText(T('hs.ad'))).toBeNull()
    expect(within(kimlik).getByText('ayse@example.com')).toBeTruthy()
  })

  it('boş listeler hata değildir: adreste boş durum metni ve ekleme düğmesi; fatura bilgisi BOŞ AÇIK tek form (STS-82: liste ve Ekle yok)', () => {
    const bos: Pick<HesapSayfasiProps, 'adresler' | 'profiller'> = { adresler: { tur: 'tamam', adresler: [] }, profiller: { tur: 'tamam', profiller: [] } }
    const { unmount } = render(<HesapSayfasi {...props({ ...bos, sekme: 'adresler' })} />)
    expect(screen.getByText(T('hs.adr-bos'))).toBeTruthy()
    expect(screen.getByRole('button', { name: T('hs.k-adr-ekle') })).toBeTruthy()
    unmount()
    render(<HesapSayfasi {...props({ ...bos, sekme: 'bilgiler' })} />)
    expect(screen.queryByText('Kayıtlı fatura bilginiz yok.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fatura bilgisi ekle' })).toBeNull()
    expect(screen.getByRole('button', { name: T('hf.kaydet') })).toBeTruthy()
    expect(screen.getAllByRole('radio', { name: T('hf.bireysel') })).toHaveLength(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('HesapSayfasi · Gönderdiğim talepler ve Siparişlerim: boş durum (HT-12, HT-17)', () => {
  it('talepler: boş kart gizlenmez, çizilir; "Teknik destek" destek sayfasına gider; metin prototipin hs.tal-bos metnidir (OPS kararı)', () => {
    render(<HesapSayfasi {...props({ sekme: 'talepler' })} />)
    expect(screen.getByRole('heading', { level: 2, name: T('hs.tal-bos') })).toBeTruthy()
    expect(screen.getByText(T('hs.tal-bos-ac'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('ds.destek-baslik') }).getAttribute('href')).toBe('/tr/destek')
  })

  it('siparişler: boş kart ve "Ürün gruplarına git"; sipariş satırı ve yazma düğmesi YOK', () => {
    render(<HesapSayfasi {...props({ sekme: 'siparisler' })} />)
    const kart = screen.getByRole('heading', { level: 2, name: T('hs.sip-bos') }).parentElement?.parentElement as HTMLElement
    expect(within(kart).getByText(T('hs.sip-bos-ac'))).toBeTruthy()
    expect(within(kart).getByRole('link', { name: T('hs.gruplara') }).getAttribute('href')).toBe('/tr/urunler')
    expect(within(kart).queryAllByRole('button')).toHaveLength(0)
  })

  it('destek ve ürün grupları adresi yoksa bağlantı çizilmez, kartlar yine görünür', () => {
    const { unmount } = render(<HesapSayfasi {...props({ sekme: 'talepler', destekHref: null })} />)
    expect(screen.getByRole('heading', { level: 2, name: T('hs.tal-bos') })).toBeTruthy()
    expect(screen.queryByRole('link', { name: T('ds.destek-baslik') })).toBeNull()
    unmount()
    render(<HesapSayfasi {...props({ sekme: 'siparisler', urunlerHref: null })} />)
    expect(screen.getByRole('heading', { level: 2, name: T('hs.sip-bos') })).toBeTruthy()
    expect(screen.queryByRole('link', { name: T('hs.gruplara') })).toBeNull()
  })

  it('iki sekme de ağ çağrısı yapmaz (okuma sunucuda yapılır, bileşen yalnız verilen sonucu çizer)', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    try {
      const { unmount } = render(<HesapSayfasi {...props({ sekme: 'talepler' })} />)
      unmount()
      render(<HesapSayfasi {...props({ sekme: 'siparisler' })} />)
      expect(fetchSahte).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  // Prototip (ALT-392, Hesap.dc A3/A5) boş durum başlığı görünüşte kart başlığıdır (18/600); h1'den sonra h2 olarak çizilir, böylece axe başlık sırası kuralı AÇIK kalır.
  it.each(['talepler', 'siparisler'] satisfies HesapSekmesi[])('axe: %s sekmesinde ihlal yok (tüm kurallar açık)', async (sekme) => {
    const { container } = render(<HesapSayfasi {...props({ sekme })} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('HesapSayfasi · Garanti boş durumu (ölçüm: cari kaydı yok)', () => {
  it('garantiBos=cari-yok: Garanti sekmesi "müşteri kaydıyla eşleşmedi" der; verilmezse "cihaz bulunamadı" (bos)', () => {
    const { unmount } = render(<HesapSayfasi {...props({ sekme: 'iade-servis', garantiBos: 'cari-yok' })} />)
    fireEvent.click(document.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
    expect(screen.getByText(T('isv.gr-bos-cari'))).toBeTruthy()
    unmount()
    render(<HesapSayfasi {...props({ sekme: 'iade-servis' })} />)
    fireEvent.click(document.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
    expect(screen.getByText(T('isv.gr-bos'))).toBeTruthy()
  })
})

describe('HesapSayfasi · Teklif listem sekmesi (HT-9)', () => {
  it('teklif sekmesi liste uçunu çizer (boş depo: "Teklif listeniz boş"); Genel bakışta boş liste bölümü yok', () => {
    localStorage.clear()
    const { unmount } = render(<HesapSayfasi {...props({ sekme: 'teklif' })} />)
    expect(screen.getByRole('heading', { level: 2, name: T('hs.teklif-bos') })).toBeTruthy()
    unmount()
    // Prototip A1 satır 6-9: Genel bakışta liste boşken de h2 "Teklif listeniz" + h3 boş başlık + "Ürün gruplarına git" çizilir.
    render(<HesapSayfasi {...props()} />)
    const bolum = screen.getByRole('region', { name: T('hs.teklif-liste') })
    expect(within(bolum).getByRole('heading', { level: 2, name: T('hs.teklif-liste') })).toBeTruthy()
    expect(within(bolum).getByRole('heading', { level: 3, name: T('hs.teklif-bos') })).toBeTruthy()
    expect(within(bolum).getByRole('link', { name: T('hs.gruplara') }).getAttribute('href')).toBe('/tr/urunler')
  })
})

describe('HesapSayfasi · Teklif listem açıklaması (ALT-400, prototip BAS.tek)', () => {
  const sayfaAciklamasi = () => screen.getAllByText(T('hs.teklif-bos-ac'))

  it('sekme başlığının altındaki açıklama boş ya da dolu fark etmeden çizilir', async () => {
    const { listeDeposu } = await import('@/lib/teklif/liste-deposu')
    localStorage.clear()
    const bos = render(<HesapSayfasi {...props({ sekme: 'teklif' })} />)
    // Boş: başlığın altı + boş kartın kendi açıklaması (prototipte de ikisi birden).
    expect(sayfaAciklamasi()).toHaveLength(2)
    bos.unmount()
    listeDeposu().ekle({ sku: 'VRT-1', adlar: { tr: 'Fan', en: 'Fan' } })
    render(<HesapSayfasi {...props({ sekme: 'teklif' })} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(sayfaAciklamasi()).toHaveLength(1)
    expect(h1.parentElement?.textContent).toContain(T('hs.teklif-bos-ac'))
    localStorage.clear()
  })

  it('firma (unvanlı) oturumda Teklif listem başlık altı "{unvan} · {rol}" olur; açıklamanın yerine geçer (STS-82, prototip Hesap.dc 184/196)', async () => {
    const { listeDeposu } = await import('@/lib/teklif/liste-deposu')
    localStorage.clear()
    listeDeposu().ekle({ sku: 'VRT-1', adlar: { tr: 'Fan', en: 'Fan' } })
    const beklenen = T('hb.firma-rol').replace('{unvan}', 'Örnek Havalandırma A.Ş.').replace('{rol}', T('hb.rol-yetkili'))
    render(<HesapSayfasi {...props({ sekme: 'teklif', kapi: { firma: true, bayi: false, rol: 'yetkili', unvan: 'Örnek Havalandırma A.Ş.' } })} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.parentElement?.textContent).toContain(beklenen)
    expect(h1.parentElement?.textContent).not.toContain(T('hs.teklif-bos-ac'))
    localStorage.clear()
  })

  it('unvansız firma kapısında (kaynak yok) başlık altı açıklama kalır', async () => {
    const { listeDeposu } = await import('@/lib/teklif/liste-deposu')
    localStorage.clear()
    listeDeposu().ekle({ sku: 'VRT-1', adlar: { tr: 'Fan', en: 'Fan' } })
    render(<HesapSayfasi {...props({ sekme: 'teklif', kapi: { firma: true, bayi: false, rol: 'yetkili' } })} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.parentElement?.textContent).toContain(T('hs.teklif-bos-ac'))
    localStorage.clear()
  })

  it('Genel bakışta açıklama çizilmez (başlık altı yok; dolu önizlemede boş kart da yok)', async () => {
    const { listeDeposu } = await import('@/lib/teklif/liste-deposu')
    localStorage.clear()
    listeDeposu().ekle({ sku: 'VRT-1', adlar: { tr: 'Fan', en: 'Fan' } })
    render(<HesapSayfasi {...props()} />)
    expect(screen.queryByText(T('hs.teklif-bos-ac'))).toBeNull()
    localStorage.clear()
  })
})

describe('HesapSayfasi · iletişim izinleri (ALT-399)', () => {
  const IZIN_YOK = { tur: 'tamam' as const, izinler: [{ tur: 'sepet_hatirlatma' as const, durum: 'yok' as const, zaman: null }] }

  it('Bilgilerim: kimlik kartı, İLETİŞİM İZİNLERİ, fatura bilgisi bu sırada (prototip A7); izin okuması verilince çizilir', () => {
    render(<HesapSayfasi {...props({ sekme: 'bilgiler', izinler: IZIN_YOK })} />)
    const kart = document.querySelector('[data-ic-kart]') as HTMLElement
    const izin = screen.getByRole('region', { name: T('hs.izin-baslik') })
    const fatura = screen.getByRole('region', { name: T('hf.fatura-b') })
    expect(kart.compareDocumentPosition(izin) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(izin.compareDocumentPosition(fatura) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect((within(izin).getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
  })

  it('izin okuması verilmediyse (null: başka sekme ya da okunmadı) bölüm çizilmez; okunamadıysa bölüm hata der ve kutu yok', () => {
    const { unmount } = render(<HesapSayfasi {...props({ sekme: 'bilgiler', izinler: null })} />)
    expect(screen.queryByRole('region', { name: T('hs.izin-baslik') })).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    unmount()
    render(<HesapSayfasi {...props({ sekme: 'bilgiler', izinler: hataSonucu('ag_hatasi') })} />)
    const izin = screen.getByRole('region', { name: T('hs.izin-baslik') })
    expect(within(izin).getByText(T('hesap.hata.ag'))).toBeTruthy()
    expect(within(izin).queryByRole('checkbox')).toBeNull()
    expect(within(izin).queryByText(T('hs.izin-yok'))).toBeNull()
    // fatura bölümü etkilenmez
    expect(screen.getByRole('region', { name: T('hf.fatura-b') })).toBeTruthy()
  })

  it('oturumda e-posta yoksa bölüm çizilmez (prototip HB-41 koşulu: hatırlatma e-postaya gider)', () => {
    render(<HesapSayfasi {...props({ sekme: 'bilgiler', izinler: IZIN_YOK, kullanici: { ad: 'Ayşe', eposta: null } })} />)
    expect(screen.queryByRole('region', { name: T('hs.izin-baslik') })).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('izin eylemleri verilmediyse bölüm çizilmez (ölü kutu konmaz)', () => {
    const eksik: Partial<HesapSayfasiProps> = props({ sekme: 'bilgiler', izinler: IZIN_YOK })
    delete eksik.izinEylemleri
    render(<HesapSayfasi {...(eksik as HesapSayfasiProps)} />)
    expect(screen.queryByRole('region', { name: T('hs.izin-baslik') })).toBeNull()
  })

  it('axe: Bilgilerim sekmesi izin bölümüyle ihlal yok', async () => {
    const { container } = render(<HesapSayfasi {...props({ sekme: 'bilgiler', izinler: IZIN_YOK })} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('HesapSayfasi · oturum yok', () => {
  it.each([
    ['adres okuması oturum_yok', { adresler: hataSonucu('oturum_yok') }],
    ['fatura okuması oturum_yok', { profiller: hataSonucu('oturum_yok') }],
    ['iade okuması oturum_yok', { iadeler: hataSonucu('oturum_yok') }],
    ['talep okuması oturum_yok', { talepler: hataSonucu('oturum_yok') }],
    ['izin okuması oturum_yok (ALT-399)', { sekme: 'bilgiler' as const, izinler: hataSonucu('oturum_yok') }],
    ['ikisi de oturum_yok', { adresler: hataSonucu('oturum_yok'), profiller: hataSonucu('oturum_yok') }],
  ])('%s: tek mesaj ve giriş bağlantısı; menü, bölüm, form ve liste YOK', (_ad, ek) => {
    render(<HesapSayfasi {...props(ek)} />)
    expect(screen.getByRole('heading', { level: 1, name: T('hs.baslik-giris') })).toBeTruthy()
    expect(screen.getByText(T('hesap.hata.oturum_yok'))).toBeTruthy()
    expect(screen.getByRole('link', { name: T('hs.giris') }).getAttribute('href')).toBe('/tr/auth/login')
    expect(screen.queryAllByRole('region')).toHaveLength(0)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByRole('navigation', { name: T('hs.menu') })).toBeNull()
    expect(document.body.textContent).not.toContain('Gül Sk. 1')
    expect(document.body.textContent).not.toContain('ayse@example.com')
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
  it('yalnız adres okunamadı: adres sekmesinde uyarı ve tekrar dene; başlıkta ve menüde sahte "0" yok, rozet "–" (HB-8)', () => {
    render(<HesapSayfasi {...props({ sekme: 'adresler', adresler: hataSonucu('ag_hatasi') })} />)
    expect(screen.queryByText(/Adreslerim \(/)).toBeNull()
    const adres = screen.getByRole('region', { name: 'Adreslerim' })
    expect(within(adres).getByRole('alert').textContent).toBe(T('hesap.hata.ag'))
    expect(within(adres).getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap')
    const menu = screen.getByRole('navigation', { name: T('hs.menu') })
    expect(within(menu).getByRole('link', { name: /Adreslerim/ }).textContent).toBe('Adreslerim–')
  })

  it('yalnız fatura okunamadı (yetki yok): bilgiler sekmesinde uyarı; adres menü sayısı doğru', () => {
    render(<HesapSayfasi {...props({ sekme: 'bilgiler', profiller: hataSonucu('yetki_yok') })} />)
    const fatura = screen.getByRole('region', { name: T('hf.fatura-b') })
    expect(within(fatura).getByRole('alert').textContent).toBe(T('hesap.hata.yetki_yok'))
    expect(within(screen.getByRole('navigation', { name: T('hs.menu') })).getByRole('link', { name: /Adreslerim/ }).textContent).toBe('Adreslerim1')
  })

  it('"tekrar dene" adresi yoksa bağlantı çizilmez, uyarı yine görünür', () => {
    render(<HesapSayfasi {...props({ sekme: 'adresler', adresler: hataSonucu('ag_hatasi'), hesapHref: null })} />)
    expect(screen.getByRole('alert').textContent).toBe(T('hesap.hata.ag'))
    expect(screen.queryByRole('link', { name: T('ck.r-tekrar') })).toBeNull()
  })

  it('veri hatası: genel metin, ham hata yok', () => {
    render(<HesapSayfasi {...props({ sekme: 'bilgiler', profiller: hataSonucu('veri_hatasi') })} />)
    expect(screen.getAllByRole('alert').map((u) => u.textContent)).toEqual([T('hesap.hata.genel')])
  })
})

describe('HesapSayfasi · bayi sekmeleri (HB-3..8)', () => {
  const BAYI_YETKILI = { firma: true, bayi: true, rol: 'yetkili' } as const
  const menuAdlari = () => within(screen.getByRole('navigation', { name: T('hs.menu') })).getAllByRole('link').map((a) => a.getAttribute('href'))

  it('kapı yokken menüde yalnız temel yedi sekme (sıra korunur)', () => {
    render(<HesapSayfasi {...props()} />)
    expect(menuAdlari()).toEqual(HESAP_SEKMELERI.map((k) => `?sekme=${k}`))
  })

  it('bayi + yetkili: dört bayi sekmesi şartnamedeki sırayla menüde', () => {
    render(<HesapSayfasi {...props({ kapi: BAYI_YETKILI })} />)
    expect(menuAdlari()).toEqual(
      ['genel', 'hizli-siparis', 'hesap-durumu', 'belgelerim', 'teklif', 'talepler', 'iade-servis', 'siparisler', 'adresler', 'kisiler', 'bilgiler'].map((k) => `?sekme=${k}`),
    )
  })

  it('Satınalmacı: Hızlı sipariş yok, Hesap durumu yok, Belgelerim var (kodda yeni yetki yok)', () => {
    render(<HesapSayfasi {...props({ kapi: { firma: true, bayi: true, rol: 'satinalma' } })} />)
    const adresler = menuAdlari()
    expect(adresler).not.toContain('?sekme=hizli-siparis')
    expect(adresler).not.toContain('?sekme=hesap-durumu')
    expect(adresler).toContain('?sekme=belgelerim')
    expect(adresler).not.toContain('?sekme=kisiler')
  })

  it.each([
    ['hizli-siparis', 'hb.hizli', 'hb.hizli-alt'],
    ['hesap-durumu', 'hb.hesap-durumu', 'hb.hesap-durumu-alt'],
    ['belgelerim', 'hb.belgelerim', 'hb.belgelerim-alt'],
    ['kisiler', 'hb.kisiler', 'hb.kisiler-alt'],
  ] as const)('%s sekmesi: h1 ve alt açıklama', (sekme, baslik, alt) => {
    render(<HesapSayfasi {...props({ kapi: BAYI_YETKILI, sekme })} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T(baslik))
    expect(screen.getByText(T(alt))).toBeTruthy()
    expect(screen.getByRole('link', { name: new RegExp(T(baslik)) }).getAttribute('aria-current')).toBe('page')
  })

  it('kapıdan geçmeyen bayi kodu Genel bakış çizer (kapı yok)', () => {
    render(<HesapSayfasi {...props({ sekme: 'kisiler' })} />)
    expect(screen.queryByText(T('hb.kisi-ekle'))).toBeNull()
    expect(screen.getByRole('link', { name: T('hs.genel') }).getAttribute('aria-current')).toBe('page')
  })
})

describe('HesapSayfasi · erişilebilirlik', () => {
  it.each(['genel', 'adresler', 'bilgiler'] satisfies HesapSekmesi[])('axe: %s sekmesinde ihlal yok', async (sekme) => {
    const { container } = render(<HesapSayfasi {...props({ sekme })} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
