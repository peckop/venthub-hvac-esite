import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import KullanicilarSayfasi from './page'
import { kullaniciMetniDilden } from './metin-dilden'

/**
 * Kullanıcılar ekranının ortak liste kalıbı yuvaları (STS-135, kalıp #3972): kırıntı, rayın Kayıtlı görünümler bloğu (İndir bloğu çizilmez), alt durum şeridinin kapalı olması,
 * gövde boşluğu ve adsız kullanıcı satırı. Ağ yok: Supabase, kapı ve eylemler sahte.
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
const SAHIP = { oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN }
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
const dolu = (n: number) => ({ ok: true as const, dosyaAdi: 'kullanicilar.csv', icerik: 'a;b', satir: n, kesildi: false })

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

  it('alt durum şeridi çizilmez (prototipte bu listede yok); durum satırı başlığın altındadır', async () => {
    await ac()
    expect(document.querySelector('[data-liste-durum]')).toBeNull()
    expect(document.querySelector('[data-panel-durum]')).toBeTruthy()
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

describe('rayda İndir bloğu yok (prototipte kullanıcı tablosu için İndir, CSV ve Excel yoktur)', () => {
  it('İndir başlığı, CSV ve Excel düğmesi ve indirme iletisi çizilmez; sunucu eylemleri verilse de çağrılmaz', async () => {
    csvEylem.mockResolvedValue(dolu(3))
    excelEylem.mockResolvedValue(dolu(3))
    await ac()
    expect(within(ray()).queryByText('İndir')).toBeNull()
    expect(screen.queryByRole('button', { name: T['kh.csv'] })).toBeNull()
    expect(screen.queryByRole('button', { name: T['liste.excel'] })).toBeNull()
    expect(document.querySelector('[data-indir-ileti]')).toBeNull()
    expect(csvEylem).not.toHaveBeenCalled()
    expect(excelEylem).not.toHaveBeenCalled()
    expect(indir).not.toHaveBeenCalled()
  })
})

describe('rayın Grupla ve Görünüm (Liste · Özet tablo) blokları (prototip liste-kalip: grupBlok, ozetBloklar)', () => {
  it('Grupla bloğu Rol alanını sunar (Durum ve Son giriş verisiz olduğundan aday değil); Rol seçilince satırlar gruplanır, adres lk-g taşır', async () => {
    await ac()
    const blok = within(ray()).getByRole('region', { name: 'Grupla' })
    expect(within(blok).getAllByRole('button').map((b) => b.textContent)).toEqual(['Gruplama yok', T['ca.rol']])
    fireEvent.click(within(blok).getByRole('button', { name: T['ca.rol'] }))
    await waitFor(() => expect(window.location.search).toContain('lk-g=rol'))
    // Gruplu listede her rol bir grup satırıdır: sahip, satış ve izleyici adları grup başlığı olarak da görünür.
    expect(screen.getAllByText(T['pn.rol-sales']).length).toBeGreaterThan(1)
  })

  it('Görünüm bloğu: Özet tablo seçilince rol × kayıt sayısı tablosu çizilir (sahip 1, satış 1, izleyici 1) ve adres lk-z=1 taşır', async () => {
    await ac()
    const blok = within(ray()).getByRole('region', { name: 'Görünüm' })
    fireEvent.click(within(blok).getByRole('button', { name: 'Özet tablo' }))
    await waitFor(() => expect(window.location.search).toContain('lk-z=1'))
    const ozet = (await screen.findAllByRole('table')).find((t) => t.textContent?.includes(T['pn.rol-sales']) && !t.textContent?.includes('@')) as HTMLElement
    expect(ozet).toBeTruthy()
    const satirlar = [...ozet.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '')
    expect(satirlar.filter((s) => /1$/.test(s))).toHaveLength(3)
  })
})

describe('rayın Kayıtlı görünümler bloğu (DS depo: ListToolbar.gorunumKayit)', () => {
  const sakla = (L: unknown[]): void => window.localStorage.setItem('vh-gorunum:/', JSON.stringify(L))

  it('kayıtlı görünüm yoksa blok çizilmez', async () => {
    await ac()
    // Ray dolu (Rol süzgeci var) ama Görünümler başlığı ve ★ öğesi yok.
    expect(within(ray()).getByRole('region', { name: T['ca.rol'] })).toBeTruthy()
    expect(within(ray()).queryByRole('region', { name: 'Görünümler' })).toBeNull()
    expect(screen.queryByText('★', { exact: false })).toBeNull()
  })

  it('kayıtlı görünüm "★ ad" olarak ilk blokta çıkar; basınca adres süzgeci okunur ve liste süzülür; × ile silinir', async () => {
    sakla([{ id: '1', ad: 'Satış ekibi', q: '?lk-s-rol=sales' }])
    await ac()
    const dugme = await screen.findByRole('button', { name: '★ Satış ekibi' })
    // Blok başlığı sözlükten ("Görünümler"), rayın İLK bloğu.
    expect(within(ray()).getAllByRole('heading')[0]?.textContent).toBe('Görünümler')
    expect(satirlar()).toHaveLength(3)
    fireEvent.click(dugme)
    await waitFor(() => expect(satirlar()).toHaveLength(1))
    expect(satirlar()[0]?.textContent).toContain('Ali')
    fireEvent.click(screen.getByRole('button', { name: 'Görünümü sil: Satış ekibi' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: '★ Satış ekibi' })).toBeNull())
    expect(window.localStorage.getItem('vh-gorunum:/')).toBe('[]')
  })

  it('KVKK: kaydedilen görünüm sorgusu arama metnini taşımaz (arama adrese yazılmaz)', async () => {
    await ac()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ali@example' } })
    await waitFor(() => expect(satirlar()).toHaveLength(1))
    expect(window.location.search).not.toContain('ali')
  })
})
