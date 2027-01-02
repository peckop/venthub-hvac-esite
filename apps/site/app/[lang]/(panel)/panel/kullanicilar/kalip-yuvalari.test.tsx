import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import { KullanicilarGovdesi } from './govde'
import KullanicilarSayfasi from './page'
import { durumSatiri, kullaniciMetniDilden, tabloMetniDilden } from './metin-dilden'

/**
 * Kullanıcılar ekranının ortak liste kalıbı yuvaları (STS-135, kalıp #3972): kırıntı, rayın Durum, Görünüm, Grupla, İndir ve Kayıtlı görünümler blokları, alt durum şeridi
 * ("{n} etkin"), arama satırının olmayışı, gövde boşluğu ve adsız kullanıcı satırı. Ağ yok: Supabase, kapı ve eylemler sahte.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
const csvEylem = vi.hoisted(() => vi.fn())
const excelEylem = vi.hoisted(() => vi.fn())
const indir = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('./eylemler', () => ({ kaydetKullaniciRol: vi.fn(), topluKullaniciRol: vi.fn(), kullaniciCsvIndir: csvEylem, kullaniciExcelIndir: excelEylem }))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir, listeyiIndir: indir }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const ALI = '33333333-3333-4333-8333-333333333333'
const ADSIZ = '55555555-5555-4555-8555-555555555555'
const PROFIL = (id: string, role: string, full_name: string | null): Record<string, unknown> => ({ id, role, full_name, created_at: '2026-12-05T10:00:00Z' })
const PROFILLER = [PROFIL(BEN, 'super_admin', 'Firma Sahibi'), PROFIL(ALI, 'sales', 'Ali'), PROFIL(ADSIZ, 'viewer', null)]
const EPOSTALAR = [
  { id: BEN, email: 'firma@example.com', role: 'super_admin' },
  { id: ALI, email: 'ali@example.com', role: 'sales' },
  { id: ADSIZ, email: 'adsiz@example.com', role: 'viewer' },
]
const SAHIP = { oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN } as const
const ROLLER = [
  { id: 'r1', kod: 'super_admin', ad: 'super_admin', sistem: true, moduller: ['satis'], eylemler: ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet'] },
  { id: 'r2', kod: 'sales', ad: 'sales', sistem: true, moduller: ['satis'], eylemler: ['gor'] },
  { id: 'r3', kod: 'viewer', ad: 'viewer', sistem: true, moduller: [], eylemler: ['gor'] },
]

type Dugum = ReactNode
async function coz(dugum: Dugum): Promise<Dugum> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

async function ac(lang = 'tr') {
  istemciFabrikasi.mockResolvedValue(
    sahteIstemci({ user_profiles: PROFILLER, [EPOSTA_RPC]: EPOSTALAR as never, tenant_roles: ROLLER as never, kullanici_rol: [], role_permissions: [], admin_audit_log: [] }),
  )
  render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve({}) })))
}

beforeEach(() => {
  for (const f of [kapi, istemciFabrikasi, cagiran, csvEylem, excelEylem, indir]) f.mockReset()
  kapi.mockResolvedValue(undefined)
  cagiran.mockResolvedValue(SAHIP)
  window.innerWidth = 1366
  window.history.replaceState(null, '', '/')
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  window.innerWidth = 1024
  window.history.replaceState(null, '', '/')
  window.localStorage.clear()
})

const T = kullaniciMetniDilden('tr')
const tablo = () => document.querySelector('table[aria-label="' + T['ku.kullanicilar'] + '"]') as HTMLElement
const satirlar = () => [...tablo().querySelectorAll('tbody tr')] as HTMLElement[]
const ray = () => document.querySelector('[data-filter-rail], aside') as HTMLElement

describe('kırıntı, gövde boşluğu ve alt şerit', () => {
  it('masaüstünde başlıkla aynı satırda "Ana sayfa /" bağlantısı panel ana sayfasına gider', async () => {
    await ac()
    const bag = screen.getByRole('link', { name: new RegExp(T['pn.anasayfa']) })
    expect(bag.getAttribute('href')).toBe('/tr/panel')
    expect(bag.closest('[data-liste-baslik]')).toBeTruthy()
  })

  it('telefonda ‹ geri oku erişilebilir adıyla çizilir ve aynı adrese gider', async () => {
    window.innerWidth = 375
    await ac()
    const geri = screen.getByRole('link', { name: `${T['pn.geri']}: ${T['pn.anasayfa']}` })
    expect(geri.getAttribute('href')).toBe('/tr/panel')
  })

  it('bölümler prototipteki gibi 32 aralıklı tek gövdededir; özet kartı ilk, Kullanıcılar bölümü ikinci', async () => {
    await ac()
    const govde = document.querySelector('[data-vh-kullanicilar]') as HTMLElement
    expect(govde.style.gap).toBe('var(--bosluk-32)')
    const cocuklar = [...govde.children]
    expect(cocuklar[0]?.hasAttribute('data-kullanici-ozet')).toBe(true)
    expect(cocuklar[1]?.hasAttribute('data-kullanicilar')).toBe(true)
  })

  it('bölüm alt yazısı başlığın İÇİNDE değil ayrı paragraftır (prototip): Kullanıcılar, Roller, Yetki tablosu', async () => {
    await ac()
    for (const [bolum, alt] of [
      ['[data-kullanicilar]', T['ku.kullanicilar-alt']],
      ['[data-roller]', T['ku.roller-alt']],
      ['[data-matris]', T['ku.matris-alt']],
    ] as const) {
      const b = document.querySelector(bolum) as HTMLElement
      const p = [...b.querySelectorAll(':scope > p')].find((x) => x.textContent?.replace(/\d+/, '') === alt.replace(/\d+/, ''))
      expect(p, bolum).toBeTruthy()
      expect((p as HTMLElement).style.maxWidth).toBe('72ch')
      expect(b.querySelector('h2')?.textContent).not.toContain(alt.slice(0, 20))
    }
  })

  it('özet kartı prototip ölçüsünde (ekOz): sarmalı satır, aralık 8 / 24, öğe başına en az 120, küçük ad üstte kalın değer altta', async () => {
    await ac()
    const satir = document.querySelector('[data-ek="ekOz"]') as HTMLElement
    expect(satir.style.flexWrap).toBe('wrap')
    expect(satir.style.gap).toBe('var(--bosluk-8) var(--bosluk-24)')
    const oge = satir.children[0] as HTMLElement
    expect(oge.style.minWidth).toBe('var(--kolon-mini)')
    expect(oge.style.flexDirection).toBe('column')
    expect(oge.querySelector('span')?.textContent).toBe(T['ku.oz-etkin'])
    expect(oge.querySelector('b')?.textContent).toBe('3')
  })

  it('durum satırı sayfanın ALTINDAKİ sabit durum şeridindedir ve prototip metnini izler ("{n} etkin · {d} davet bekliyor", davet verisi yoksa d = 0); gövdede ayrı durum satırı yok', async () => {
    await ac()
    const serit = document.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit.textContent).toBe('3 etkin · 0 davet bekliyor')
    expect(serit.style.position).toBe('sticky')
    expect(serit.style.bottom).toBe('0px')
    expect(document.querySelector('[data-panel-durum]')).toBeNull()
    expect(document.querySelectorAll('[data-liste-durum]')).toHaveLength(1)
  })

  it('telefonda şerit yok, sayı alt yazının altındadır (prototip 375: "3 etkin · 0 davet bekliyor")', async () => {
    window.innerWidth = 375
    await ac()
    expect(document.querySelector('[data-liste-durum]')).toBeNull()
    expect(document.querySelector('[data-liste-durum-baslik]')?.textContent).toBe('3 etkin · 0 davet bekliyor')
  })

  it('telefonda da Sütunlar düğmesi çizilir (sutunTelefonda); tablo kartının içinde (sutunKartta)', async () => {
    window.innerWidth = 375
    await ac()
    expect(document.querySelector('[data-dt-tablo] button[aria-haspopup="dialog"]')).toBeTruthy()
  })

  it('arama satırı yok (prototipte yok); yalnız Sütunlar düğmesi kalır', async () => {
    await ac()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(document.querySelector('[data-vh-ara]')).toBeNull()
    // sutunKartta (TSR-307): Sütunlar düğmesi araç satırında değil, tablo kartının içindeki ilk satırdadır (prototip).
    expect(document.querySelector('[data-lt-sutun]')).toBeNull()
    expect(document.querySelector('[data-dt-tablo] button[aria-haspopup="dialog"]')).toBeTruthy()
  })
})

describe('adsız kullanıcı satırı', () => {
  it('adı olmayanda e-posta ana satırdır ve alt satırda İKİNCİ kez yazılmaz; adı olanda alt satır e-postadır', async () => {
    await ac()
    const adsiz = satirlar().find((tr) => tr.textContent?.includes('adsiz@example.com')) as HTMLElement
    expect((adsiz.textContent?.match(/adsiz@example\.com/g) ?? []).length).toBe(1)
    const ali = satirlar().find((tr) => tr.textContent?.includes('Ali')) as HTMLElement
    expect(ali.textContent).toContain('ali@example.com')
  })
})

describe('rayda İndir bloğu: "Listeyi Excel\'e indir" SUNUCU eylemiyle (izli); CSV rayda yok (prototip)', () => {
  const excelDugmesi = () => within(ray()).getByRole('button', { name: T['liste.excel'] })

  it('İndir başlığı ve yalnız Excel öğesi çizilir; tıklanana dek eylem çağrılmaz; CSV öğesi yok', async () => {
    await ac()
    expect(within(ray()).getByRole('region', { name: 'İndir' })).toBeTruthy()
    expect(excelDugmesi()).toBeTruthy()
    expect(screen.queryByRole('button', { name: T['kh.csv'] })).toBeNull()
    expect(document.querySelector('[data-indir-ileti]')).toBeNull()
    expect(excelEylem).not.toHaveBeenCalled()
    expect(csvEylem).not.toHaveBeenCalled()
    expect(indir).not.toHaveBeenCalled()
  })

  it('tıklayınca SUNUCU eylemi dille çağrılır, dönen dosya iner (tarayıcıda dosya üretilmez) ve satır sayısı iletisi çıkar', async () => {
    excelEylem.mockResolvedValue({ ok: true as const, dosyaAdi: 'kullanicilar.xlsx', icerik: btoa('abc'), satir: 3, kesildi: false })
    await ac()
    fireEvent.click(excelDugmesi())
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    expect(excelEylem).toHaveBeenCalledWith('tr')
    const [ad, icerik, tur] = indir.mock.calls[0] as [string, Uint8Array, string]
    expect(ad).toBe('kullanicilar.xlsx')
    expect([...icerik]).toEqual([97, 98, 99])
    expect(tur).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    expect((document.querySelector('[data-indir-ileti]') as HTMLElement).textContent).toBe(T['sy.ku-csv-indi'].replace('{n}', '3'))
  })

  it('ekrandaki Durum süzgeci indirmeye KOD olarak taşınır (prototip: İndir süzülmüş listeyi verir); süzgeç kalkınca kod gitmez', async () => {
    excelEylem.mockResolvedValue({ ok: true as const, dosyaAdi: 'kullanicilar.xlsx', icerik: btoa('abc'), satir: 3, kesildi: false })
    await ac()
    const durumBlogu = within(ray()).getByRole('region', { name: T['ku.s-durum'] })
    fireEvent.click(within(durumBlogu).getByRole('button', { name: new RegExp(`^${T['ku.d-etkin']}`) }))
    await waitFor(() => expect(within(ray()).getByRole('button', { name: T['liste.excel'] })).toBeTruthy())
    fireEvent.click(excelDugmesi())
    await waitFor(() => expect(excelEylem).toHaveBeenCalledTimes(1))
    expect(excelEylem).toHaveBeenLastCalledWith('tr', 'etkin')
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    // Süzgeç "Hepsi"ne dönünce ikinci argüman HİÇ gitmez.
    fireEvent.click(within(durumBlogu).getByRole('button', { name: /^Hepsi/ }))
    await waitFor(() => expect(within(durumBlogu).getByRole('button', { name: /^Hepsi/ }).getAttribute('aria-pressed')).toBe('true'))
    fireEvent.click(excelDugmesi())
    await waitFor(() => expect(excelEylem).toHaveBeenCalledTimes(2))
    expect(excelEylem).toHaveBeenLastCalledWith('tr')
  })

  it('KVKK: iz yazılamazsa DOSYA VERİLMEZ (uyarı çıkar); yetkisiz ve beklenmedik hata da dosyasızdır', async () => {
    await ac()
    for (const [sonuc, beklenen] of [
      [{ ok: false as const, hata: { kod: 'iz-yazilamadi' } }, T['sy.ku-csv-hata-iz']],
      [{ ok: false as const, hata: { kod: 'yetkisiz' } }, T['sy.hata-yetkisiz']],
      [{ ok: false as const, hata: { kod: 'okunamadi' } }, T['sy.ku-csv-hata']],
      // URN-438: oran sınırı / eşzamanlı eylem reddi sözlükteki liste.cok-istek iletisine çevrilir (ham kod değil).
      [{ ok: false as const, hata: { kod: 'cok-istek' } }, tabloMetniDilden('tr')['liste.cok-istek']],
    ] as const) {
      excelEylem.mockResolvedValueOnce(sonuc)
      fireEvent.click(excelDugmesi())
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(beklenen))
    }
    excelEylem.mockRejectedValueOnce(new Error('ağ'))
    fireEvent.click(excelDugmesi())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(T['sy.ku-csv-hata']))
    expect(indir).not.toHaveBeenCalled()
  })

  it('çift tıklama tek çağrıdır (eylem sürerken öğe devre dışı)', async () => {
    let bitir: (v: unknown) => void = () => undefined
    excelEylem.mockReturnValue(new Promise((c) => { bitir = c }))
    await ac()
    fireEvent.click(excelDugmesi())
    fireEvent.click(excelDugmesi())
    expect(excelEylem).toHaveBeenCalledTimes(1)
    bitir({ ok: false, hata: { kod: 'okunamadi' } })
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
  })
})

describe('rayın Grupla ve Görünüm (Liste · Özet tablo) blokları (prototip liste-kalip: grupBlok, ozetBloklar)', () => {
  it('Grupla bloğu prototipteki gibi Gruplama yok + Durum gösterir; aday (Durum) işlevsizdir: devre dışı, "Henüz açık değil" ipucu, tıklanınca adres ve liste değişmez', async () => {
    await ac()
    const blok = within(ray()).getByRole('region', { name: 'Grupla' })
    const dugmeler = within(blok).getAllByRole('button') as HTMLButtonElement[]
    expect(dugmeler.map((b) => b.textContent)).toEqual(['Gruplama yok', T['ku.s-durum']])
    // Aday öğeler GERÇEKTEN çizilir (boş küme sahte yeşil verirdi); "Gruplama yok" dışındakilerin hepsi kapalıdır.
    const adaylar = dugmeler.filter((b) => b.textContent !== 'Gruplama yok')
    expect(adaylar.length).toBeGreaterThan(0)
    const once = window.location.search
    for (const aday of adaylar) {
      expect(aday.disabled).toBe(true)
      expect(aday.getAttribute('aria-disabled')).toBe('true')
      expect(aday.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
      fireEvent.click(aday)
    }
    expect(window.location.search).toBe(once)
    expect(window.location.search).not.toContain('lk-g')
    // "Gruplama yok" etkin kalır (seçili durumdur).
    const yok = dugmeler.find((b) => b.textContent === 'Gruplama yok') as HTMLButtonElement
    expect(yok.disabled).toBe(false)
    expect(yok.getAttribute('aria-pressed')).toBe('true')
  })

  it('Görünüm bloğu: Özet tablo seçilince durum × kayıt sayısı tablosu çizilir (Etkin 3) ve adres lk-z=1 taşır', async () => {
    await ac()
    const blok = within(ray()).getByRole('region', { name: 'Görünüm' })
    fireEvent.click(within(blok).getByRole('button', { name: 'Özet tablo' }))
    await waitFor(() => expect(window.location.search).toContain('lk-z=1'))
    const ozet = (await screen.findAllByRole('table')).find((t) => t.textContent?.includes(T['ku.d-etkin']) && !t.textContent?.includes('@')) as HTMLElement
    expect(ozet).toBeTruthy()
    const satirlar = [...ozet.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '')
    expect(satirlar.filter((s) => /3$/.test(s))).toHaveLength(1)
  })
})

describe('rayın Kayıtlı görünümler bloğu (DS depo: ListToolbar.gorunumKayit)', () => {
  const sakla = (L: unknown[]): void => window.localStorage.setItem('vh-gorunum:/', JSON.stringify(L))

  it('kayıtlı görünüm yoksa blok çizilmez', async () => {
    await ac()
    // Ray dolu (Durum süzgeci var) ama Görünümler başlığı ve ★ öğesi yok.
    expect(within(ray()).getByRole('region', { name: T['ku.s-durum'] })).toBeTruthy()
    expect(within(ray()).queryByRole('region', { name: 'Görünümler' })).toBeNull()
    expect(screen.queryByText('★', { exact: false })).toBeNull()
  })

  it('kayıtlı görünüm "★ ad" olarak ilk blokta çıkar; basınca adres süzgeci okunur (durum süzgeci seçilir); × ile silinir', async () => {
    sakla([{ id: '1', ad: 'Etkinler', q: '?lk-s-durum=etkin&lk-g=durum' }])
    await ac()
    const dugme = await screen.findByRole('button', { name: '★ Etkinler' })
    // Blok başlığı sözlükten ("Görünümler"), rayın İLK bloğu.
    expect(within(ray()).getAllByRole('heading')[0]?.textContent).toBe('Görünümler')
    expect(satirlar()).toHaveLength(3)
    fireEvent.click(dugme)
    await waitFor(() => expect(window.location.search).toContain('lk-g=durum'))
    expect(window.location.search).toContain('lk-s-durum=etkin')
    fireEvent.click(screen.getByRole('button', { name: 'Görünümü sil: Etkinler' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: '★ Etkinler' })).toBeNull())
    expect(window.localStorage.getItem('vh-gorunum:/')).toBe('[]')
  })

  it('KVKK: arama kutusu yok; adresteki durum süzgeci kişisel veri taşımaz', async () => {
    await ac()
    expect(screen.queryByRole('searchbox')).toBeNull()
    fireEvent.click(within(ray()).getByRole('button', { name: new RegExp(T['ku.d-etkin']) }))
    await waitFor(() => expect(window.location.search).toContain('lk-s-durum=etkin'))
    expect(window.location.search).not.toMatch(/ali|firma|example/)
  })
})

describe('yan yana bakış 12-27: davet sayısı, ad düğmesi, sıralama oku, Rol ekle görünümü', () => {
  it('durumSatiri: her zaman "{n} etkin · {d} davet bekliyor"; davet kaynağı yoksa d = 0', () => {
    expect(durumSatiri(T, 3)).toBe('3 etkin · 0 davet bekliyor')
    expect(durumSatiri(T, 3, false, 0)).toBe('3 etkin · 0 davet bekliyor')
    expect(durumSatiri(T, 200, true, 2)).toBe('200+ etkin · 2 davet bekliyor')
  })

  it('üretim yolunda (davet kaynağı yok) şerit "3 etkin · 0 davet bekliyor"; ölçüm örneği (süresi dolmuş tek davet) "3 etkin · 0 davet bekliyor", bekleyen davet sayılır', async () => {
    const istemci = sahteIstemci({ user_profiles: PROFILLER, [EPOSTA_RPC]: EPOSTALAR as never, tenant_roles: ROLLER as never, kullanici_rol: [], role_permissions: [], admin_audit_log: [] })
    const davet = (id: string, bitti: boolean) => ({ id, ad: null, eposta: `${id}@ornek.test`, rol: 'viewer', gonderildi: '2026-11-05T10:00:00Z', bitti })
    const ciz = async (davetler: readonly ReturnType<typeof davet>[] | undefined) => {
      cleanup()
      render(await coz(KullanicilarGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi', kim: SAHIP, davetOrnegi: davetler })))
      return (await screen.findByText(/etkin/, { selector: '[data-liste-durum]' })).textContent
    }
    expect(await ciz(undefined)).toBe('3 etkin · 0 davet bekliyor')
    expect(await ciz([davet('d-1', true)])).toBe('3 etkin · 0 davet bekliyor')
    expect(await ciz([davet('d-1', true), davet('d-2', false), davet('d-3', false)])).toBe('3 etkin · 2 davet bekliyor')
  })

  it('durum: süresi dolmuş davetin e-postasıyla (büyük/küçük harf fark etmez) eşleşen satır "Süresi doldu" olur, etkin sayı (şerit, özet kartı) onu saymaz; bekleyen davet ya da eşleşmeyen e-posta durumu değiştirmez', async () => {
    const istemci = sahteIstemci({ user_profiles: PROFILLER, [EPOSTA_RPC]: EPOSTALAR as never, tenant_roles: ROLLER as never, kullanici_rol: [], role_permissions: [], admin_audit_log: [] })
    const davet = (eposta: string, bitti: boolean) => ({ id: 'd-1', ad: null, eposta, rol: 'viewer', gonderildi: '2026-11-05T10:00:00Z', bitti })
    const ciz = async (davetler: readonly ReturnType<typeof davet>[]) => {
      cleanup()
      render(await coz(KullanicilarGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi', kim: SAHIP, davetOrnegi: davetler })))
      await screen.findByText(/etkin/, { selector: '[data-liste-durum]' })
      return {
        serit: document.querySelector('[data-liste-durum]')?.textContent,
        ozet: document.querySelector('[data-kullanici-ozet]')?.textContent,
        rozetler: satirlar().map((tr) => tr.querySelectorAll('td')[3]?.textContent),
      }
    }
    const dolmus = await ciz([davet('ADSIZ@example.com', true)])
    expect(dolmus.serit).toBe('2 etkin · 0 davet bekliyor')
    expect(dolmus.ozet).toContain(`${T['ku.oz-etkin']}2`)
    expect(dolmus.rozetler.filter((r) => r === T['ku.d-bitti'])).toHaveLength(1)
    expect(dolmus.rozetler.filter((r) => r === T['ku.d-etkin'])).toHaveLength(2)
    const bekleyen = await ciz([davet('adsiz@example.com', false)])
    expect(bekleyen.serit).toBe('3 etkin · 1 davet bekliyor')
    expect(bekleyen.rozetler.every((r) => r === T['ku.d-etkin'])).toBe(true)
    const baska = await ciz([davet('baska@example.com', true)])
    expect(baska.serit).toBe('3 etkin · 0 davet bekliyor')
    expect(baska.rozetler.every((r) => r === T['ku.d-etkin'])).toBe(true)
  })

  it('açılışta hiçbir sütun başlığında sıralama oku yok; başlığa basınca sıralama çalışır', async () => {
    await ac()
    expect(tablo().querySelectorAll('th[aria-sort="ascending"], th[aria-sort="descending"]')).toHaveLength(0)
    fireEvent.click(within(tablo()).getByRole('button', { name: new RegExp(T['ku.s-kim']) }))
    await waitFor(() => expect(tablo().querySelectorAll('th[aria-sort="ascending"], th[aria-sort="descending"]')).toHaveLength(1))
  })

  it('ad hücresi tıklanır düğmedir (prototipte teal): basınca "Rolü değiştir" çekmecesi açılır (prototip onSatir = rolAc_, hızlı bakış DEĞİL), altı çizgisiz stil kuralı gövdeye bağlıdır', async () => {
    await ac()
    const dugme = within(satirlar()[0] as HTMLElement).getByRole('button', { name: /Ali/ })
    expect(dugme.closest('[data-dt-baglanti]')).toBeTruthy()
    expect(dugme.style.textDecoration).toBe('none')
    expect([...document.querySelectorAll('style')].map((s) => s.textContent).join('')).not.toContain('data-dt-baglanti')
    fireEvent.click(dugme)
    const cekmece = await screen.findByRole('dialog', { name: T['ku.e-rol'] })
    // Prototip çekmecesi: "Rol *" seçici, açıklama, Vazgeç / Kaydet; hızlı bakış alanları (E-posta, Modül yetkileri) YOK.
    expect(within(cekmece).getByRole('combobox')).toBeTruthy()
    expect(within(cekmece).getByRole('button', { name: T['ku.rol-kaydet2'] })).toBeTruthy()
    expect(within(cekmece).getByRole('button', { name: T['t.vazgec'] })).toBeTruthy()
    expect(cekmece.textContent).not.toContain(T['ku.bk-yetki'])
  })

  it('satıra tek tık (ad dışında) hızlı bakışı açar; satır menüsündeki "Rolü değiştir" de çekmeceyi açar (hızlı bakışı değil)', async () => {
    await ac()
    fireEvent.click(satirlar()[0] as HTMLElement)
    const bakis = await screen.findByRole('dialog')
    expect(within(bakis).queryByRole('combobox')).toBeNull()
    expect(bakis.textContent).toContain(T['ku.bk-yetki'])
    cleanup()
    await ac()
    fireEvent.click(within(satirlar()[0] as HTMLElement).getByRole('button', { name: /Eylemler|Actions/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: T['ku.e-rol'] }))
    const cekmece = await screen.findByRole('dialog', { name: T['ku.e-rol'] })
    expect(within(cekmece).getByRole('combobox')).toBeTruthy()
  })

  it('Durum rozeti prototipteki gibi DOLU hap (çerçeve yok): yeni görünümde zemin dolu, yazı koyu; `gorunum: cerceve` kullanılmaz', async () => {
    document.documentElement.dataset.gorsel = '2'
    const kabuk = document.createElement('div')
    kabuk.setAttribute('data-panel-shell', '')
    document.body.appendChild(kabuk)
    try {
      await ac()
      const rozet = (await waitFor(() => {
        const r = within(satirlar()[0] as HTMLElement).getByText(T['ku.d-etkin'])
        if (r.getAttribute('data-rozet') === null) throw new Error('rozet yok')
        return r
      })) as HTMLElement
      await waitFor(() => expect(rozet.style.background).not.toBe('transparent'))
      expect(rozet.style.background).toContain('--p2-tint')
    } finally {
      delete document.documentElement.dataset.gorsel
      document.querySelector('[data-panel-shell]')?.remove()
    }
  })

  it('telefonda kullanıcı kartı Rol · Durum · Son giriş üçlüsünü HEP yazar: veri yoksa "Son giriş: —" satırı gizlenmez', async () => {
    window.innerWidth = 375
    await ac()
    const kartlar = [...document.querySelectorAll('[data-kullanicilar] [data-dt-tablo][role="list"] [role="listitem"]')] as HTMLElement[]
    expect(kartlar.length).toBe(3)
    for (const k of kartlar) {
      const sayilar = k.querySelector('[data-dt-kart-sayi]') as HTMLElement
      expect(sayilar.textContent, k.textContent ?? '').toContain(`${T['ku.s-son']}:`)
      expect(sayilar.textContent).toContain('—')
      expect(sayilar.textContent).toContain(`${T['ku.s-durum']}:`)
      expect(sayilar.textContent).toContain(`${T['ca.rol']}:`)
    }
  })

  it('Rol ekle ve iki Hazır rol düğmesi prototipteki gibi ETKİN görünür (DS cerceveli / sade); basılınca "Henüz açık değil" der ve hiçbir yere yazmaz', async () => {
    await ac()
    const rolEkle = screen.getByRole('button', { name: T['ku.rol-ekle'] }) as HTMLButtonElement
    expect(rolEkle.disabled).toBe(false)
    const oneri = screen.getAllByRole('button', { name: /Teknisyen|Muhasebe/ }) as HTMLButtonElement[]
    expect(oneri).toHaveLength(2)
    for (const d of [rolEkle, ...oneri]) expect(d.disabled).toBe(false)
    expect(document.querySelector('[data-rol-eylemleri] [role="status"]')).toBeNull()
    for (const d of [rolEkle, ...oneri]) {
      fireEvent.click(d)
      expect(document.querySelector('[data-rol-eylemleri] [role="status"]')?.textContent).toBe(T['pu.henuz-acik-degil'])
    }
    expect(excelEylem).not.toHaveBeenCalled()
  })
})
